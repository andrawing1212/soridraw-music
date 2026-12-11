import { auth, db } from '../firebase';
import { collection, documentId as firestoreDocumentId, limit, query, where } from './firestoreMeasured';
import { getDocsFromServer } from 'firebase/firestore';
import { markFirestoreActualRead } from './cacheDiagnostics';
import { favoritesStore } from '../hooks/useFavoritesStore';
import { readStudioHeartPendingIntent } from './studioHeartBatch';
import { readCatalogSnapshotFromLocalCache } from './userDataEngine';
import { isMusicNoteItemRemoved } from './musicNoteSavedState';

// app502: one voluntarily invoked read-only, one-result EXACT-ID + UID query.
// No collection scan, mutations, cache invalidation, uploads, song-content logs,
// or page-entry IO. Supports missing records under existing owner-based Rules.
export type ExactFavoriteColorField = 'unavailable' | 'absent' | 'gray' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'invalid' | 'blocked';

const canonicalColors = new Set(['gray', 'red', 'orange', 'yellow', 'green', 'blue', 'purple']);
const classifyColorValue = (value: unknown): ExactFavoriteColorField => (
  value === null || value === undefined || value === 'gray' ? 'gray'
    : typeof value === 'string' && canonicalColors.has(value)
      ? value as ExactFavoriteColorField : 'invalid'
);
const fieldColor = (data: Record<string, unknown> | null, key: string): ExactFavoriteColorField => (
  !data ? 'unavailable'
    : Object.prototype.hasOwnProperty.call(data, key) ? classifyColorValue(data[key]) : 'absent'
);
const readExactDeviceColor = (uid: string, documentId: string): ExactFavoriteColorField => {
  try {
    const scoped = localStorage.getItem(`soridraw.favoriteColorTags.${uid}`);
    // The unscoped legacy map has no owner proof. Never expose another account's local color.
    const raw = scoped;
    if (!raw) return 'absent';
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 'invalid';
    const record = parsed as Record<string, unknown>;
    return Object.prototype.hasOwnProperty.call(record, documentId)
      ? classifyColorValue(record[documentId]) : 'absent';
  } catch {
    return 'blocked';
  }
};

export type StudioHeartExactReadReport = {
  documentPresent: boolean;
  ownerMatchesSignedInUser: boolean | null;
  serverActive: boolean | null;
  deviceMusicNoteRow: boolean;
  deviceRowIsOptimistic: boolean;
  devicePendingIntent: boolean;
  devicePendingDesiredSaved: boolean | null;
  deviceRecentHeartAuthority: boolean | null;
  deviceCatalogCached: boolean;
  deviceCatalogContainsDocument: boolean | null;
  /** Exact server fields: absent != explicit gray. No extra reads. */
  serverFavoriteColorTag: ExactFavoriteColorField;
  serverColorTag: ExactFavoriteColorField;
  serverLegacyFavoriteColor: ExactFavoriteColorField;
  serverLegacyNoteColor: ExactFavoriteColorField;
  serverLegacyColor: ExactFavoriteColorField;
  deviceColorMap: ExactFavoriteColorField;
  deviceSummaryFavoriteColorTag: ExactFavoriteColorField;
};

const validDocumentId = (value: string) => (
  Boolean(value && value.length <= 240 && value !== '.' && value !== '..' && !/[\\/]/.test(value))
);

const documentIdOf = (favorite: any) => String(favorite?.firestoreId || favorite?.id || '').trim();

export const findSingleLocalFavoriteDocumentId = (uid: string, exactTitle: string): string | null => {
  const title = String(exactTitle || '').normalize('NFC').trim();
  if (!uid || auth.currentUser?.uid !== uid || !title) return null;
  const candidates = new Set<string>();
  for (const item of favoritesStore.getFavorites()) {
    if (!item || String(item.uid || '') !== uid || isMusicNoteItemRemoved(item)) continue;
    const normalizedTitles = [item.title, item.koreanTitle, item.englishTitle]
      .map((value: any) => String(value || '').normalize('NFC').trim());
    if (!normalizedTitles.includes(title)) continue;
    const id = documentIdOf(item);
    if (validDocumentId(id)) candidates.add(id);
  }
  // A title may be duplicated: refuse ambiguity. This searches ONLY current
  // browser memory; it never uses title-only Firestore lookups.
  return candidates.size === 1 ? [...candidates][0] : null;
};

