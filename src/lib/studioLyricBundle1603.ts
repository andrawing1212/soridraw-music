// #1603 APP498 — Studio 최근생성곡 하트 = '선택한 부모 가사 묶음'을 한 Music Note 곡으로 독립 저장.
// 순수 함수(읽기·쓰기·네트워크 없음). 화면에 표시 중인 노드로부터 부모 묶음을 정하고, 그 묶음만 담은 '투영 곡'을 만든다.
//   · 부모 = 원본 또는 추가 생성 1·2·3. 같은 부모의 수정본 A/B/C 는 같은 묶음(같은 하트 상태).
//   · 모든 언어 카드가 원본 부모면 신원·payload 신원을 바꾸지 않는다(기존 저장곡/문서 ID 호환). 하나라도 생성본 부모면 그 생성본의
//     불변 생성 uuid 로 별도 신원을 만든다(번호 재사용·교체는 새 uuid 라 구분되고, 숫자/본문/시간으로 ID 를 만들지 않는다).
//   · 새 곡에서 선택한 부모는 불변 원본(lv1o.{부모 uuid})이 되고 그 부모의 A/B/C 는 lv1e0X 로 귀속된다. entry id 는 결정적이라
//     재시도·2기기 동시 첫 저장이 같은 문서·같은 entry 로 수렴한다(arrayUnion 멱등). 다른 부모의 가사·수정본은 포함하지 않는다.
import {
  readRecentLyricHistory, readLyricOriginIds, musicNoteLyricSlots, buildStudioHeartWritePayload,
  type LyricHistoryEntry, type LyricHistoryLane, type LyricHistoryV1, type MusicNoteLyricSlot,
} from './recentUnconfirmedRecovery436';
import {
  resolveSongLyricVersionView, inferLyricOriginId, originRef, parseLyricEditId, parseLyricGenerationId,
  type EditLetter, type ParentNumber, type VersionNodeKey, EDIT_LETTERS,
} from './musicNoteLyricVersions1603';
import { createSoridrawSongId } from '../data/v2LiveMutation';

export type BundleCursors = Partial<Record<MusicNoteLyricSlot, VersionNodeKey | null | undefined>>;
export type StudioHeartBundle = {
  /** 곡에 슬롯 이력(lv1*)이 있어 투영이 적용된다. false 면 song 은 입력 그대로다. */
  active: boolean;
  /** 생성본 부모가 포함되어 별도 신원(별도 favorite 문서)을 쓴다. */
  independent: boolean;
  /** 별도 신원 키(= 투영 곡의 recentSongSyncKey). 독립 묶음일 때만 값이 있다. */
  identityKey: string | null;
  /** 슬롯별 부모 표기(예: 'korean:g<uuid>'). 원본 부모 슬롯은 생략. */
  tokens: string;
  song: any;
};

export const STUDIO_HEART_BUNDLE_ERROR = 'error';
const SLOTS: readonly MusicNoteLyricSlot[] = ['korean', 'english'];
const hasVersionEntries = (history: unknown): boolean => {
  try {
    const archive = readRecentLyricHistory(history);
    return Object.values(archive).some(lane => lane?.entries.some(x => /^lv1[geo]/i.test(x.id)));
  } catch { return false; }
};
const parentOfKey = (key: VersionNodeKey | null): ParentNumber => (!key || key === 'o' ? 0 : (Number(key[1]) as ParentNumber));

const fnv = (text: string, seed: number) => {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
};
// 입력이 같으면 항상 같은 128 bit 해시(기기·재시도와 무관). 암호용이 아니라 신원 구분용이다.
export const deterministicHex32 = (text: string) =>
  fnv(text, 0x811c9dc5) + fnv(text + '\u0001', 0x01000193) + fnv(text + '\u0002', 0x9e3779b1) + fnv([...text].reverse().join(''), 0x85ebca6b);

type LanePlan = {
  lane: LyricHistoryLane; lang: string; slot: MusicNoteLyricSlot; parent: ParentNumber;
  entries: LyricHistoryEntry[]; selectedId: string; text: string; originId: string | undefined; originAt: number | null; token: string;
};

