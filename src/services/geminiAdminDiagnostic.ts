import { readGeminiDiagCapture, restoreGeminiTrial, setGeminiTrial, snapshotGeminiTrial, takeGeminiTrial } from './geminiAdminTrial';

// 관리자 전용 Gemini 진단(1회). 실제 곡 생성 흐름이 만든 요청 본문(프록시 클라이언트의 요청 직전 지점에서 메모리에만 캡처)을
// 그대로 복제해, 진단 1회에 한해 복제본에만 변형을 적용한다. 토글이 모두 OFF면 실제 요청과 바이트 동일하다.
// 후속 보정·번역은 이 도구가 실행하지 않는다(단일 fetch). 응답 본문은 받아도 폐기하며 어디에도 저장하지 않는다.

export const DIAG_MODELS = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.6-flash'] as const;

export type DiagOptions = {
  thinkingLowest: boolean; // ① thinkingConfig 최저/제거 + adminDiagThinking:"lowest"
  promptMinimal: boolean; // ② 사용자 지시(contents) 축약
  lyricRulesMinimal: boolean; // ③ systemInstruction의 가사 규칙 구간 제거
  schemaMinimal: boolean; // ④ responseSchema를 필수 구조만 남긴 최소 schema로 축소
};
export const DIAG_DEFAULT_OPTIONS: Readonly<DiagOptions> = Object.freeze({
  thinkingLowest: false, promptMinimal: false, lyricRulesMinimal: false, schemaMinimal: false,
});
export const DIAG_CONTENTS_LIMIT = 400;

function utf8Bytes(text: string): number { return new TextEncoder().encode(text).length; }

/** 빈 줄로 구분된 블록 중 첫 줄이 대문자 머리말이며 LYRIC을 포함하는 블록(가사 규칙 구간)을 제거한다. */
export function stripLyricRuleBlocks(text: string): { text: string; removedChars: number } {
  const blocks = text.split(/\n{2,}/);
  const kept = blocks.filter(b => !/^[A-Z0-9 \/&()'-]*LYRIC[A-Z0-9 \/&()'-]*[:(]/.test(b.trimStart().split('\n')[0]));
  const out = kept.join('\n\n');
  return { text: out, removedChars: text.length - out.length };
}

/** 필수 구조는 유지하고 required에 없는 속성·설명을 재귀적으로 제거한다. */
export function minimizeSchema(schema: any): any {
  if (!schema || typeof schema !== 'object') return schema;
  if (Array.isArray(schema)) return schema.map(minimizeSchema);
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === 'description' || k === 'propertyOrdering') continue;
    if (k === 'properties' && v && typeof v === 'object') {
      const req = Array.isArray((schema as any).required) ? (schema as any).required as string[] : null;
      out.properties = Object.fromEntries(Object.entries(v as object)
        .filter(([name]) => !req || req.includes(name)).map(([name, sub]) => [name, minimizeSchema(sub)]));
    } else out[k] = minimizeSchema(v);
  }
  return out;
}

export type DiagBuild = {
  body: Record<string, unknown>;
  json: string;
  model: string;
  sizes: { bodyBytes: number; requestBytes: number; systemInstructionChars: number; contentsChars: number; schemaChars: number; removedRuleChars: number };
};

function measure(body: Record<string, any>, removedRuleChars: number): DiagBuild['sizes'] {
  const cfg = body.request?.config || {};
  const contents = body.request?.contents;
  return {
    bodyBytes: utf8Bytes(JSON.stringify(body)),
    requestBytes: utf8Bytes(JSON.stringify(body.request)),
    systemInstructionChars: typeof cfg.systemInstruction === 'string' ? cfg.systemInstruction.length : 0,
    contentsChars: typeof contents === 'string' ? contents.length : JSON.stringify(contents ?? '').length,
    schemaChars: cfg.responseSchema ? JSON.stringify(cfg.responseSchema).length : 0,
    removedRuleChars,
  };
}

/** 캡처한 실제 요청 JSON에서 진단 body를 만든다. 모두 OFF면 실제 요청과 바이트 동일(adminSongTrial 위치까지 동일). */
export function buildDiagnosticBody(capturedJson: string, model: string, o: DiagOptions): DiagBuild {
  const parsed = JSON.parse(capturedJson) as Record<string, any>;
  const request = parsed.request || {};
  const cfg = request.config && typeof request.config === 'object' ? request.config : null;
  let removedRuleChars = 0;
  if (o.promptMinimal && typeof request.contents === 'string' && request.contents.length > DIAG_CONTENTS_LIMIT) {
    request.contents = request.contents.slice(0, DIAG_CONTENTS_LIMIT);
  }
  if (cfg) {
    if (o.lyricRulesMinimal && typeof cfg.systemInstruction === 'string') {
      const r = stripLyricRuleBlocks(cfg.systemInstruction);
      cfg.systemInstruction = r.text; removedRuleChars = r.removedChars;
    }
    if (o.schemaMinimal && cfg.responseSchema) cfg.responseSchema = minimizeSchema(cfg.responseSchema);
    if (o.thinkingLowest) {
      if (model === 'gemini-4-hydrogen') cfg.thinkingConfig = { thinkingLevel: 'LOW' };
      else delete cfg.thinkingConfig;
    }
  }
  // 키 순서 보존: 실제 시험 요청과 같이 request 바로 뒤에 adminSongTrial을 둔다.
  const body: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(parsed)) {
    if (k === 'adminSongTrial' || k === 'adminDiagThinking') continue;
    body[k] = v;
    if (k === 'request') {
      body.adminSongTrial = true;
      if (o.thinkingLowest) body.adminDiagThinking = 'lowest';
    }
  }
  return { body, json: JSON.stringify(body), model, sizes: measure(body, removedRuleChars) };
}

