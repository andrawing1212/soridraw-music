// Read-only bridge from the notification panel to existing Explore caches.
// Explore modules are not changed here: the profile lookup reuses main's
// cache-only reader, and the PREVIEW feed-cache artwork helpers (which need
// Explore-private memory) fall back to the inbox payload / Music Note media.
// No network, storage writes or Firestore reads.
import { readCachedExplorePublicProfile } from '../exploreProfileFirstViewService';

type NotificationProfileView = {
  profile: NonNullable<ReturnType<typeof readCachedExplorePublicProfile>>;
  tracks: Array<Record<string, any>>;
};

export const readNotificationCachedProfile = (uid: string): NotificationProfileView | null => {
  const profile = uid ? readCachedExplorePublicProfile(uid) : null;
  return profile?.uid === uid ? { profile, tracks: [] } : null;
};

export const restoreNotificationFeedMetadata = (_apiBase: string): void => {};
export const readNotificationFeedImage = (_ownerUid: string, _trackId?: string): string => '';
export const readNotificationFeedTrack = (_ownerUid: string, _trackId: string): Record<string, any> | null => null;
