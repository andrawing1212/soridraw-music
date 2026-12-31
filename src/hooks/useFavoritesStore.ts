import { useState, useEffect } from 'react';
import { isMusicNoteItemRemoved } from '../lib/musicNoteSavedState';
import { getMusicNoteDetailSourceVersion } from '../lib/musicNoteDetailCache';
import { readKnownMusicNoteTitleRevision } from '../lib/musicNoteTitleRevision';

const musicNoteTitleFields = ['title', 'koreanTitle', 'englishTitle', 'displayGenre'] as const;

export const hasMusicNoteTitlePatch = (updates: Record<string, unknown>) =>
  musicNoteTitleFields.some(key => Object.hasOwn(updates, key));

const signatureKeys = ['title', 'koreanTitle', 'englishTitle'] as const;
const titleSignature = (song: any) => JSON.stringify(signatureKeys.map(key => (typeof song?.[key] === 'string' ? song[key] : '')));

// Provably older: a lower approved title revision, or (revisions equal or unknown) an earlier write time.
// Missing evidence on either side is never "older".
export const isOlderMusicNoteTitleRow = (row: any, reference: any): boolean => {
  const revision = readKnownMusicNoteTitleRevision(row);
  const referenceRevision = readKnownMusicNoteTitleRevision(reference);
  if (revision !== undefined && referenceRevision !== undefined && revision !== referenceRevision) return revision < referenceRevision;
  const version = getMusicNoteDetailSourceVersion(row);
  return version > 0 && version < getMusicNoteDetailSourceVersion(reference);
};

const getRecentGenerationSyncKey = (song: any): string => {
  if (!song || typeof song !== 'object') return '';
  const generationBatchId = String(song?.appliedKeywords?.generationBatchId || '').trim();
  const generationIndex = Math.floor(Number(song?.appliedKeywords?.generationIndex || 0));
  if (!generationBatchId || !Number.isFinite(generationIndex) || generationIndex <= 0) return '';
  return `generation:${generationBatchId}:${generationIndex}`;
};

// A title preview that another device published before its canonical write. It is ordered by the document's own
// revision lineage and by values (the starting value the sender edited from), never by comparing two devices'
// clocks and never by elapsed time: a sender that is still on the page (the write happens when it leaves) and a
// sender that is gone look the same from here, so only server evidence may end a preview.
type RemoteTitlePreview = {
  signalVersion: number;
  patch: Record<string, string>;
  baseVersion: number;
  // Per previewed key, every value that still counts as "not changed by someone else": the starting value the
  // sender edited from and the values of earlier previews of the same unsaved edit.
  accepted?: Record<string, string[]>;
};
const hasKeys = (value: object) => Object.keys(value).length > 0;
const asText = (value: unknown) => (typeof value === 'string' ? value : '');

// Pub/Sub store to keep the 400+ favorites out of App's main state
class FavoritesStore {
  private favorites: any[] = [];
  private statusMap = new Map<string, any>();
  private listeners = new Set<() => void>();
  private titleDraftUid = '';
  // This device's own unsaved title edit. `signalVersion` is the RTDB version its preview got (UID-wide monotonic),
  // which orders two devices' confirmations without comparing their clocks.
  private titleDrafts = new Map<string, { version: number; patch: Record<string, string>; signalVersion?: number; supersededKeys?: string[]; settledKeys?: string[] }>();
  // Another device's unconfirmed title edit, kept apart from the local draft so display and storage never mix.
  private remoteTitlePreviews = new Map<string, RemoteTitlePreview>();
  private titleDraftSources = new WeakMap<object, any>();
  // #1604: a title the detail loaded from the song's own document, newer than the list row it was opened from.
  // It replaces exactly that older row title; any other value or a newer row is shown as it is. Display only.
  private confirmedTitles = new Map<string, { listed: string; patch: Record<string, string>; reference: Record<string, unknown> }>();

  // The existing IndexedDB draft owns durability. Keep the list presentation
  // separate from the source row used for detail hydration and draft pruning.
  getMusicNoteTitleSource(song: any) {
    return song && (this.titleDraftSources.get(song) || song);
  }

