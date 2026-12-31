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

// ── 승인 revision 증거(RTDB·Catalog 기존 payload) ─────────────────────────────────────────────
// 다른 기기가 저장한 제목을 이 기기가 RTDB 'update' 신호·Catalog 행으로 보게 되면, 그 위의 후속 편집은 새 revision 을
// base 로 써야 불필요한 충돌 없이 R0/W1 이 된다. 증거로 쓰는 규칙:
//  1) revision 은 제목 키와 한 쌍으로만 움직인다(제목이 그 revision 의 값이어야 base 로 쓸 수 있다).
//  2) 서버가 승인한 쓰기가 끝난 뒤의 신호(update·restore·save)와 Catalog 행에서만 받는다. 미확정 미리보기
//     (detail-preview 등)는 revision 을 싣지도, 받지도 않는다.
//  3) 더 높은 revision 만 받는다. 낮은 revision(오래된 캐시·순서 역전)은 revision 뿐 아니라 그 제목 값도 무시한다.
export const MUSIC_NOTE_TITLE_EVIDENCE_OPERATIONS: readonly string[] = ['update', 'restore', 'save'];
export const isMusicNoteTitleEvidenceOperation = (operation: unknown): boolean =>
  typeof operation === 'string' && MUSIC_NOTE_TITLE_EVIDENCE_OPERATIONS.includes(operation);

// 이미 가진 행(prior)에 들어오는 행(incoming)을 합치기 전에 증거 충돌을 정리한다.
// 들어온 행의 revision 이 더 낮으면 (제목 키, revision) 쌍 전체를 떼어낸 사본을, 아니면 그대로 돌려준다.
export const reconcileMusicNoteTitleEvidence = <T extends Record<string, any>>(prior: unknown, incoming: T): T => {
  const known = readKnownMusicNoteTitleRevision(prior);
  const next = readKnownMusicNoteTitleRevision(incoming);
  if (known === undefined || next === undefined || next >= known) return incoming;
  const copy: Record<string, any> = { ...incoming };
  for (const key of MUSIC_NOTE_TITLE_REVISION_KEYS) delete copy[key];
  delete copy[MUSIC_NOTE_TITLE_REVISION_FIELD];
  return copy as T;
};

// 들어온 행이 기존 행을 통째로 대체하는 경로(RTDB 'update' 수신)용: 들어온 revision 이 낮으면 들어온 (제목 키, revision) 쌍을
// 버리고 기존 행의 쌍을 그대로 유지한 사본을 돌려준다. 낮지 않으면 들어온 행을 그대로 쓴다.
//  - 들어온 행이 revision 을 모를 때(비제목 저장·미리보기·구버전 신호): 요약 행으로 통째 대체되면서 기존 행이 알던 revision 이
//    사라지면 다음 편집이 불필요하게 서버 확인을 해야 한다. 그래서 (a) 제목이 같으면(요약에 실리는 title/koreanTitle/englishTitle
//    기준) 기존 revision 을 이어받고, (b) 미확정 미리보기 신호(inheritWhenTitleDiffers)는 제목이 달라도 이어받는다 — 미리보기는
//    승인 revision 을 바꾸지 않으므로 마지막 승인 revision 이 그대로 진실이다. 확정 신호가 제목을 바꿨는데 revision 이 없으면
//    (구버전 쓰기) 알 수 없음으로 둔다.
export const keepHigherMusicNoteTitleEvidence = <T extends Record<string, any>>(prior: unknown, incoming: T, inheritWhenTitleDiffers = false): T => {
  if (!prior || typeof prior !== 'object') return incoming;
  const priorRow = prior as Record<string, any>;
  const stripped = reconcileMusicNoteTitleEvidence(prior, incoming);
  if (stripped !== incoming) {
    const kept: Record<string, any> = { ...stripped };
    for (const key of [...MUSIC_NOTE_TITLE_REVISION_KEYS, MUSIC_NOTE_TITLE_REVISION_FIELD]) {
      if (Object.hasOwn(priorRow, key)) kept[key] = priorRow[key];
    }
    // 낡은 행의 낮은 updatedAtMs 가 행의 최신성까지 되돌리면, 뒤따르는 Catalog 따라잡기가 이 행을 "로컬이 더 새롭지 않음"으로 보고
    // 낡은 스냅샷으로 다시 덮을 수 있다. 제목 쌍을 지킨 이상 최신성도 기존 행의 값을 넘지 않게 유지한다.
    const priorVersion = Number(priorRow.updatedAtMs || 0);
    if (priorVersion > Number(kept.updatedAtMs || 0)) kept.updatedAtMs = priorVersion;
    return kept as T;
  }
  const priorRevision = readKnownMusicNoteTitleRevision(priorRow);
  if (priorRevision === undefined || readKnownMusicNoteTitleRevision(incoming) !== undefined) return incoming;
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  const sameTitle = (['title', 'koreanTitle', 'englishTitle'] as const).every((key) => text(priorRow[key]) === text(incoming[key]));
  return sameTitle || inheritWhenTitleDiffers ? { ...incoming, [MUSIC_NOTE_TITLE_REVISION_FIELD]: priorRevision } : incoming;
};

