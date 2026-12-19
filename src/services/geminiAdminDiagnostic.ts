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
  fullMinimal: boolean; // ⑤ 완전 최소 요청: systemInstruction 전체·schema를 대체/제거(장르/분위기/주제만 보존)
};
export const DIAG_DEFAULT_OPTIONS: Readonly<DiagOptions> = Object.freeze({
  thinkingLowest: false, promptMinimal: false, lyricRulesMinimal: false, schemaMinimal: false, fullMinimal: false,
});
export const DIAG_CONTENTS_LIMIT = 400;
export const DIAG_FULL_MINIMAL_SYSTEM = 'You are a songwriter. Reply with JSON only.';
const FULL_MINIMAL_FIELD_LIMIT = 300;

/** 완전 최소 모드에 필요한 보존 필드가 캡처에 없을 때 실행을 거부하기 위한 오류. */
export class DiagRefusal extends Error {
  reason: string;
  constructor(reason: string) { super(reason); this.reason = reason; }
}

function firstBlock(text: string, header: RegExp): string {
  const m = header.exec(text);
  if (!m) return '';
  const rest = text.slice(m.index + m[0].length).replace(/^[ \t]*\r?\n/, '');
  return rest.split(/\n{2,}/)[0].split('\n')[0].replace(/^[-\s]+/, '').trim().slice(0, FULL_MINIMAL_FIELD_LIMIT);
}

/** V2 SELECTED INPUTS 형식("GENRE: x" 한 줄)에서 값을 읽는다. 선택값이 없다는 기본 문구는 없는 것으로 본다. */
function v2Line(text: string, key: string, noneText: RegExp): string {
  const m = new RegExp(`^${key}:[ \\t]*(.+)$`, 'm').exec(text);
  const v = m ? m[1].trim().slice(0, FULL_MINIMAL_FIELD_LIMIT) : '';
  return noneText.test(v) ? '' : v;
}

/**
 * 캡처된 systemInstruction에서 장르/분위기/주제 값만 뽑는다. 선택값이 없는 기본 문구는 없는 것으로 본다.
 * Classic(ROOT GENRE: 등 머리말 블록)을 먼저 시도하고, 비어 있는 항목은 V2(SELECTED INPUTS의 GENRE:/MOOD:/THEME: 한 줄)에서 보충한다.
 */
export function extractEssentialFields(system: string): { genre: string; mood: string; theme: string } {
  const genre = firstBlock(system, /^ROOT GENRE:[ \t]*$/m);
  const mood = firstBlock(system, /^MOOD LAYER[^\n]*:[ \t]*$/m);
  const theme = firstBlock(system, /^THEME \/ STORY CONCEPT[^\n]*:[ \t]*$/m);
  return {
    genre: (/^(Infer the root genre|Choose an appropriate)/.test(genre) ? '' : genre) || v2Line(system, 'GENRE', /^No explicit genre selected/),
    mood: (/^No explicit mood layer/.test(mood) ? '' : mood) || v2Line(system, 'MOOD', /^No mood selected/),
    theme: theme || v2Line(system, 'THEME', /^No theme selected/),
  };
}

/** 실행 전 미리보기: 실제 전송될 변경 목록·크기를 계산한다. 네트워크·토큰 소비 없음. */
export type DiagPreview =
  | { ok: true; changes: string[]; requestBytes: number; originalRequestBytes: number; systemInstructionChars: number; originalSystemInstructionChars: number }
  | { ok: false; reason: string };
export function previewDiagnostic(capturedJson: string, model: string, o: DiagOptions): DiagPreview {
  try {
    const b = buildDiagnosticBody(capturedJson, model, o);
    return { ok: true, changes: b.changes, requestBytes: b.sizes.requestBytes, originalRequestBytes: b.originalSizes.requestBytes, systemInstructionChars: b.sizes.systemInstructionChars, originalSystemInstructionChars: b.originalSizes.systemInstructionChars };
  } catch (e) {
    if (e instanceof DiagRefusal) return { ok: false, reason: e.reason };
    throw e;
  }
}

