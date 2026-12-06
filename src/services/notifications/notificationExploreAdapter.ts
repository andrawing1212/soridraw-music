// Read-only bridge from the notification panel to existing Explore caches.
// No Explore module is changed and no cache schema constant is copied here:
// every read goes through Explore's own public cache readers, so a schema
// change can only make these lookups return nothing (never evict a cache).
// No network, no storage writes, no Firestore reads.
import { readCachedExplorePublicProfile } from '../exploreProfileFirstViewService';
import { readExploreFeedSessionCache } from '../exploreSessionCache';

type NotificationProfileView = {
  profile: NonNullable<ReturnType<typeof readCachedExplorePublicProfile>>;
  tracks: Array<Record<string, any>>;
};

// Profile avatar from the validated first-view cache. Track rows of that
// cache are private to Explore; covers come from the feed cache below.
export const readNotificationCachedProfile = (uid: string): NotificationProfileView | null => {
  const profile = uid ? readCachedExplorePublicProfile(uid) : null;
  return profile?.uid === uid ? { profile, tracks: [] } : null;
};

const FEED_SORTS = ['popular', 'latest'] as const;
const MAX_INSPECTED_ROWS = 1200;
let feedRows: Array<Record<string, any>> = [];

// Same exact home-feed snapshots PREVIEW restored (`/v1/feed?sort=…&limit=40`).
// Explore's reader returns its in-memory rows or the existing local snapshot.
export const restoreNotificationFeedMetadata = (apiBase: string): void => {
  const rows: Array<Record<string, any>> = [];
  for (const sort of FEED_SORTS) {
    const cached = readExploreFeedSessionCache(`${apiBase}/v1/feed?sort=${sort}&limit=40`);
    if (Array.isArray(cached)) rows.push(...cached);
  }
  feedRows = rows.slice(0, MAX_INSPECTED_ROWS);
};

export const readNotificationFeedImage = (ownerUid: string, trackId?: string): string => {
  if (!ownerUid) return '';
  for (const row of feedRows) {
    if (row.ownerUid !== ownerUid) continue;
    if (trackId && String(row.id || row.trackId || '') !== trackId) continue;
    const value = trackId ? row.coverUrl : (row.ownerAvatarUrl || row.avatarUrl);
    if (typeof value === 'string' && value) return value;
  }
  return '';
};

export const readNotificationFeedTrack = (ownerUid: string, trackId: string): Record<string, any> | null => {
  if (!ownerUid || !trackId) return null;
  return feedRows.find((row) =>
    row.ownerUid === ownerUid && String(row.id || row.trackId || '') === trackId) || null;
};
