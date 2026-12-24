// #1603 Music Note 가사 플로팅 버전 관리 — 순수 데이터 모델(읽기·쓰기 없음, 새 영속 필드 없음).
//
// 언어별(= 카드 lane + lang) 구조:
//   · 최초 원본        : 기존 lyricOriginIdsV1[lane][lang] 가 가리키는 entry (불변. 삭제·교체·덮어쓰기 금지)
//   · 추가 생성 1·2·3  : 원본 기준 재생성 결과. 번호는 안정 식별이며 삭제 후에도 다른 번호를 재배치하지 않는다.
//   · 수정 슬롯 A·B·C  : 원본/각 생성 가사마다 독립(최대 4 x 3 = 12). 원본·생성 본문은 수동 편집으로 덮어쓰지 않는다.
// 슬롯 식별은 기존 entry.id(불투명 문자열, ≤120자)의 접두 규칙으로 표현한다 → Firestore 필드/Rules/서버 스키마 변경 0.
//   생성   : lv1g{n}.{uuid}                    n = 1..3
//   수정   : lv1e{n}{X}.{parentRef}.{uuid}     n = 0(원본/임시 기준)|1..3, X = A|B|C
//   원본   : lv1o.{uuid}                       (구 데이터는 임의 id — lyricOriginIdsV1 이 가리키는 entry 를 그대로 쓴다)
// 수정본의 parentRef 는 부모 entry 의 id 로부터 계산한 짧은 참조다. 부모가 삭제·교체되어 같은 번호에 새 가사가 생겨도
// 참조가 달라 옛 수정본이 새 가사에 잘못 귀속되지 않는다(숨김·보존).
// 접두 규칙에 맞지 않는 기존 entry 는 삭제·변경하지 않고 그대로 보존한다(UI 에서만 나열하지 않는다).
import {
  readRecentLyricHistory, readLyricOriginIds, resolveMusicNoteLyricOrigin, planMusicNoteLyricOriginIds,
  assertRecentLyricHistoryBudget, assertLyricOriginReferencesKept, mergeLyricOriginIds, recentLyricBytes,
  musicNoteLyricSlots, lyricHistoryLaneForCurrent,
  type LyricHistoryEntry, type LyricHistoryLane, type LyricHistoryV1, type MusicNoteLyricSlot,
} from './recentUnconfirmedRecovery436';

export type GenerationNumber = 1 | 2 | 3;
export type ParentNumber = 0 | GenerationNumber; // 0 = 원본(또는 확정 전 임시 기준)
export type EditLetter = 'A' | 'B' | 'C';
export const GENERATION_NUMBERS: readonly GenerationNumber[] = [1, 2, 3];
export const EDIT_LETTERS: readonly EditLetter[] = ['A', 'B', 'C'];
// 노드 키: 'o' 원본, 'g1'..'g3' 생성, 'e0A'..'e3C' 수정본.
export type VersionNodeKey = 'o' | `g${GenerationNumber}` | `e${ParentNumber}${EditLetter}`;

const GEN_RE = /^lv1g([123])\.([0-9a-z-]{6,64})$/i;
const EDIT_RE = /^lv1e([0-3])([ABC])\.([0-9a-z]{1,16})\.([0-9a-z-]{6,64})$/i;
export const LYRIC_VERSION_HISTORY_LIMIT_BYTES = 48000;

