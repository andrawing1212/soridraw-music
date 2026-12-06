import type { PlaylistItem } from '../types';

export async function applyLibraryFolderMove(
  items: PlaylistItem[],
  sourceId: string,
  selectedFolderIds: string[],
  add: (folderId: string, data: Omit<PlaylistItem, 'id' | 'addedAt' | 'updatedAt'>) => Promise<unknown>,
  remove: (folderId: string, itemId: string) => Promise<unknown>,
) {
  const destinationIds = [...new Set(selectedFolderIds)].filter(id => id !== sourceId);
  const keepSource = selectedFolderIds.includes(sourceId);
  const failures = new Map<PlaylistItem, unknown>();
  let completed = 0;

  if (!destinationIds.length) return { completed, failures };

  for (const item of new Set(items)) {
    const { id, addedAt, updatedAt, ...data } = item;
    try {
      if (!id) throw new Error('MISSING_ITEM_ID');
      for (const folderId of destinationIds) {
        try {
          await add(folderId, data);
        } catch (error) {
          if (!(error instanceof Error) || error.message !== 'DUPLICATE') throw error;
        }
      }
      if (!keepSource) await remove(sourceId, id);
      completed += 1;
    } catch (error) {
      failures.set(item, error);
    }
  }

  return { completed, failures };
}
