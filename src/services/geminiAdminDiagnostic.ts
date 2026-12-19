import { setGeminiTrial, takeGeminiTrial } from './geminiAdminTrial';

// 관리자 전용 Gemini 진단(1회). 일반 곡 생성 흐름(geminiService)과 코드 경로가 완전히 분리되어 있고
// 응답을 어디에도 저장하지 않는다. 진단용 요청은 이 모듈에서 별도로 조립한다.
// 주의: 실제 곡 생성 본문 조립은 geminiService 내부에 있어 재사용할 수 없으므로,
// OFF(표준) 조립은 "진단용 표준 조립"이며 실제 곡 생성 요청과 바이트가 동일하지 않다.

export const DIAG_MODELS = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.6-flash'] as const;
export type DiagModel = typeof DIAG_MODELS[number];

export type DiagOptions = {
  thinkingLowest: boolean; // ① 추론 최저 지원 수준 (adminDiagThinking:"lowest")
  promptMinimal: boolean; // ② 프롬프트 조립 최소
  lyricRulesMinimal: boolean; // ③ 가사 규칙 최소
  schemaMinimal: boolean; // ④ JSON schema 최소
  // ⑤ 후속 보정·번역 호출 없음: 이 도구는 항상 단일 호출이며 토글과 무관하게 후속 호출을 실행하지 않는다.
};
export const DIAG_DEFAULT_OPTIONS: Readonly<DiagOptions> = Object.freeze({
  thinkingLowest: false, promptMinimal: false, lyricRulesMinimal: false, schemaMinimal: false,
});
export const DIAG_DEFAULT_GENRE = 'neoclassical';
export const DIAG_DEFAULT_TOPIC = 'a quiet morning by the window';
export const DIAG_CONTEXT = 'generateSong';

const PERSONA = 'You are a professional music composer and lyricist.';

function promptPart(o: DiagOptions, genre: string, topic: string): string {
  if (o.promptMinimal) return `Genre: ${genre}. Theme: ${topic}. Language: English. Structure: Verse, Chorus.`;
  return [
    'MUSIC CONDITIONS:',
    `- Genre: ${genre}`,
    `- Theme/story: ${topic}`,
    '- Language: English',
    '- Required structure, in this exact order: [Intro], [Verse 1], [Pre-Chorus 1], [Chorus 1], [Verse 2], [Pre-Chorus 2], [Chorus 2], [Bridge], [Final Chorus], [Outro].',
    '- Resolve one story context first, then derive the atmosphere from the theme with mood as added color only.',
    '- Write a concise production prompt describing instrumentation, tempo feel and vocal character for the genre.',
    '- Keep every section consistent with the same story context and the same whole-song arc: opening, development, rise, payoff, turn, final payoff, ending.',
    '- Repeated sections preserve identity while changing local execution or payoff.',
  ].join('\n');
}

function lyricRulesPart(o: DiagOptions): string {
  if (o.lyricRulesMinimal) return 'Write the lyrics for the song.';
  return [
    'LYRIC RULES:',
    '- Every sung section must start with its exact section tag on its own line.',
    '- Keep line lengths natural and singable; avoid repeating the same line more than twice in a section.',
    '- Do not use cliche stock phrases; prefer concrete images drawn from the theme.',
    '- Chorus lines must be memorable and shorter than verse lines; the Final Chorus must differ from earlier choruses.',
    '- Pre-Chorus must build toward the Chorus; Bridge must turn the emotional direction.',
    '- Intro and Outro may be a single short line or a production cue only.',
    '- Do not mention being an AI, do not add commentary outside the requested fields, and keep the output valid JSON.',
    '- Every sung section tag carries a short current-song performance cue after a colon, for example [Verse 1 : hushed, close-mic delivery].',
  ].join('\n');
}