  private ensureTitleUid(uid: string) {
    if (this.titleDraftUid !== uid) {
      this.titleDraftUid = uid;
      this.titleDrafts.clear();
      this.remoteTitlePreviews.clear();
      this.confirmedTitles.clear();
    }
  }

  rememberConfirmedMusicNoteTitle(uid: string, sourceId: string, listed: any, detail: any) {
    if (!uid || !sourceId || !listed || !detail || titleSignature(listed) === titleSignature(detail)) return;
    // A row that knows an approved revision the detail cannot name is not proven older.
    if (readKnownMusicNoteTitleRevision(listed) !== undefined && readKnownMusicNoteTitleRevision(detail) === undefined) return;
    if (!isOlderMusicNoteTitleRow(listed, detail)) return;
    const patch: Record<string, string> = {};
    for (const key of musicNoteTitleFields) {
      if (typeof detail[key] === 'string') patch[key] = detail[key];
    }
    this.ensureTitleUid(uid);
    this.confirmedTitles.set(sourceId, {
      listed: titleSignature(listed),
      patch,
      reference: { titleRevision: detail.titleRevision, updatedAtMs: getMusicNoteDetailSourceVersion(detail) },
    });
    this.setFavorites(this.favorites);
  }

  private applyConfirmedMusicNoteTitle(sourceId: string, source: any) {
    const confirmed = this.confirmedTitles.get(sourceId);
    if (!confirmed || titleSignature(source) !== confirmed.listed || !isOlderMusicNoteTitleRow(source, confirmed.reference)) return source;
    const revision = readKnownMusicNoteTitleRevision(confirmed.reference);
    return { ...source, ...confirmed.patch, ...(revision === undefined ? {} : { titleRevision: revision }) };
  }

  // This device's list row without any unsaved edit: what other writers have made of the song.
  getConfirmedMusicNoteTitleRow(sourceId: string) {
    const row = this.favorites.find(song => String(song?.firestoreId || song?.id || '').trim() === sourceId);
    const source = this.getMusicNoteTitleSource(row);
    return source ? this.applyConfirmedMusicNoteTitle(sourceId, source) : null;
  }

  rememberMusicNoteTitleDraft(uid: string, sourceId: string, version: number, updates: Record<string, unknown>) {
    if (!uid || !sourceId) return;
    const patch: Record<string, string> = {};
    for (const key of musicNoteTitleFields) {
      if (typeof updates[key] === 'string') patch[key] = updates[key];
    }
    if (!hasKeys(patch)) return;
    this.ensureTitleUid(uid);
    const previous = this.titleDrafts.get(sourceId);
    if (previous && previous.version >= version) return;
    // The same unsaved edit recorded again (restore, persist ack) keeps its confirmation order. A different edit is a
    // new confirmation: it gets its own signal version once that preview is published.
    const sameEdit = previous && Object.keys(patch).length === Object.keys(previous.patch).length
      && Object.entries(patch).every(([key, value]) => previous.patch[key] === value);
    this.titleDrafts.set(sourceId, {
      version,
      patch,
      ...(sameEdit && previous.signalVersion ? { signalVersion: previous.signalVersion } : {}),
      ...(sameEdit && previous.supersededKeys ? { supersededKeys: previous.supersededKeys } : {}),
      ...(sameEdit && previous.settledKeys ? { settledKeys: previous.settledKeys } : {}),
    });
    this.setFavorites(this.favorites);
  }

  // The RTDB version this device's own preview of the current local edit received. Returns the title keys of
  // the local edit that another device had already confirmed later (their preview arrived first).
  noteLocalMusicNoteTitleSignal(uid: string, sourceId: string, signalVersion: number) {
    if (this.titleDraftUid !== uid) return [] as string[];
    const draft = this.titleDrafts.get(sourceId);
    if (!draft || !hasKeys(draft.patch) || !(signalVersion > 0)) return [] as string[];
    draft.signalVersion = Math.max(draft.signalVersion || 0, Math.floor(Number(signalVersion) || 0));
    const before = new Set(draft.supersededKeys || []);
    const keys = this.supersededLocalTitleKeys(uid, sourceId, draft.patch).filter(key => !before.has(key));
    this.setFavorites(this.favorites);
    return keys;
  }