const readDeviceRecentHeartAuthority = (uid: string, documentId: string): boolean | null => {
  try {
    const raw = localStorage.getItem(`soridraw_recent_heart_authority_v1_${uid}`);
    const entries: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(entries)) return null;
    const matches = entries.filter((entry: any) =>
      String(entry?.favoriteId || '').trim() === documentId
      && typeof entry?.saved === 'boolean',
    );
    if (matches.length === 0) return null;
    matches.sort((a: any, b: any) => Number(b?.version || 0) - Number(a?.version || 0));
    return Boolean((matches[0] as any).saved);
  } catch { return null; }
};

// app516: server Catalog identity is item.id (Firestore document key).
// A legacy firestoreId alias can differ; it must not mask an exact ID match.
export const catalogContainsExactFavoriteDocument516 = (items: unknown, documentId: string): boolean => (
  Array.isArray(items) && items.some((item: any) => {
    if (!item || isMusicNoteItemRemoved(item)) return false;
    const canonicalId = String(item.id || '').trim();
    return canonicalId
      ? canonicalId === documentId
      : String(item.firestoreId || '').trim() === documentId;
  })
);

export const inspectExactStudioHeartDocument = async (
  expectedUid: string,
  rawDocumentId: string,
): Promise<StudioHeartExactReadReport> => {
  const uid = String(expectedUid || '').trim();
  const documentId = String(rawDocumentId || '').trim();
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) throw new Error('AUTH_CHANGED');
  if (!validDocumentId(documentId)) throw new Error('INVALID_EXACT_DOCUMENT_ID');

  const visible = favoritesStore.getFavorites().find((item: any) =>
    String(item?.uid || '') === uid && documentIdOf(item) === documentId,
  ) || null;
  const pending = readStudioHeartPendingIntent(uid, documentId);
  // Only local IndexedDB/memory catalog; never invoke cache-first remote API.
  const catalog = await readCatalogSnapshotFromLocalCache('musicNote', uid);
  if (auth.currentUser?.uid !== uid) throw new Error('AUTH_CHANGED');

  // Existing favorites rules check resource.data.uid; a direct get on a
  // NONEXISTENT document may be denied instead of returning exists=false.
  // A server-only exact-ID + exact-UID query keeps the same one-item bound and
  // proves absence of an active document owned by this account without relaxing
  // shared TEST/PRODUCTION security rules or scanning a full collection.
  const exactOwnerQuery = query(
    collection(db, 'favorites'),
    where(firestoreDocumentId(), '==', documentId),
    where('uid', '==', uid),
    limit(1),
  );
  const serverResult = await getDocsFromServer(exactOwnerQuery);
  // A no-match query still has a minimum one-read server billing unit.
  markFirestoreActualRead(Math.max(1, serverResult.size), 'favorites:manual-single-id-owner-diagnostic');
  if (auth.currentUser?.uid !== uid) throw new Error('AUTH_CHANGED');
  const ownerDocument = serverResult.docs[0] || null;
  const exists = Boolean(ownerDocument);
  const serverData = ownerDocument?.data() ?? null;
  const serverUid = serverData?.uid;
  if (exists && serverUid !== uid) throw new Error('OWNER_MISMATCH');
  return {
    documentPresent: exists,
    // A zero-result query means this user's exact ID has no matching row,
    // not that we have proven no foreign document can share this ID.
    ownerMatchesSignedInUser: !exists ? null : serverUid === uid,
    serverActive: exists ? !isMusicNoteItemRemoved(serverData) : null,
    deviceMusicNoteRow: Boolean(visible),
    deviceRowIsOptimistic: Boolean(visible?.__studioHeartPendingLocal || visible?.__studioHeartRemotePreviewLocal),
    devicePendingIntent: Boolean(pending),
    devicePendingDesiredSaved: pending ? pending.desiredSaved : null,
    deviceRecentHeartAuthority: readDeviceRecentHeartAuthority(uid, documentId),
    deviceCatalogCached: Boolean(catalog),
    deviceCatalogContainsDocument: catalog
      ? catalogContainsExactFavoriteDocument516(catalog.items, documentId)
      : null,
    serverFavoriteColorTag: fieldColor(serverData, 'favoriteColorTag'),
    serverColorTag: fieldColor(serverData, 'colorTag'),
    serverLegacyFavoriteColor: fieldColor(serverData, 'favoriteColor'),
    serverLegacyNoteColor: fieldColor(serverData, 'noteColor'),
    serverLegacyColor: fieldColor(serverData, 'color'),
    deviceColorMap: readExactDeviceColor(uid, documentId),
    deviceSummaryFavoriteColorTag: fieldColor(visible, 'favoriteColorTag'),
  };
};