export const projectStudioHeartBundle = (
  song: any,
  cursors: BundleCursors,
  opts: { sourceKey: string; docIdFor?: (identityKey: string) => string; songCreatedAtMs?: number | null },
): StudioHeartBundle => {
  const inactive: StudioHeartBundle = { active: false, independent: false, identityKey: null, tokens: '', song };
  if (!song || typeof song !== 'object' || !hasVersionEntries(song.lyricGenerationHistoryV1)) return inactive;
  try {
    const slots = musicNoteLyricSlots(song);
    const archive = readRecentLyricHistory(song.lyricGenerationHistoryV1);
    const origins = readLyricOriginIds(song.lyricOriginIdsV1);
    const plans: LanePlan[] = [];
    for (const slot of SLOTS) {
      if (!slots[slot].text.trim()) continue;
      const view = resolveSongLyricVersionView(song, slot, cursors[slot] ?? null);
      const { versions, lane } = view; const lang = view.current.lang;
      const laneEntries = archive[lane]?.entries || [];
      const key: VersionNodeKey | null = view.viewKey ?? (versions.originStatus !== 'confirmed' && versions.base ? 'o' : null);
      const parent = parentOfKey(key);
      const shown = view.entry; // 표시 중인 본문(커서 반영)
      if (parent === 0) {
        // 원본 묶음: 원본/그 수정본/기존(슬롯 밖) 이력은 그대로 두고 같은 언어의 다른 부모(생성본·그 수정본)만 뺀다. id 는 바꾸지 않는다(기존 저장곡 호환).
        const kept = laneEntries.filter(x => {
          if (x.lang !== lang) return true;
          if (parseLyricGenerationId(x.id)) return false;
          const e = parseLyricEditId(x.id);
          return !(e && e.parent !== 0);
        });
        const wanted = shown.id && kept.some(x => x.id === shown.id) ? shown.id : '';
        const persisted = archive[lane]?.selectedId || '';
        const selectedId = wanted || (kept.some(x => x.id === persisted) ? persisted : (versions.base?.id && kept.some(x => x.id === versions.base!.id) ? versions.base.id : (kept[0]?.id || '')));
        const originId = inferLyricOriginId(archive[lane], lang, origins[lane]?.[lang]);
        plans.push({
          lane, lang, slot, parent: 0, entries: kept, selectedId, text: shown.text,
          originId: originId && kept.some(x => x.id === originId) ? originId : undefined,
          originAt: versions.originStatus === 'unconfirmed' ? null : (Number(opts.songCreatedAtMs) > 0 ? Number(opts.songCreatedAtMs) : null), token: '',
        });
        continue;
      }
      const gen = versions.gens[parent as 1 | 2 | 3];
      const parsed = gen ? parseLyricGenerationId(gen.id) : null;
      if (!gen || !parsed) throw new Error('studio-heart-bundle-parent-missing');
      const originId = 'lv1o.' + parsed.uuid;
      const originRefText = originRef(originId);
      const entries: LyricHistoryEntry[] = [{ id: originId, at: gen.at, lang, text: gen.text, title: gen.title }];
      let selectedId = originId;
      for (const letter of EDIT_LETTERS as readonly EditLetter[]) {
        const edit = versions.edits[parent][letter];
        const e = edit ? parseLyricEditId(edit.id) : null;
        if (!edit || !e) continue;
        const next: LyricHistoryEntry = { id: `lv1e0${letter}.${originRefText}.${e.uuid}`, at: edit.at, lang, text: edit.text, title: edit.title };
        entries.push(next);
        if (key === `e${parent}${letter}`) selectedId = next.id;
      }
      plans.push({ lane, lang, slot, parent, entries, selectedId, text: shown.text, originId, originAt: gen.at, token: `${slot}:${parsed.uuid}` });
    }
    if (!plans.length) return inactive;
    const independent = plans.some(p => p.parent !== 0);
    const tokens = plans.filter(p => p.token).map(p => p.token).join('|');

    const history: LyricHistoryV1 = independent ? {} : { ...archive };
    const originIds: Record<string, Record<string, string>> = independent ? {} : Object.fromEntries(Object.entries(origins).map(([k, v]) => [k, { ...(v as Record<string, string>) }]));
    const applied: Record<string, any> = { ...(song.appliedKeywords || {}) };
    const lyricsByLanguage: Record<string, string> = { ...(applied.lyricsByLanguage || {}) };
    const lyrics: Record<string, any> = { ...(song.lyrics || {}) };
    const originAt: Record<string, number> = {};
    const written = new Set<LyricHistoryLane>();
    for (const p of plans) {
      if (p.entries.length) {
        // 드물게 두 언어 카드가 같은 lane 을 쓰면 앞 카드의 기록에 이 언어 것만 덧붙인다(덮어쓰기 금지).
        const prior = written.has(p.lane) ? (history[p.lane]?.entries.filter(x => x.lang !== p.lang) ?? []) : [];
        const own = prior.length ? p.entries.filter(x => x.lang === p.lang) : p.entries;
        history[p.lane] = { entries: [...prior, ...own].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id)), selectedId: p.selectedId };
        written.add(p.lane);
      }
      if (p.originId) { (originIds[p.lane] ||= {})[p.lang] = p.originId; }
      lyrics[p.slot] = p.text;
      if (p.slot === 'english') delete lyrics.foreign;
      lyricsByLanguage[p.lang] = p.text;
      if (p.originAt) originAt[p.lang] = p.originAt;
    }
    const out: Record<string, any> = {
      ...song,
      lyrics,
      lyricGenerationHistoryV1: history,
      ...(Object.keys(originIds).length ? { lyricOriginIdsV1: originIds } : {}),
    };
    applied.lyricsByLanguage = lyricsByLanguage;
    applied.lyricBundleV1 = { v: 1, parents: tokens || 'origin', originAt };
    if (!independent) { out.appliedKeywords = applied; return { active: true, independent: false, identityKey: null, tokens, song: out }; }

    // ── 독립 신원: 생성 batch 신원에 부모 토큰을 접미한다(모든 신원 도출 지점이 generationBatchId 를 먼저 보므로 한 곳만 바꾸면 된다).
    const sourceBatch = String(applied.generationBatchId || '').trim() || 'src';
    const sourceIndex = Math.floor(Number(applied.generationIndex || 0));
    const bundleBatch = `${sourceBatch}~lv${deterministicHex32(tokens).slice(0, 16)}`;
    const index = Number.isFinite(sourceIndex) && sourceIndex > 0 ? sourceIndex : 1;
    applied.lyricBundleV1.sourceKey = opts.sourceKey;
    applied.generationBatchId = bundleBatch;
    applied.generationIndex = index;
    const identityKey = `generation:${bundleBatch}:${index}`;
    out.appliedKeywords = applied;
    out.recentSongSyncKey = identityKey;
    // sourceKey 는 구형 곡(생성 batch ID 없음)에서 기기마다 다를 수 있어 신원에 쓰지 않는다. identityKey 는 batch+부모 uuid 토큰뿐이라 기기와 무관하다.
    out.soridrawSongId = createSoridrawSongId(() => deterministicHex32(identityKey));
    for (const key of ['recentFavoriteDetachedAt', 'recentFavoriteExplicitlyUnsavedAt', 'recentFavoriteIdentityHealedAt', 'recentLegacySourceId', 'recentLegacyCreatedAtMs']) delete out[key];
    const docId = opts.docIdFor ? opts.docIdFor(identityKey) : '';
    if (docId) { out.favoriteFirestoreId = docId; out.musicNoteFavoriteId = docId; }
    else { delete out.favoriteFirestoreId; delete out.musicNoteFavoriteId; }
    return { active: true, independent: true, identityKey, tokens, song: out };
  } catch {
    // 투영에 실패하면 곡 전체(다른 부모 포함)를 원본 신원으로 저장하지 않도록 오류 표식을 남긴다. 호출자는 저장을 거부한다(데이터 변경 0).
    return { ...inactive, tokens: STUDIO_HEART_BUNDLE_ERROR };
  }
};

