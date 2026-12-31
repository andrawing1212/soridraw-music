// #1604 — lists that already diverged: the shared Catalog row is missing or
// shows an older title than the canonical document. Only a row this device can
// see disagreeing is checked, by one server read of that exact document, and
// only the mismatched item is published. Nothing is written to Firestore,
// removed, recreated or backfilled.
import { isMusicNoteItemRemoved } from './musicNoteSavedState';
import { MUSIC_NOTE_TITLE_REVISION_FIELD, MUSIC_NOTE_TITLE_REVISION_KEYS } from './musicNoteTitleRevision';

// One tab session; a list that agrees with the Catalog reads nothing.
const MAX_CANONICAL_READS = 20;
// displayGenre is not part of the Catalog summary, so it can never be compared.
const TITLE_KEYS = MUSIC_NOTE_TITLE_REVISION_KEYS.filter((key) => key !== 'displayGenre');

const rowId = (row: any): string => String(row?.firestoreId || row?.id || '').trim();
const sameTitles = (left: any, right: any): boolean => (
  TITLE_KEYS.every((key) => String(left?.[key] || '') === String(right?.[key] || ''))
);
const mediaVersion = (row: any): number => Math.max(Number(row?.sunoShareUrlUpdatedAt || 0), Number(row?.sunoCoverFetchedAt || 0));
// The Catalog row lacks a cover this song has. An absent field was never published; an explicit
// empty value is a removal unless the song's media is strictly newer.
const coverMissing = (listed: any, row: any): boolean => (
  Boolean(row?.sunoCoverUrl) && !listed.sunoCoverUrl
  && ('sunoCoverUrl' in listed ? mediaVersion(row) > mediaVersion(listed) : mediaVersion(row) >= mediaVersion(listed))
);

export const createMusicNoteCatalogRepair = (deps: {
  readCatalogRows: (uid: string) => Promise<any[] | null>;
  readCanonical: (id: string) => Promise<any | null>;
  // listedIds: rows the Catalog already had; only their title is being repaired.
  publish: (uid: string, rows: any[], listedIds: string[], mediaRows?: any[]) => void;
  // This device shows a cover from its own copy that the Catalog it read did not have.
  isCoverUnpublished?: (uid: string, id: string) => boolean;
}) => {
  const checked = new Set<string>();
  const removalCounts = new Map<string, number>();
  let reads = 0;

  // Returns the rows whose title was published so the caller can show them at once.
  const repair = async (uid: string, visibleRows: any[]): Promise<any[]> => {
    if (!uid || visibleRows.length === 0) return [];
    // A removal from here on outranks whatever is read below.
    const removalsBefore = new Map(removalCounts);
    const catalogRows = await deps.readCatalogRows(uid);
    if (!catalogRows) return [];
    const catalogById = new Map(catalogRows.map((row) => [rowId(row), row]));
    const targets: string[] = [];
    const lacksCover = (id: string, listed: any, row: any): boolean => (
      coverMissing(listed, row) || Boolean(row?.sunoCoverUrl && deps.isCoverUnpublished?.(uid, id))
    );
    const mediaRows: any[] = [];
    for (const row of visibleRows) {
      const id = rowId(row);
      const listed = catalogById.get(id);
      if (!id || (listed && sameTitles(listed, row) && !lacksCover(id, listed, row))) continue;
      const seen = `${uid}:${id}:${[...TITLE_KEYS, 'sunoCoverUrl'].map((key) => String(row?.[key] || '')).join('\u0000')}`;
      if (checked.has(seen) || reads >= MAX_CANONICAL_READS) continue;
      checked.add(seen);
      reads += 1;
      targets.push(id);
    }
    const repaired = (await Promise.all(targets.map(async (id) => {
      let canonical: any;
      try {
        canonical = await deps.readCanonical(id);
      } catch {
        return null;
      }
      if (!canonical || canonical.uid !== uid || isMusicNoteItemRemoved(canonical)) return null;
      const listed = catalogById.get(id);
      if (!listed) return { ...canonical, id, firestoreId: id };
      if (lacksCover(id, listed, canonical)) mediaRows.push({ ...canonical, id, firestoreId: id });
      if (sameTitles(listed, canonical)
        || Number(listed[MUSIC_NOTE_TITLE_REVISION_FIELD] || 0) > Number(canonical[MUSIC_NOTE_TITLE_REVISION_FIELD] || 0)) {
        return null;
      }
      const next = { ...listed };
      for (const key of [...TITLE_KEYS, MUSIC_NOTE_TITLE_REVISION_FIELD]) {
        if (key in canonical) next[key] = canonical[key];
        else delete next[key];
      }
      next.updatedAtMs = Math.max(Number(listed.updatedAtMs || 0), Number(canonical.updatedAtMs || 0));
      return next;
    }))).filter((row: any) => row && removalCounts.get(rowId(row)) === removalsBefore.get(rowId(row))) as any[];
    const media = mediaRows.filter((row) => removalCounts.get(rowId(row)) === removalsBefore.get(rowId(row)));
    if (repaired.length || media.length) {
      deps.publish(uid, repaired, repaired.map(rowId).filter((id) => catalogById.has(id)), media);
    }
    return repaired;
  };

  return Object.assign(repair, {
    noteRemoved: (ids: string[]): void => {
      for (const id of ids) removalCounts.set(id, (removalCounts.get(id) || 0) + 1);
    },
  });
};