const fnv = (text: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
};
const uuid = () => (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
  ? crypto.randomUUID()
  : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
const genRef = (id: string) => { const m = GEN_RE.exec(id); return m ? m[2].replace(/-/g, '').slice(0, 8).toLowerCase() : ''; };
const originRef = (id: string) => 'o' + fnv(id);
export const PROVISIONAL_REF = 'p';

export const nodeKeyOfEntry = (id: string): VersionNodeKey | null => {
  const g = GEN_RE.exec(id); if (g) return `g${g[1]}` as VersionNodeKey;
  const e = EDIT_RE.exec(id); if (e) return `e${e[1]}${e[2].toUpperCase()}` as VersionNodeKey;
  return null;
};

export type ResolvedLyricVersions = {
  lang: string;
  // 'confirmed' 최초 원본 확정 / 'unconfirmed' 불확실 레거시(임시 기준으로 이용) / 'none' 아직 기록 없음(현재 가사가 곧 최초 원본)
  originStatus: 'confirmed' | 'unconfirmed' | 'none';
  // 확정 원본 entry. 'none' 은 현재 가사로 만든 가상 entry(id '' ), 'unconfirmed' 는 null.
  origin: LyricHistoryEntry | null;
  // 재생성·수정의 기준 가사: 확정 원본, 아니면 임시 기준(= 현재 보이는 가사 쪽 기존 entry)
  base: LyricHistoryEntry | null;
  baseRef: string;
  gens: Partial<Record<GenerationNumber, LyricHistoryEntry>>;
  edits: Record<ParentNumber, Partial<Record<EditLetter, LyricHistoryEntry>>>;
  // 영속 selectedId 가 가리키는 노드(없으면 구버전 '현재' 가사)
  currentKey: VersionNodeKey | null;
  hiddenCount: number; // 표시하지 않고 보존 중인 entry 수(기존 이력·가려진 중복·귀속 불명 수정본)
  // 같은 슬롯(번호/글자+부모 참조)에 더 새로운 entry 가 있고 at 이 엄격히 더 작은 중복. 삭제·교체 뒤 되살아난 옛 버전 등 확실히 대체된 것만(at 동률·귀속 불명은 제외).
  // 같은 문서 쓰기 사슬에서 새 entry 의 at 은 항상 기존 최댓값보다 크게 기록되므로(stamp) 기기 시계가 아니라 쓰기 순서가 근거다.
  duplicateIds: string[];
};

const newest = (list: LyricHistoryEntry[]) => list.sort((a, b) => b.at - a.at || b.id.localeCompare(a.id))[0];
const emptyEdits = (): ResolvedLyricVersions['edits'] => ({ 0: {}, 1: {}, 2: {}, 3: {} });

export const resolveLyricVersions = (
  lane: LyricHistoryV1[LyricHistoryLane] | undefined,
  lang: string,
  originId: string | undefined,
  currentText = '',
): ResolvedLyricVersions => {
  const same = (lane?.entries || []).filter(x => x.lang === lang);
  const status = resolveMusicNoteLyricOrigin(lane, lang, originId);
  const origin: LyricHistoryEntry | null = status.status === 'confirmed' ? status.entry
    : status.status === 'none' && currentText.trim() ? { id: '', at: 0, lang, text: currentText.trim(), title: '' } : null;
  const originEntryId = status.status === 'confirmed' && status.entry ? status.entry.id : '';
  const selected = same.find(x => x.id === lane?.selectedId);
  // 임시 기준(미확정 레거시): 이용 가능하지만 최초 원본이라 표시하지 않는다. 선택된 기존 entry → 없으면 기존 entry 중 가장 최근.
  const legacy = same.filter(x => !nodeKeyOfEntry(x.id));
  const provisional = status.status === 'unconfirmed' ? (legacy.find(x => x.id === selected?.id) || (legacy.length ? newest([...legacy]) : null)) : null;
  const base = origin || provisional;
  const baseRef = origin ? (originEntryId ? originRef(originEntryId) : originRef('')) : PROVISIONAL_REF;

  const gensAll: Record<number, LyricHistoryEntry[]> = {};
  const editsAll: Array<{ n: number; x: EditLetter; ref: string; entry: LyricHistoryEntry }> = [];
  for (const entry of same) {
    if (entry.id === originEntryId) continue;
    const g = GEN_RE.exec(entry.id);
    if (g) { (gensAll[Number(g[1])] ||= []).push(entry); continue; }
    const e = EDIT_RE.exec(entry.id);
    if (e) editsAll.push({ n: Number(e[1]), x: e[2].toUpperCase() as EditLetter, ref: e[3].toLowerCase(), entry });
  }
  const gens: ResolvedLyricVersions['gens'] = {};
  const duplicateIds: string[] = [];
  const supersede = (list: LyricHistoryEntry[], winner: LyricHistoryEntry) => { for (const x of list) if (x !== winner && x.at < winner.at) duplicateIds.push(x.id); };
  for (const n of GENERATION_NUMBERS) if (gensAll[n]?.length) { gens[n] = newest([...gensAll[n]]); supersede(gensAll[n], gens[n]!); }
  const edits = emptyEdits();
  const used = new Set<string>();
  const byParent: Record<string, LyricHistoryEntry[]> = {};
  for (const item of editsAll) {
    const parentRef = item.n === 0 ? baseRef : gens[item.n as GenerationNumber] ? genRef(gens[item.n as GenerationNumber]!.id) : '\u0000';
    if (item.ref !== parentRef || (item.n === 0 && !base)) continue; // 귀속 불명: 숨김·보존
    (byParent[item.n + item.x] ||= []).push(item.entry);
  }
  for (const [key, list] of Object.entries(byParent)) {
    const winner = newest(list);
    edits[Number(key[0]) as ParentNumber][key[1] as EditLetter] = winner;
    used.add(winner.id);
    supersede(list, winner);
  }
  const shown = new Set<string>([...used, ...Object.values(gens).map(x => x!.id), ...(origin?.id ? [origin.id] : [])]);
  const hiddenCount = same.filter(x => !shown.has(x.id)).length;
  let currentKey: VersionNodeKey | null = null;
  if (selected) {
    if (base && base.id && selected.id === base.id) currentKey = 'o';
    else {
      const key = nodeKeyOfEntry(selected.id);
      if (key && shown.has(selected.id)) currentKey = key;
    }
  }
  return { lang, originStatus: status.status, origin, base, baseRef, gens, edits, currentKey, hiddenCount, duplicateIds };
};

export const entryForNodeKey = (view: ResolvedLyricVersions, key: VersionNodeKey): LyricHistoryEntry | null => {
  if (key === 'o') return view.base;
  if (key[0] === 'g') return view.gens[Number(key[1]) as GenerationNumber] || null;
  return view.edits[Number(key[1]) as ParentNumber]?.[key[2] as EditLetter] || null;
};
// 전광판 문구: 원본 / 1 / 원본-A / 1-B. 확정 전 임시 기준은 '현재'.
export const lyricVersionLabel = (view: ResolvedLyricVersions, key: VersionNodeKey | null): string => {
  if (!key) return '현재';
  if (key === 'o') return view.originStatus === 'unconfirmed' ? '현재' : '원본';
  if (key[0] === 'g') return key[1];
  const parent = key[1] === '0' ? (view.originStatus === 'unconfirmed' ? '현재' : '원본') : key[1];
  return `${parent}-${key[2]}`;
};
export const lyricVersionParentLabel = (view: ResolvedLyricVersions, parent: ParentNumber) =>
  parent === 0 ? (view.originStatus === 'unconfirmed' ? '현재(임시 기준)' : '원본') : `${parent}번 가사`;
// 삭제/교체 시 함께 사라지는 수정본 글자들.
export const linkedEditLetters = (view: ResolvedLyricVersions, parent: GenerationNumber): EditLetter[] =>
  EDIT_LETTERS.filter(x => Boolean(view.edits[parent][x]));
export const firstFreeGeneration = (view: ResolvedLyricVersions): GenerationNumber | null =>
  GENERATION_NUMBERS.find(n => !view.gens[n]) ?? null;

// ── 쓰기 패치 ────────────────────────────────────────────────────────────────────────────────────────────
export type LyricVersionOperation =
  | { type: 'generate'; n: GenerationNumber; text: string; title?: string; replace?: boolean }
  | { type: 'edit'; parent: ParentNumber; letter: EditLetter; text: string; replace?: boolean }
  | { type: 'deleteGeneration'; n: GenerationNumber }
  | { type: 'deleteEdit'; parent: ParentNumber; letter: EditLetter };

const fail = (code: string): never => { throw new Error(code); };

// 한 번의 기존 가사 저장 경로(W1)로 보낼 patch 를 만든다. 입력 song 은 바꾸지 않는다.
// 다른 언어의 entry·기존 이력·최초 원본 id 는 어떤 연산에서도 삭제하지 않는다.
export const buildLyricVersionPatch = (song: any, slot: MusicNoteLyricSlot, op: LyricVersionOperation) => {
  const slots = musicNoteLyricSlots(song);
  const current = slots[slot];
  if (!current.text.trim()) return fail('lyric-version-empty-current');
  const lane = lyricHistoryLaneForCurrent(song?.lyricGenerationHistoryV1, current, current.lane);
  const archive = readRecentLyricHistory(song?.lyricGenerationHistoryV1);
  let entries = [...(archive[lane]?.entries || [])];
  const lang = current.lang;
  const existingOrigins = readLyricOriginIds(song?.lyricOriginIdsV1);
  const laneOrigins: Record<string, string> = { ...(existingOrigins[lane] || {}) };
  const priorSelectedId = archive[lane]?.selectedId || '';
  const maxAt = () => entries.reduce((m, x) => Math.max(m, x.at), -1);
  const stamp = () => Math.max(Date.now(), maxAt() + 1);

  // 최초 원본 id 기록(같은 저장에 편승): 기록 없음 → 확실하면 자동, 기록이 아직 없는 언어면 현재 가사를 원본 entry 로 보존.
  if (laneOrigins[lang] === undefined) {
    const resolved = resolveMusicNoteLyricOrigin(archive[lane], lang);
    if (resolved.status === 'none') {
      const before: LyricHistoryEntry = { id: 'lv1o.' + uuid(), at: stamp(), lang, text: current.text.trim(), title: current.title };
      entries.push(before);
      laneOrigins[lang] = before.id;
    } else {
      const plan = planMusicNoteLyricOriginIds(archive, lane, null, { id: 'x', at: 0, lang, text: 'x', title: '' }, {});
      laneOrigins[lang] = plan[lang] ?? '';
    }
  }
  const view = resolveLyricVersions({ entries, selectedId: priorSelectedId }, lang, laneOrigins[lang], current.text);
  const baseParentRef = (parent: ParentNumber) => parent === 0 ? view.baseRef : (view.gens[parent] ? genRef(view.gens[parent]!.id) : '');
  const removeIds = new Set<string>();
  // 삭제·교체는 사용자가 동의한 슬롯의 모든 흔적(되살아난 가려진 중복 포함)과 그 생성본에 연결된 수정본(가려진 중복 포함)을 함께 지운다. 최초 원본은 대상이 될 수 없다.
  const dropGeneration = (n: GenerationNumber) => {
    const refs = new Set<string>();
    for (const x of entries) { const m = GEN_RE.exec(x.id); if (m && Number(m[1]) === n && x.lang === lang && x.id !== view.origin?.id) { removeIds.add(x.id); refs.add(genRef(x.id)); } }
    for (const x of entries) { const m = EDIT_RE.exec(x.id); if (m && Number(m[1]) === n && x.lang === lang && refs.has(m[3].toLowerCase())) removeIds.add(x.id); }
  };
  const dropEditSlot = (parent: ParentNumber, letter: EditLetter) => {
    for (const x of entries) { const m = EDIT_RE.exec(x.id); if (m && Number(m[1]) === parent && m[2].toUpperCase() === letter && x.lang === lang && m[3].toLowerCase() === baseParentRef(parent)) removeIds.add(x.id); }
  };
  let target: LyricHistoryEntry | null = null;
  const text = 'text' in op ? op.text.trim() : '';
  if ('text' in op && !text) return fail('lyric-version-empty-text');

  if (op.type === 'generate') {
    if (view.gens[op.n] && !op.replace) return fail('lyric-version-slot-occupied');
    if (!view.gens[op.n] && op.replace) return fail('lyric-version-slot-missing');
    if (!view.base) return fail('lyric-version-no-base');
    dropGeneration(op.n);
    target = { id: `lv1g${op.n}.${uuid()}`, at: 0, lang, text, title: String(op.title ?? current.title) };
  } else if (op.type === 'edit') {
    if (op.parent !== 0 && !view.gens[op.parent]) return fail('lyric-version-parent-missing');
    if (op.parent === 0 && !view.base) return fail('lyric-version-parent-missing');
    const old = view.edits[op.parent][op.letter];
    if (old && !op.replace) return fail('lyric-version-slot-occupied');
    if (old) dropEditSlot(op.parent, op.letter);
    target = { id: `lv1e${op.parent}${op.letter}.${baseParentRef(op.parent)}.${uuid()}`, at: 0, lang, text, title: current.title };
  } else if (op.type === 'deleteGeneration') {
    if (!view.gens[op.n]) return fail('lyric-version-slot-missing');
    dropGeneration(op.n);
  } else {
    const old = view.edits[op.parent][op.letter];
    if (!old) return fail('lyric-version-slot-missing');
    dropEditSlot(op.parent, op.letter);
  }
  // 승인된 저장에 편승한 정리: 같은 슬롯에서 확실히 대체된(at 이 엄격히 더 오래된) 중복만. 불확실한 레거시·귀속 불명 entry 는 어떤 경우에도 지우지 않는다.
  for (const id of view.duplicateIds) if (id !== view.origin?.id) removeIds.add(id);

  entries = entries.filter(x => !removeIds.has(x.id));
  let selected: LyricHistoryEntry | undefined;
  if (target) { selected = { ...target, at: stamp() }; entries.push(selected); }
  else {
    // 삭제: 지금 영속 현재 가사가 사라지면 가장 가까운 남은 버전으로 현재를 옮긴다(제목은 건드리지 않는다).
    selected = entries.find(x => x.id === priorSelectedId);
    if (!selected) {
      const parent = op.type === 'deleteEdit' ? (op.parent === 0 ? view.base : view.gens[op.parent]) : null;
      const sameLang = entries.filter(x => x.lang === lang);
      selected = (parent && entries.find(x => x.id === parent.id)) || (view.origin?.id ? entries.find(x => x.id === view.origin!.id) : undefined)
        || sameLang.sort((a, b) => b.at - a.at || b.id.localeCompare(a.id))[0];
    }
    if (!selected) return fail('lyric-version-no-remaining');
  }
  const nextHistory: LyricHistoryV1 = { ...archive, [lane]: { entries: entries.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id)), selectedId: selected.id } };
  assertRecentLyricHistoryBudget(nextHistory);
  const lyricOriginIdsV1 = mergeLyricOriginIds(existingOrigins, { [lane]: laneOrigins }, song?.lyricGenerationHistoryV1);
  assertLyricOriginReferencesKept(existingOrigins, song?.lyricGenerationHistoryV1, lyricOriginIdsV1, nextHistory);
  const applied = song?.appliedKeywords || {};
  return {
    lyrics: { ...(song?.lyrics || {}), [slot]: selected.text },
    lyricGenerationHistoryV1: nextHistory,
    lyricOriginIdsV1,
    appliedKeywords: { lyricsByLanguage: { ...(applied.lyricsByLanguage || {}), [lang]: selected.text } },
  };
};

// AI 호출 전에 저장 공간을 확인한다(비용 보호). 추가될 본문의 여유(기준 본문 1.3배)를 포함해 한도를 넘으면 true.
export const lyricVersionWouldExceedCapacity = (song: any, extraText: string, removedBytes = 0) => {
  const bytes = recentLyricBytes(song?.lyricGenerationHistoryV1 ?? null);
  const extra = new TextEncoder().encode(extraText).length * 1.3 + 400;
  return bytes - removedBytes + extra > LYRIC_VERSION_HISTORY_LIMIT_BYTES;
};