export type ServerDiag = {
  path: string | null; model: string | null; requestBytes: number | null; systemInstructionChars: number | null;
  events: { total: number | null; byType: Record<string, number> | null } | null;
  firstByteMs: number | null; firstTextDeltaMs: number | null; lastTextDeltaMs: number | null;
  terminalMs: number | null; totalMs: number | null; textDeltaCount: number | null; textChars: number | null;
  usage: Record<string, number> | null; thinkingLevelSent: string | null; outcome: string | null;
  httpStatus: number | null; code: string | null;
};

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
}
function str(v: unknown): string | null {
  return typeof v === 'string' && v ? v.slice(0, 80) : null;
}

/** 서버 adminDiag를 안전하게 정규화한다. 없거나 형식이 다르면 null. 본문 텍스트 필드는 절대 취하지 않는다. */
export function parseServerDiag(raw: unknown): ServerDiag | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, any>;
  const byType: Record<string, number> = {};
  if (d.events?.byType && typeof d.events.byType === 'object') {
    for (const [k, v] of Object.entries(d.events.byType).slice(0, 20)) {
      const n = num(v);
      if (n !== null) byType[String(k).slice(0, 40)] = n;
    }
  }
  const usage: Record<string, number> = {};
  if (d.usage && typeof d.usage === 'object') {
    for (const [k, v] of Object.entries(d.usage).slice(0, 20)) {
      const n = num(v);
      if (n !== null) usage[String(k).slice(0, 40)] = n;
    }
  }
  return {
    path: str(d.path), model: str(d.model), requestBytes: num(d.requestBytes),
    systemInstructionChars: num(d.systemInstructionChars),
    events: d.events && typeof d.events === 'object' ? { total: num(d.events.total), byType } : null,
    firstByteMs: num(d.firstByteMs), firstTextDeltaMs: num(d.firstTextDeltaMs), lastTextDeltaMs: num(d.lastTextDeltaMs),
    terminalMs: num(d.terminalMs), totalMs: num(d.totalMs), textDeltaCount: num(d.textDeltaCount), textChars: num(d.textChars),
    usage, thinkingLevelSent: str(d.thinkingLevelSent), outcome: str(d.outcome),
    httpStatus: num(d.httpStatus), code: str(d.code),
  };
}

export type DiagTransportResult = { httpStatus: number; ok: boolean; code: string | null; adminDiag: unknown };
export type DiagTransport = (body: Record<string, unknown>) => Promise<DiagTransportResult>;

export type DiagRunResult = {
  state: 'done' | 'blocked';
  reason?: string;
  model: string;
  clientTotalMs: number;
  httpStatus: number | null;
  ok: boolean;
  code: string | null;
  sizes: DiagBuild['sizes'] | null;
  serverDiag: ServerDiag | null; // null이면 서버가 아직 adminDiag를 주지 않음
};

let running = false;

/**
 * 진단 1회 실행. 단일 fetch·자동 재시도 없음·후속 호출 없음. 응답 본문은 반환·저장하지 않는다.
 * 기존 150초 시험 토큰이 켜져 있었다면 만료시각까지 그대로 복원하고, 없었다면 해제한다.
 */
export async function runGeminiDiagnostic(
  input: { uid: string; options: DiagOptions },
  transport?: DiagTransport,
): Promise<DiagRunResult> {
  const blocked = (reason: string, model = ''): DiagRunResult => ({
    state: 'blocked', reason, model, clientTotalMs: 0, httpStatus: null, ok: false, code: null, sizes: null, serverDiag: null,
  });
  if (running) return blocked('already-running');
  if (!input.uid) return blocked('no-user');
  const cap = readGeminiDiagCapture(input.uid);
  if (!cap) return blocked('no-captured-request');
  if (!(DIAG_MODELS as readonly string[]).includes(cap.model)) return blocked('invalid-model', cap.model);
  running = true;
  const snapshot = snapshotGeminiTrial();
  try {
    const build = buildDiagnosticBody(cap.json, cap.model, input.options);
    setGeminiTrial(input.uid, true);
    // 모델 호출 직전 기존 관리자 시험 토큰을 1회 소비한다(같은 규칙: 곡 생성 컨텍스트·단일 모델).
    if (!takeGeminiTrial(input.uid, 'generateSong', [cap.model])) return blocked('trial-unavailable', cap.model);
    const send = transport || (await import('./geminiProxyClient')).postGeminiAdminDiagnostic;
    const started = Date.now();
    let res: DiagTransportResult;
    try {
      res = await send(build.body);
    } catch (e: any) {
      return {
        state: 'done', model: cap.model, clientTotalMs: Date.now() - started, httpStatus: null, ok: false,
        code: str(e?.code) || 'NETWORK_ERROR', sizes: build.sizes, serverDiag: null,
      };
    }
    return {
      state: 'done', model: cap.model, clientTotalMs: Date.now() - started, httpStatus: res.httpStatus, ok: res.ok,
      code: str(res.code), sizes: build.sizes, serverDiag: parseServerDiag(res.adminDiag),
    };
  } finally {
    restoreGeminiTrial(snapshot);
    running = false;
  }
}