function responseSchema(o: DiagOptions): Record<string, unknown> {
  if (o.schemaMinimal) {
    return {
      type: 'OBJECT',
      properties: { title: { type: 'STRING' }, lyrics: { type: 'STRING' } },
      required: ['title', 'lyrics'],
    };
  }
  return {
    type: 'OBJECT',
    properties: {
      storyContext: { type: 'STRING' },
      title: { type: 'STRING' },
      productionPrompt: { type: 'STRING' },
      lyrics: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            sectionName: { type: 'STRING' },
            performanceCue: { type: 'STRING' },
            lines: { type: 'ARRAY', items: { type: 'STRING' } },
          },
          required: ['sectionName', 'performanceCue', 'lines'],
        },
      },
    },
    required: ['storyContext', 'title', 'productionPrompt', 'lyrics'],
  };
}

export type DiagBuild = {
  request: Record<string, unknown>;
  body: { adminDiagThinking?: 'lowest' };
  sizes: { requestBytes: number; systemInstructionChars: number; contentsChars: number; schemaChars: number };
};

function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function buildDiagnosticRequest(model: string, genre: string, topic: string, options: DiagOptions): DiagBuild {
  const g = String(genre || '').trim().slice(0, 80) || DIAG_DEFAULT_GENRE;
  const t = String(topic || '').trim().slice(0, 200) || DIAG_DEFAULT_TOPIC;
  const systemInstruction = [PERSONA, promptPart(options, g, t), lyricRulesPart(options)].join('\n\n');
  const contents = options.promptMinimal ? 'Write the song.' : 'Generate the song title, production prompt, and lyrics from the story context.';
  const schema = responseSchema(options);
  const request = {
    model,
    contents,
    config: { systemInstruction, responseMimeType: 'application/json', responseSchema: schema },
  };
  return {
    request,
    body: options.thinkingLowest ? { adminDiagThinking: 'lowest' } : {},
    sizes: {
      requestBytes: utf8Bytes(JSON.stringify(request)),
      systemInstructionChars: systemInstruction.length,
      contentsChars: contents.length,
      schemaChars: JSON.stringify(schema).length,
    },
  };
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
export type DiagTransport = (args: { request: Record<string, unknown>; body: DiagBuild['body']; model: string }) => Promise<DiagTransportResult>;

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
 * 진단 1회 실행. 단일 호출·자동 재시도 없음·후속 호출 없음. 응답 본문은 받지도, 저장하지도 않는다.
 * 실행 후에는 성공/실패와 관계없이 시험 토큰을 반드시 해제(자동 복원)한다.
 */
export async function runGeminiDiagnostic(
  input: { uid: string; model: string; genre: string; topic: string; options: DiagOptions },
  transport?: DiagTransport,
): Promise<DiagRunResult> {
  const blocked = (reason: string): DiagRunResult => ({
    state: 'blocked', reason, model: input.model, clientTotalMs: 0, httpStatus: null, ok: false, code: null, sizes: null, serverDiag: null,
  });
  if (running) return blocked('already-running');
  if (!input.uid) return blocked('no-user');
  if (!(DIAG_MODELS as readonly string[]).includes(input.model)) return blocked('invalid-model');
  running = true;
  try {
    const build = buildDiagnosticRequest(input.model, input.genre, input.topic, input.options);
    setGeminiTrial(input.uid, true);
    // 모델 호출 직전 기존 관리자 시험 토큰을 1회 소비한다.
    if (!takeGeminiTrial(input.uid, DIAG_CONTEXT, [input.model])) return blocked('trial-unavailable');
    const send = transport || (await import('./geminiProxyClient')).postGeminiAdminDiagnostic;
    const started = Date.now();
    let res: DiagTransportResult;
    try {
      res = await send({ request: build.request, body: build.body, model: input.model });
    } catch (e: any) {
      return {
        state: 'done', model: input.model, clientTotalMs: Date.now() - started, httpStatus: null, ok: false,
        code: str(e?.code) || 'NETWORK_ERROR', sizes: build.sizes, serverDiag: null,
      };
    }
    return {
      state: 'done', model: input.model, clientTotalMs: Date.now() - started, httpStatus: res.httpStatus, ok: res.ok,
      code: str(res.code), sizes: build.sizes, serverDiag: parseServerDiag(res.adminDiag),
    };
  } finally {
    setGeminiTrial(input.uid, false);
    running = false;
  }
}