  // Keys of this device's unsaved title edit that another device confirmed LATER (higher RTDB version) with a
  // different value and that are still unsaved there. The later confirmation is the user's latest intent.
  supersededLocalTitleKeys(uid: string, sourceId: string, updates: Record<string, unknown>) {
    if (this.titleDraftUid !== uid) return [] as string[];
    const draft = this.titleDrafts.get(sourceId);
    if (!draft) return [] as string[];
    const remote = this.remoteTitlePreviews.get(sourceId);
    const keys = new Set(draft.supersededKeys || []);
    if (draft.signalVersion && remote && remote.signalVersion > draft.signalVersion) {
      for (const key of Object.keys(remote.patch)) {
        // Same value too: the later device writes that key, a second write would only move the revision.
        if (Object.hasOwn(draft.patch, key)) keys.add(key);
      }
    }
    // Remembered for good: the later device's own write (which ends its preview) must not make this device's
    // earlier title look current again. A new edit on this device creates a new draft entry and starts over.
    if (keys.size) draft.supersededKeys = [...keys];
    return [...keys].filter(key => Object.hasOwn(updates, key) && Object.hasOwn(draft.patch, key));
  }

  // True only when every superseded key of this device's unsaved edit has been proven saved by the other device
  // (canonical row, newer revision, showing its value). A newer revision or the preview alone is no proof.
  supersededTitleSettled(uid: string, sourceId: string) {
    if (this.titleDraftUid !== uid) return false;
    const draft = this.titleDrafts.get(sourceId);
    return Boolean(draft?.supersededKeys?.length && draft.supersededKeys.every(key => draft.settledKeys?.includes(key)));
  }

  getLocalMusicNoteTitlePatch(uid: string, sourceId: string) {
    return this.titleDraftUid === uid ? { ...(this.titleDrafts.get(sourceId)?.patch || {}) } : {};
  }

  getRemoteMusicNoteTitlePatch(uid: string, sourceId: string) {
    return this.titleDraftUid === uid ? { ...(this.remoteTitlePreviews.get(sourceId)?.patch || {}) } : {};
  }

  // Another device's unconfirmed title edit. Only the keys it really changed are shown. A key stops being
  // previewed when the canonical row proves it settled (newer revision showing the preview value) or while it
  // shows a value that is neither the starting value nor the preview (someone else changed it).
  // Returns the local keys this preview supersedes (the other device confirmed later than this device).
  rememberRemoteMusicNoteTitlePreview(uid: string, sourceId: string, signalVersion: number, patch: Record<string, unknown>, baseVersion: number, baseValues?: Record<string, string | string[]>) {
    if (!uid || !sourceId) return [] as string[];
    const clean: Record<string, string> = {};
    for (const key of musicNoteTitleFields) {
      if (typeof patch[key] === 'string') clean[key] = patch[key] as string;
    }
    if (!hasKeys(clean)) return [] as string[];
    this.ensureTitleUid(uid);
    const previous = this.remoteTitlePreviews.get(sourceId);
    if (previous && previous.signalVersion >= signalVersion) return [] as string[];
    // A newer preview of the same unsaved edit continues the earlier one: earlier previewed keys stay previewed
    // and earlier preview values stay acceptable starting values (they were merged into this device's rows).
    const patchAll: Record<string, string> = { ...(previous ? previous.patch : {}), ...clean };
    let accepted: Record<string, string[]> | undefined;
    for (const key of Object.keys(patchAll)) {
      const values = new Set<string>([
        ...(previous?.accepted?.[key] ?? []),
        ...(previous && typeof previous.patch[key] === 'string' ? [previous.patch[key]] : []),
        ...(baseValues ? ([] as unknown[]).concat(baseValues[key] ?? []).filter((v): v is string => typeof v === 'string') : []),
      ]);
      if (values.size) (accepted ||= {})[key] = [...values];
    }
    this.remoteTitlePreviews.set(sourceId, {
      signalVersion,
      patch: patchAll,
      baseVersion: previous ? previous.baseVersion : Math.max(0, Number(baseVersion) || 0),
      ...(accepted ? { accepted } : {}),
    });
    const localDraft = this.titleDrafts.get(sourceId);
    const before = new Set(localDraft?.supersededKeys || []);
    const newlySuperseded = this.supersededLocalTitleKeys(uid, sourceId, localDraft?.patch || {}).filter(key => !before.has(key));
    this.setFavorites(this.favorites);
    return newlySuperseded;
  }