// 부모 묶음 저장의 Firestore 쓰기 방식(읽기 0: 이미 가진 정보만 사용).
//  · 'protect': 문서가 이미 있음(또는 해제·삭제 이력이 있어 서버에 남아 있을 수 있음) → 가사·이력·원본 id 를 보내지 않는다(Music Note 쪽 슬롯·선택·삭제 보호).
//  · 'union'  : 문서가 없다고 볼 근거가 충분함 → 선택 묶음의 결정적 entry 를 모두 arrayUnion 으로 저장(첫 저장 가사 누락 방지, 멱등).
//  · undefined: 기존 보호 경로 그대로.
// 원본 부모(비독립)는 30초 배치 경로에서 favoriteFirestoreId 가 항상 결정적 문서 ID 로 채워지므로 '연결 없음'이 아니라
// '연결 ID = 이 곡의 결정적 문서 ID' 이고, 카탈로그에 없고, 해제·분리 이력이 없고, 로컬 카탈로그가 확실할 때만 첫 저장으로 본다.
// 독립 부모는 문서 ID 가 항상 이 묶음 전용 결정적 ID 다. 해제(soft unsave)·삭제 뒤에는 로컬 카탈로그에서만 빠지고 서버 문서는 남아 있을 수 있으므로
// 기존 tombstone/해제 이력이 있으면 기존 문서로 보고 'protect' 한다(삭제한 수정본 부활·선택 버전 덮어쓰기 방지). 기존 재저장 정확 읽기에서
// 문서가 없다고 이미 확인된 경우에만 이력이 있어도 첫 저장으로 본다. 이력 없는 독립 묶음은 첫 저장이므로 'union'.
export type StudioHeartBundleWriteMode = 'protect' | 'union' | undefined;
export const decideStudioHeartBundleWrite = (input: {
  hasBundleTag: boolean; hasDocRef: boolean; independent: boolean; docExists: boolean;
  linkedAuthorityId: string; deterministicDocId: string;
  explicitlyUnsaved: boolean; detached: boolean; tombstoned: boolean; catalogCertain: boolean;
  /** 이미 수행된 정확 문서 읽기(기존 재저장 경로)에서 문서가 없음이 확인됨. 추가 읽기로 얻는 값이 아니다. */
  docConfirmedMissing?: boolean;
}): StudioHeartBundleWriteMode => {
  if (!input.hasBundleTag || !input.hasDocRef) return undefined;
  if (input.docExists) return 'protect';
  if (input.independent) {
    if (input.docConfirmedMissing) return 'union';
    return input.explicitlyUnsaved || input.detached || input.tombstoned ? 'protect' : 'union';
  }
  if (input.explicitlyUnsaved || input.detached || input.tombstoned) return undefined;
  if (input.linkedAuthorityId && input.linkedAuthorityId !== input.deterministicDocId) return undefined;
  return input.catalogCertain ? 'union' : undefined;
};

