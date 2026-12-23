// #1603 서버 버전 기반 조건부 제목 저장 — 클라이언트 쪽 순수 도우미.
//
// 같은 곡 문서(favorites/{id})에 제목 전용 단조 revision(titleRevision)을 두고, 제목 키가 바뀌는 쓰기는
// "편집을 시작한 base revision + 1" 을 함께 보낸다. Firestore Rules(후보: qa/music-note-title-revision)가
// 저장된 revision 과 요청 revision 을 같은 문서 안에서 원자적으로 비교하므로, 기기 시계나 타이머 없이
// 먼저 승인된 저장만 성공하고 늦게 도착한 이전 요청·같은 base 의 후속 요청은 거절된다.

export const MUSIC_NOTE_TITLE_REVISION_FIELD = 'titleRevision';
export const MUSIC_NOTE_TITLE_REVISION_KEYS: readonly string[] = ['title', 'koreanTitle', 'englishTitle', 'displayGenre'];

const isRevision = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

// 서버 문서(또는 서버 문서에서 읽은 상세 본문)에서 확인된 revision. 필드가 없으면 undefined = "알 수 없음".
// Catalog 요약 행처럼 필드를 싣지 않는 출처와, 실제 문서에 필드가 없는 경우(0)는 구분해서 다룬다.
export const readKnownMusicNoteTitleRevision = (source: unknown): number | undefined => {
  const value = (source as Record<string, unknown> | null | undefined)?.[MUSIC_NOTE_TITLE_REVISION_FIELD];
  return isRevision(value) ? value : undefined;
};

// 서버에서 방금 읽은 실제 문서: 필드가 없으면 0 으로 확정한다(기존 문서·버전 없는 문서 초기화).
export const readServerMusicNoteTitleRevision = (data: unknown): number => readKnownMusicNoteTitleRevision(data) ?? 0;

export const hasMusicNoteTitleRevisionKeys = (updates: Record<string, unknown> | null | undefined): boolean =>
  Boolean(updates) && MUSIC_NOTE_TITLE_REVISION_KEYS.some((key) => Object.hasOwn(updates as object, key));

// 제목 키를 포함한 patch 에 "base + 1" 을 붙인다. 제목 키가 없으면 그대로 돌려준다(비제목 저장은 revision 불변).
export const withNextMusicNoteTitleRevision = <T extends Record<string, unknown>>(updates: T, baseRevision: number): T & { titleRevision?: number } =>
  hasMusicNoteTitleRevisionKeys(updates) ? { ...updates, [MUSIC_NOTE_TITLE_REVISION_FIELD]: baseRevision + 1 } : updates;

// 제목 patch 에서 revision 을 제외한 제목 키만 남긴 사본(혼합 patch 의 제목 부분 분리용).
export const splitMusicNoteTitlePatch = (updates: Record<string, any>): { title: Record<string, any>; rest: Record<string, any> } => {
  const title: Record<string, any> = {};
  const rest: Record<string, any> = {};
  for (const [key, value] of Object.entries(updates || {})) {
    if (MUSIC_NOTE_TITLE_REVISION_KEYS.includes(key)) title[key] = value;
    else if (key !== MUSIC_NOTE_TITLE_REVISION_FIELD) rest[key] = value;
  }
  return { title, rest };
};

// Firestore 가 revision 조건을 어겼을 때 보내는 거절. Rules 가 제목 쓰기에 허용하는 거절 사유는
// revision 불일치뿐이므로(소유자·인증은 별도) permission-denied 를 후보로 보고, 실제 분류는 서버 1회 읽기로 한다.
export const isMusicNoteTitleRevisionDenial = (error: unknown): boolean => {
  const e = error as { code?: unknown; musicNoteTitleRevisionDenied?: unknown } | null | undefined;
  return e?.musicNoteTitleRevisionDenied === true || String(e?.code || '').replace(/^firestore\//, '') === 'permission-denied';
};

export type MusicNoteTitleDenialVerdict = 'applied' | 'conflict' | 'unchanged';

// 거절 뒤 서버에서 1회 읽은 문서로 결과를 분류한다(충돌·복구 경로에서만 쓰이는 읽기).
//  applied   : 서버에 이미 우리 제목 값이 있다(ACK 유실·중복) → 임시본 확정(ack), 재전송 없음
//  conflict  : 다른 저장이 먼저 승인됐다(revision 이 base 를 넘고 값이 다르다) → 임시본 보존·명시적 재확정
//  unchanged : revision 이 base 그대로 → 거절 원인은 revision 이 아니다(인증·권한·네트워크) → 기존 오류 경로
export const classifyMusicNoteTitleDenial = (
  server: Record<string, any> | null | undefined,
  sent: Record<string, any>,
  baseRevision: number,
): MusicNoteTitleDenialVerdict => {
  if (!server) return 'unchanged';
  const serverRevision = readServerMusicNoteTitleRevision(server);
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  const sentTitleKeys = Object.keys(sent).filter((key) => MUSIC_NOTE_TITLE_REVISION_KEYS.includes(key));
  if (sentTitleKeys.length && sentTitleKeys.every((key) => text(server[key]) === text(sent[key]))) {
    // 값이 같아도 revision 이 base 에 머물러 있으면 "이미 같은 제목" 일 뿐 우리 요청이 거절된 이유가 아니다.
    return serverRevision > baseRevision ? 'applied' : 'unchanged';
  }
  return serverRevision > baseRevision ? 'conflict' : 'unchanged';
};