  // Keys of the remote preview that still apply to this canonical row. A key leaves the preview for good only
  // when the row proves it settled; "someone else changed it" is re-evaluated on every row so a stale cached row
  // can never end a preview by accident.
  private activeRemoteTitlePatch(sourceId: string, source: any) {
    const remote = this.remoteTitlePreviews.get(sourceId);
    if (!remote || !hasKeys(remote.patch)) return null;
    const sourceVersion = getMusicNoteDetailSourceVersion(source);
    const active: Record<string, string> = {};
    for (const [key, value] of Object.entries(remote.patch)) {
      const shown = asText(source[key]);
      const known = remote.accepted?.[key];
      // The canonical row is newer than the revision the sender edited from and already shows the preview value.
      if (remote.baseVersion > 0 && sourceVersion > remote.baseVersion && shown === value) {
        delete remote.patch[key];
        // The only proof an earlier local edit may be dropped: the other device's title is on the canonical row.
        const local = this.titleDrafts.get(sourceId);
        if (local?.supersededKeys?.includes(key)) local.settledKeys = [...new Set([...(local.settledKeys || []), key])];
        continue;
      }
      if (known) {
        if (shown !== value && !known.includes(shown)) continue;
      } else if (remote.baseVersion > 0 && sourceVersion > remote.baseVersion) {
        continue;
      }
      active[key] = value;
    }
    return hasKeys(active) ? active : null;
  }

  // The remote preview keys that are shown for this row: this device's own unsaved edit of the same key wins
  // unless the other device confirmed later.
  private shownRemoteTitlePatch(sourceId: string, source: any) {
    const active = this.activeRemoteTitlePatch(sourceId, source);
    if (!active) return null;
    const local = this.titleDrafts.get(sourceId);
    const remoteVersion = this.remoteTitlePreviews.get(sourceId)?.signalVersion || 0;
    const shown: Record<string, string> = {};
    for (const [key, value] of Object.entries(active)) {
      if (local && Object.hasOwn(local.patch, key) && !(local.signalVersion && remoteVersion > local.signalVersion)) continue;
      shown[key] = value;
    }
    return hasKeys(shown) ? shown : null;
  }

  // The detail view hydrates from the canonical source. While another device's preview is still unconfirmed it
  // must show the same title as the list.
  applyRemoteMusicNoteTitlePreview(song: any) {
    if (!song || !this.titleDraftUid || String(song.uid || song.ownerUid || '') !== this.titleDraftUid) return song;
    const shown = this.shownRemoteTitlePatch(String(song.firestoreId || song.id || '').trim(), song);
    return shown ? { ...song, ...shown } : song;
  }

  clearMusicNoteTitleDraft(uid: string, sourceId: string, version: number) {
    if (this.titleDraftUid !== uid || !this.titleDrafts.has(sourceId)) return;
    // Keep the version so an IndexedDB read that started before this reset
    // cannot restore the previous title.
    this.titleDrafts.set(sourceId, { version, patch: {} });
    this.setFavorites(this.favorites);
  }

  applyMusicNoteTitleDraft(song: any) {
    const source = this.getMusicNoteTitleSource(song);
    if (!source || !this.titleDraftUid || String(source.uid || source.ownerUid || '') !== this.titleDraftUid
      || source.sharedReadOnly || source.isSharedMusicNote || source.sourceType === 'shared_music_note') return source;
    const sourceId = String(source.firestoreId || source.id || '').trim();
    const draft = this.titleDrafts.get(sourceId);
    // An own draft ends as soon as a canonical row newer than it arrives (existing rule, unchanged).
    const localPatch: Record<string, string> = draft && getMusicNoteDetailSourceVersion(source) <= draft.version ? draft.patch : {};
    const base = this.applyConfirmedMusicNoteTitle(sourceId, source);
    const patch = { ...localPatch, ...(this.shownRemoteTitlePatch(sourceId, base) || {}) };
    if (base === source && Object.entries(patch).every(([field, value]) => source[field] === value)) return source;
    const visible = { ...base, ...patch };
    this.titleDraftSources.set(visible, source);
    return visible;
  }