const REFUSAL_LABELS: Record<string, string> = { genre: '장르', mood: '분위기', theme: '주제' };
/** 거부 사유 코드를 한국어 설명으로 바꾼다. */
export function describeDiagReason(reason: string): string {
  if (reason === 'full-minimal-no-config') return '완전 최소 요청 거부: 캡처에 config가 없어 적용할 수 없습니다.';
  const m = /^full-minimal-missing-(.+)$/.exec(reason);
  if (m) return `완전 최소 요청 거부: 캡처에서 ${m[1].split('-').map(k => REFUSAL_LABELS[k] || k).join('·')} 값을 찾지 못했습니다(선택값 없음 또는 지원하지 않는 형식). 요청은 전송되지 않았고 한도도 소비되지 않았습니다.`;
  return reason;
}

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
  originalSizes: { requestBytes: number; systemInstructionChars: number };
  changes: string[]; // 실제 적용된 변경 목록(무엇을 대체·제거했는지)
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
  const changes: string[] = [];
  const originalSizes = {
    requestBytes: utf8Bytes(JSON.stringify(request)),
    systemInstructionChars: typeof cfg?.systemInstruction === 'string' ? cfg.systemInstruction.length : 0,
  };
  if (o.promptMinimal && typeof request.contents === 'string' && request.contents.length > DIAG_CONTENTS_LIMIT) {
    request.contents = request.contents.slice(0, DIAG_CONTENTS_LIMIT);
    changes.push(`contents 앞 ${DIAG_CONTENTS_LIMIT}자로 축약`);
  }
  if (!cfg && o.fullMinimal) throw new DiagRefusal('full-minimal-no-config');
  if (cfg) {
    if (o.lyricRulesMinimal && typeof cfg.systemInstruction === 'string') {
      const r = stripLyricRuleBlocks(cfg.systemInstruction);
      cfg.systemInstruction = r.text; removedRuleChars = r.removedChars;
      changes.push(`가사 규칙 블록 제거(${r.removedChars}자)`);
    }
    if (o.schemaMinimal && cfg.responseSchema) { cfg.responseSchema = minimizeSchema(cfg.responseSchema); changes.push('responseSchema를 required 구조만 남김'); }
    if (o.fullMinimal) {
      const f = extractEssentialFields(typeof cfg.systemInstruction === 'string' ? cfg.systemInstruction : '');
      const missing = (['genre', 'mood', 'theme'] as const).filter(k => !f[k]);
      if (missing.length) throw new DiagRefusal(`full-minimal-missing-${missing.join('-')}`);
      cfg.systemInstruction = DIAG_FULL_MINIMAL_SYSTEM;
      request.contents = `Genre: ${f.genre}
Mood: ${f.mood}
Topic: ${f.theme}
Write a song title and short lyrics (one verse, one chorus). Return JSON: {"title": string, "lyrics": string}.`;
      delete cfg.responseSchema; // JSON 모드(responseMimeType)는 유지하고 schema만 제거, 형식은 프롬프트로 지정
      changes.push(`systemInstruction 전체(${originalSizes.systemInstructionChars}자)를 ${DIAG_FULL_MINIMAL_SYSTEM.length}자 대체문으로 교체`);
      changes.push('contents를 장르/분위기/주제 + 짧은 가사 요청으로 교체(보존 필드: 장르·분위기·주제)');
      changes.push('responseSchema 제거(JSON 모드 유지)');
    }
    if (o.thinkingLowest || o.fullMinimal) {
      if (model === 'gemini-4-hydrogen') cfg.thinkingConfig = { thinkingLevel: 'LOW' };
      else delete cfg.thinkingConfig;
      changes.push(model === 'gemini-4-hydrogen' ? 'thinkingConfig를 LOW로 설정' : 'thinkingConfig 제거');
    }
  }
  const lowest = o.thinkingLowest || o.fullMinimal;
  // 키 순서 보존: 실제 시험 요청과 같이 request 바로 뒤에 adminSongTrial을 둔다.
  const body: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(parsed)) {
    if (k === 'adminSongTrial' || k === 'adminDiagThinking') continue;
    body[k] = v;
    if (k === 'request') {
      body.adminSongTrial = true;
      if (lowest) body.adminDiagThinking = 'lowest';
    }
  }
  return { body, json: JSON.stringify(body), model, sizes: measure(body, removedRuleChars), originalSizes, changes };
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
  originalSizes: DiagBuild['originalSizes'] | null;
  changes: string[];
  requestedOptions: number; // 체크된 옵션 수(0이면 실제 요청과 동일 전송)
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
    state: 'blocked', reason, model, clientTotalMs: 0, httpStatus: null, ok: false, code: null, sizes: null, originalSizes: null, changes: [], requestedOptions: 0, serverDiag: null,
  });
  if (running) return blocked('already-running');
  if (!input.uid) return blocked('no-user');
  const cap = readGeminiDiagCapture(input.uid);
  if (!cap) return blocked('no-captured-request');
  if (!(DIAG_MODELS as readonly string[]).includes(cap.model)) return blocked('invalid-model', cap.model);
  const requested = Object.values(input.options).filter(Boolean).length;
  running = true;
  const snapshot = snapshotGeminiTrial();
  try {
    let build: DiagBuild;
    try { build = buildDiagnosticBody(cap.json, cap.model, input.options); }
    catch (e) { if (e instanceof DiagRefusal) return blocked(e.reason, cap.model); throw e; }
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
        code: str(e?.code) || 'NETWORK_ERROR', sizes: build.sizes, originalSizes: build.originalSizes, changes: build.changes, requestedOptions: requested, serverDiag: null,
      };
    }
    return {
      state: 'done', model: cap.model, clientTotalMs: Date.now() - started, httpStatus: res.httpStatus, ok: res.ok,
      code: str(res.code), sizes: build.sizes, originalSizes: build.originalSizes, changes: build.changes, requestedOptions: requested, serverDiag: parseServerDiag(res.adminDiag),
    };
  } finally {
    restoreGeminiTrial(snapshot);
    running = false;
  }
}