const KEPT_LYRIC_FIELDS = ['lyrics', 'lyricGenerationHistoryV1', 'lyricOriginIdsV1', 'appliedKeywords'] as const;

// App.tsx toggleFavorite 의 하트 저장 쓰기 계획(순수 함수, 읽기·쓰기 0). 실제 앱이 이 함수로 payload 를 만들고 격리 검사도 같은 함수를 실행한다.
//  · writePayload: setDoc(merge) 에 보낼 Firestore payload.
//  · keptLyricFields: 보호 저장일 때 로컬 화면·동기화 항목이 유지할 기존 문서의 가사 칸.
//  · localRowIsSummary: 기존 문서 내용을 모르는 보호 저장 → 이 기기 행은 가사 없는 요약 행이므로 __catalogSummary 를 켜서 Music Note 상세 열기 때 기존 정확 문서 hydrate 를 타게 한다(추가 읽기 아님).
export const planStudioHeartFavoriteWrite = (input: {
  payload: Record<string, any>;
  arrayUnion: (...items: any[]) => unknown;
  docRefId: string;
  bundleTag: unknown;
  independent: boolean;
  /** 서버에서 읽은 기존 문서 또는 로컬 카탈로그의 같은 ID 문서. 없으면 null. */
  existingDoc: Record<string, any> | null;
  docConfirmedMissing: boolean;
  linkedAuthorityId: string; deterministicDocId: string;
  explicitlyUnsaved: boolean; detached: boolean; tombstoned: boolean; catalogCertain: boolean;
  knownNewDocument: boolean;
}): { mode: StudioHeartBundleWriteMode; writePayload: Record<string, any>; keptLyricFields: Record<string, any>; localRowIsSummary: boolean } => {
  const hasDocRef = Boolean(input.docRefId);
  const existingDoc = input.bundleTag && hasDocRef ? input.existingDoc : null;
  const mode = decideStudioHeartBundleWrite({
    hasBundleTag: Boolean(input.bundleTag), hasDocRef, independent: input.independent, docExists: Boolean(existingDoc),
    linkedAuthorityId: input.linkedAuthorityId, deterministicDocId: input.deterministicDocId,
    explicitlyUnsaved: input.explicitlyUnsaved, detached: input.detached, tombstoned: input.tombstoned, catalogCertain: input.catalogCertain,
    docConfirmedMissing: input.docConfirmedMissing,
  });
  const writePayload = buildStudioHeartWritePayload(input.payload, hasDocRef, input.arrayUnion, { knownNewDocument: input.knownNewDocument, lyricBundle: mode });
  let keptLyricFields: Record<string, any> = existingDoc
    ? Object.fromEntries(KEPT_LYRIC_FIELDS.filter(key => existingDoc[key] !== undefined).map(key => [key, existingDoc[key]]))
    : {};
  const localRowIsSummary = mode === 'protect' && !existingDoc;
  if (localRowIsSummary) {
    // 기존 문서 내용을 모르는 보호 저장(해제 이력 기반): Studio 사본의 가사·이력·선택을 이 기기 화면·동기화 항목에 문서 값처럼 싣지 않는다.
    // 값을 undefined 로 덮어 이 기기 행은 요약 행처럼 가사 없이 두고(상세 열람 시 서버 문서 사용), 서버 문서는 위 protect payload 가 건드리지 않는다.
    const { lyricsByLanguage: _byLanguage, ...keywords } = (input.payload.appliedKeywords && typeof input.payload.appliedKeywords === 'object' ? input.payload.appliedKeywords : {}) as Record<string, any>;
    keptLyricFields = { lyrics: undefined, lyricGenerationHistoryV1: undefined, lyricOriginIdsV1: undefined, appliedKeywords: keywords };
  }
  return { mode, writePayload, keptLyricFields, localRowIsSummary };
};