  getFavorites() {
    return this.favorites;
  }

  getStatusMap() {
    return this.statusMap;
  }

  setFavorites(list: any[]) {
    if (this.titleDraftUid) list = list.map((song) => this.applyMusicNoteTitleDraft(song));
    this.favorites = list;
    
    // Build O(1) status map
    const map = new Map<string, any>();
    list.forEach((fav) => {
      if (!this.isFavoriteHidden(fav)) {
        if (fav.id) map.set(fav.id, fav);
        if (fav.firestoreId) map.set(String(fav.firestoreId), fav);
        if (fav.soridrawSongId) map.set(`soridraw:${String(fav.soridrawSongId)}`, fav);
        const generationKey = getRecentGenerationSyncKey(fav);
        if (generationKey) map.set(`recent:${generationKey}`, fav);
        if (fav.recentSongSyncKey) map.set(`recent:${String(fav.recentSongSyncKey)}`, fav);
        const key = fav.favoriteKey || this.buildFavoriteIdentityKey(fav);
        if (key) map.set(key, fav);
      }
    });
    this.statusMap = map;

    this.notify();
  }

  private isFavoriteHidden(favorite: any) {
    return isMusicNoteItemRemoved(favorite);
  }

  private buildFavoriteIdentityKey(song: any) {
    if (!song) return '';
    if (song.favoriteKey) return song.favoriteKey;
    
    const normalize = (val: any) => String(val || '').replace(/[\s\r\n\t_.,\-!?]+/g, '').toLowerCase();
    const titlePart = normalize([song.title, song.koreanTitle, song.englishTitle].filter(Boolean).join(' '));
    const promptPart = normalize(song.prompt);
    const lyricPart = normalize(`${song.lyrics?.korean || ''} ${song.lyrics?.english || ''}`);
    const sourceText = [promptPart, lyricPart, titlePart].filter(Boolean).join('|').slice(0, 6000);
    if (!sourceText) return '';

    let hash = 2166136261;
    for (let index = 0; index < sourceText.length; index += 1) {
      hash ^= sourceText.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return `song_${(hash >>> 0).toString(36)}`;
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((l) => l());
  }
}

export const favoritesStore = new FavoritesStore();

export function useFavorites() {
  const [favorites, setFavorites] = useState(() => favoritesStore.getFavorites());

  useEffect(() => {
    return favoritesStore.subscribe(() => {
      setFavorites(favoritesStore.getFavorites());
    });
  }, []);

  return favorites;
}

export function useIsSongFavorited(song: any) {
  const [isFavorited, setIsFavorited] = useState(() => {
    if (!song) return false;
    const statusMap = favoritesStore.getStatusMap();
    if (song.id && statusMap.has(song.id)) return true;
    if (song.soridrawSongId && statusMap.has(`soridraw:${String(song.soridrawSongId)}`)) return true;
    const generationKey = getRecentGenerationSyncKey(song);
    if (generationKey && statusMap.has(`recent:${generationKey}`)) return true;
    if (song.recentSongSyncKey && statusMap.has(`recent:${String(song.recentSongSyncKey)}`)) return true;
    const key = song.favoriteKey || (song.title ? `${song.title}_${song.createdAtMs || ''}` : null);
    if (key && statusMap.has(key)) return true;
    return false;
  });

  useEffect(() => {
    const checkFavorite = () => {
      if (!song) return false;
      const statusMap = favoritesStore.getStatusMap();
      if (song.id && statusMap.has(song.id)) return true;
      if (song.soridrawSongId && statusMap.has(`soridraw:${String(song.soridrawSongId)}`)) return true;
      const generationKey = getRecentGenerationSyncKey(song);
      if (generationKey && statusMap.has(`recent:${generationKey}`)) return true;
      if (song.recentSongSyncKey && statusMap.has(`recent:${String(song.recentSongSyncKey)}`)) return true;
      const key = song.favoriteKey || (song.title ? `${song.title}_${song.createdAtMs || ''}` : null);
      if (key && statusMap.has(key)) return true;
      return false;
    };

    setIsFavorited(checkFavorite());

    return favoritesStore.subscribe(() => {
      setIsFavorited(checkFavorite());
    });
  }, [song]);

  return isFavorited;
}
