// #1604 — the live wiring of the list repair (server read, shared Catalog).
import { db } from '../firebase';
import { doc, getDocFromServer } from './firestoreMeasured';
import { createMusicNoteCatalogRepair } from './musicNoteCatalogRepair';
import { isMusicNoteCoverOnlyOnThisDevice, publishCanonicalMusicNoteCatalogRows, readCatalogSnapshotFromLocalCache } from './userDataEngine';

export const repairMusicNoteCatalogRows = createMusicNoteCatalogRepair({
  readCatalogRows: async (uid) => (await readCatalogSnapshotFromLocalCache('musicNote', uid))?.items ?? null,
  readCanonical: async (id) => {
    const snapshot = await getDocFromServer(doc(db, 'favorites', id));
    return snapshot.exists() ? snapshot.data() : null;
  },
  publish: publishCanonicalMusicNoteCatalogRows,
  isCoverUnpublished: isMusicNoteCoverOnlyOnThisDevice,
});
