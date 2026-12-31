// #1604 — a removal mark on this device is only released by a save signal it
// receives itself. A device that was closed misses it, then hides the re-saved
// song forever and deletes its row from the shared Catalog on the next publish.
// When the Catalog holds a row this device marked as removed, the exact canonical
// document decides. Read only: nothing is created, restored or overwritten.
import { isMusicNoteItemRemoved } from './musicNoteSavedState';

// One tab session. A healthy device has no contradiction and reads nothing.
const MAX_CANONICAL_READS = 20;

export const createMusicNoteRemovalRecheck = (deps: {
  readRemovedIds: (uid: string) => Set<string>;
  forgetRemovedIds: (uid: string, ids: string[]) => void;
  readCanonical: (id: string) => Promise<any | null>;
}) => {
  const checked = new Set<string>();
  const removalCounts = new Map<string, number>();
  let reads = 0;

  return {
    noteRemoved: (ids: string[]): void => {
      for (const id of ids) removalCounts.set(id, (removalCounts.get(id) || 0) + 1);
    },
    // Returns the ids whose removal mark was released.
    recheck: async (uid: string, catalogRows: any[]): Promise<string[]> => {
      const removed = deps.readRemovedIds(uid);
      if (removed.size === 0) return [];
      const targets: string[] = [];
      for (const row of catalogRows) {
        const id = String(row?.id || '');
        if (!removed.has(id) || isMusicNoteItemRemoved(row)) continue;
        const version = `${uid}:${id}:${Number(row.updatedAtMs || 0)}`;
        if (checked.has(version) || reads >= MAX_CANONICAL_READS) continue;
        checked.add(version);
        reads += 1;
        targets.push(id);
      }
      const revived = (await Promise.all(targets.map(async (id) => {
        const before = removalCounts.get(id);
        try {
          const canonical = await deps.readCanonical(id);
          if (!canonical || canonical.uid !== uid || isMusicNoteItemRemoved(canonical)) return '';
        } catch {
          return '';
        }
        return removalCounts.get(id) === before ? id : '';
      }))).filter(Boolean);
      if (revived.length) deps.forgetRemovedIds(uid, revived);
      return revived;
    },
  };
};