// 서버 직접 읽기로 "이 기기가 아는 revision 이 서버 실제값보다 높다"고 증명된 곡의 상한. 같은 부풀려진 값(inflated)만 서버 값으로
// 낮춰 쓰고, 그와 다른 값(그 뒤 새로 받은 승인 revision)은 그대로 둔다.
export const capProvenInflatedMusicNoteTitleRevision = (
  known: number | undefined,
  proof: { inflated: number; server: number } | undefined,
): number | undefined => (known !== undefined && proof && known === proof.inflated ? proof.server : known);

// 같은 증명을 저장 경로(Catalog 게시)에도 알리는 메모리 기록. 증명된 곡의 저장이 확정되면 지운다.
const provenInflatedTitleRevisions = new Map<string, number>();
export const rememberProvenInflatedMusicNoteTitleRevision = (uid: string, id: string, inflated: number): void => {
  provenInflatedTitleRevisions.set(`${uid}:${id}`, inflated);
};
export const readProvenInflatedMusicNoteTitleRevision = (uid: string, id: string): number | undefined =>
  provenInflatedTitleRevisions.get(`${uid}:${id}`);
export const forgetProvenInflatedMusicNoteTitleRevision = (uid: string, id: string): void => {
  provenInflatedTitleRevisions.delete(`${uid}:${id}`);
};

// 상세 문서(detail)와 목록 행(song)을 합칠 때 쓸 titleRevision.
// 실제 문서 본문은 필드가 없으면 0. 행이 더 높은 revision 을 알고 있다면 상세 본문이 낡은 것이므로 이 합성 결과에서는 값을 비워
// (undefined) 전송 직전 서버 1회 확인 경로가 base 를 정하게 한다. 상세가 같거나 더 새로우면 상세 값을 쓴다.
// (참고: 편집 시작 시 base 는 이 값과 별개로 "화면의 곡이 RTDB·Catalog 로 받은 승인 revision" 을 서버 확인 없이 쓸 수 있다 —
//  revision 은 승인된 쓰기 뒤에만 오르므로 정상 상태에서 서버 값을 넘지 못하고, 넘는 비정상 상태는 거절 분류('inflated')가 복구한다.)
export const resolveHydratedMusicNoteTitleRevision = (detail: unknown, song: unknown): number | undefined => {
  const fromDetail = readKnownMusicNoteTitleRevision(detail) ?? 0;
  const fromSong = readKnownMusicNoteTitleRevision(song);
  return fromSong !== undefined && fromSong > fromDetail ? undefined : fromDetail;
};

export type MusicNoteTitleDenialVerdict = 'applied' | 'conflict' | 'inflated' | 'unchanged';

// 거절 뒤 서버에서 직접 1회 읽은 문서로 결과를 분류한다(충돌·복구 경로에서만 쓰이는 읽기).
//  applied   : 서버에 이미 우리 제목 값이 있다(ACK 유실·중복) → 임시본 확정(ack), 재전송 없음
//  conflict  : 다른 저장이 먼저 승인됐다(revision 이 base 를 넘고 값이 다르다) → 임시본 보존·명시적 재확정
//  inflated  : 서버 revision 이 base 보다 낮다 = 이 기기가 아는 revision 이 서버 실제값보다 높다(삭제 후 같은 ID 재생성·서버
//              데이터 복원 등). 서버 직접 읽기가 증거이므로 서버 값을 새 기준으로 채택하고 임시본은 보존, 명시적 재확정으로 푼다
//  unchanged : revision 이 base 그대로 → 거절 원인은 revision 이 아니다(인증·권한·네트워크) → 기존 오류 경로
export const classifyMusicNoteTitleDenial = (
  server: Record<string, any> | null | undefined,
  sent: Record<string, any>,
  baseRevision: number,
): MusicNoteTitleDenialVerdict => {
  if (!server) return 'unchanged';
  const serverRevision = readServerMusicNoteTitleRevision(server);
  if (serverRevision < baseRevision) return 'inflated';
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  const sentTitleKeys = Object.keys(sent).filter((key) => MUSIC_NOTE_TITLE_REVISION_KEYS.includes(key));
  if (sentTitleKeys.length && sentTitleKeys.every((key) => text(server[key]) === text(sent[key]))) {
    // 값이 같아도 revision 이 base 에 머물러 있으면 "이미 같은 제목" 일 뿐 우리 요청이 거절된 이유가 아니다.
    return serverRevision > baseRevision ? 'applied' : 'unchanged';
  }
  return serverRevision > baseRevision ? 'conflict' : 'unchanged';
};
