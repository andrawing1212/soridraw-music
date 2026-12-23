import { useState, useEffect } from 'react';
import { isMusicNoteItemRemoved } from '../lib/musicNoteSavedState';
import { getMusicNoteDetailSourceVersion } from '../lib/musicNoteDetailCache';

const musicNoteTitleFields = ['title', 'koreanTitle', 'englishTitle', 'displayGenre'] as const;

export const hasMusicNoteTitlePatch = (updates: Record<string, unknown>) =>
  musicNoteTitleFields.some(key => Object.hasOwn(updates, key));

const getRecentGenerationSyncKey = (song: any): string => {
  if (!song || typeof song !== 'object') return '';
  const generationBatchId = String(song?.appliedKeywords?.generationBatchId || '').trim();
  const generationIndex = Math.floor(Number(song?.appliedKeywords?.generationIndex || 0));
  if (!generationBatchId || !Number.isFinite(generationIndex) || generationIndex <= 0) return '';
  return `generation:${generationBatchId}:${generationIndex}`;
};

// A title preview that another device published before its canonical write. It is ordered by the document's own
// revision lineage (the version the sender edited from), never by comparing two devices' clocks.
type RemoteTitlePreview = {
  baseVersion: number;
  // Per previewed key, every value that still counts as "not changed by someone else": the starting value and
  // the values of earlier previews of the same unsaved edit (they are merged into this device's rows too).
  accepted?: Record<string, string[]>;
  receivedAt: number;
};
// Backstop only: a preview whose sender never wrote (crash, offline, closed) must not outlive the session
// forever. Measured on this device's monotonic clock and evaluated lazily when rows are applied.
export const REMOTE_TITLE_PREVIEW_MAX_AGE_MS = 5 * 60_000;
const monotonicNow = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

// Pub/Sub store to keep the 400+ favorites out of App's main state
class FavoritesStore {
  private favorites: any[] = [];
  private statusMap = new Map<string, any>();
  private listeners = new Set<() => void>();
  private titleDraftUid = '';
  // `remote` marks a title preview received from another device whose Firestore write has not landed yet.
  private titleDrafts = new Map<string, { version: number; patch: Record<string, string>; remote?: RemoteTitlePreview }>();
  private titleDraftSources = new WeakMap<object, any>();

  // The existing IndexedDB draft owns durability. Keep the list presentation
  // separate from the source row used for detail hydration and draft pruning.
  getMusicNoteTitleSource(song: any) {
    return song && (this.titleDraftSources.get(song) || song);
  }

  rememberMusicNoteTitleDraft(uid: string, sourceId: string, version: number, updates: Record<string, unknown>) {
    if (!uid || !sourceId) return;
    const patch: Record<string, string> = {};
    for (const key of musicNoteTitleFields) {
      if (typeof updates[key] === 'string') patch[key] = updates[key];
    }
    if (!Object.keys(patch).length) return;
    if (this.titleDraftUid !== uid) {
      this.titleDraftUid = uid;
      this.titleDrafts.clear();
    }
    const previous = this.titleDrafts.get(sourceId);
    if (previous && previous.version >= version) return;
    this.titleDrafts.set(sourceId, { version, patch });
    this.setFavorites(this.favorites);
  }

  // Another device's unconfirmed title edit. Only the keys it really changed are shown. The preview yields as
  // soon as the canonical row has moved on from the version the sender edited (whoever wrote it) or a previewed
  // key shows a value that is neither the starting value nor the preview.
  rememberRemoteMusicNoteTitlePreview(uid: string, sourceId: string, signalVersion: number, patch: Record<string, unknown>, baseVersion: number, baseValues?: Record<string, string>) {
    if (!uid || !sourceId) return;
    const clean: Record<string, string> = {};
    for (const key of musicNoteTitleFields) {
      if (typeof patch[key] === 'string') clean[key] = patch[key] as string;
    }
    if (!Object.keys(clean).length) return;
    if (this.titleDraftUid !== uid) {
      this.titleDraftUid = uid;
      this.titleDrafts.clear();
    }
    const previous = this.titleDrafts.get(sourceId);
    if (previous && previous.version >= signalVersion) return;
    // A newer preview of the same unsaved edit continues the earlier one: earlier previewed keys stay previewed
    // and earlier preview values stay acceptable starting values (they were merged into this device's rows).
    const carried = previous?.remote;
    const patchAll: Record<string, string> = { ...(carried ? previous!.patch : {}), ...clean };
    let accepted: Record<string, string[]> | undefined;
    for (const key of Object.keys(patchAll)) {
      const values = new Set<string>([
        ...(carried?.accepted?.[key] ?? []),
        ...(carried && typeof previous!.patch[key] === 'string' ? [previous!.patch[key]] : []),
        ...(baseValues && typeof baseValues[key] === 'string' ? [baseValues[key]] : []),
      ]);
      if (values.size) (accepted ||= {})[key] = [...values];
    }
    this.titleDrafts.set(sourceId, {
      version: signalVersion,
      patch: patchAll,
      remote: { baseVersion: carried ? carried.baseVersion : Math.max(0, Number(baseVersion) || 0), ...(accepted ? { accepted } : {}), receivedAt: monotonicNow() },
    });
    this.setFavorites(this.favorites);
  }

  private remotePreviewYields(source: any, draft: { patch: Record<string, string>; remote: RemoteTitlePreview }) {
    const remote = draft.remote;
    if (monotonicNow() - remote.receivedAt > REMOTE_TITLE_PREVIEW_MAX_AGE_MS) return true;
    // The canonical row is newer than the revision the sender edited from: it already contains (or replaced) it.
    if (remote.baseVersion > 0 && getMusicNoteDetailSourceVersion(source) > remote.baseVersion) return true;
    // A previewed key that now shows something else than the starting value or the preview was changed by a third writer.
    if (remote.accepted) {
      for (const [field, value] of Object.entries(draft.patch)) {
        const known = remote.accepted[field];
        if (!known) continue;
        const shown = typeof source[field] === 'string' ? source[field] : '';
        if (shown !== value && !known.includes(shown)) return true;
      }
    }
    return false;
  }

  // The detail view hydrates from the canonical source. While another device's preview is still unconfirmed it
  // must show the same title as the list (this device owns no draft for it, so nothing else would add it).
  applyRemoteMusicNoteTitlePreview(song: any) {
    if (!song || !this.titleDraftUid || String(song.uid || song.ownerUid || '') !== this.titleDraftUid) return song;
    const draft = this.titleDrafts.get(String(song.firestoreId || song.id || '').trim());
    if (!draft?.remote || this.remotePreviewYields(song, draft as any)) return song;
    return { ...song, ...draft.patch };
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
    const draft = this.titleDrafts.get(String(source.firestoreId || source.id || '').trim());
    if (!draft) return source;
    if (draft.remote ? this.remotePreviewYields(source, draft as any) : getMusicNoteDetailSourceVersion(source) > draft.version) return source;
    if (Object.entries(draft.patch).every(([field, value]) => source[field] === value)) return source;
    const visible = { ...source, ...draft.patch };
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
