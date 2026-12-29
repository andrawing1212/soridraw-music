import { FEATURE_DEFINITIONS } from '../../constants/featureRegistry';
import type { FeatureAccessResult, FeatureUserContext } from '../../lib/featureAccess';
import { useFeatureAccess, useFeatureIdentity } from '../../hooks/useFeatureAccess';

export const LEGACY_EMBED = 'explore.sunoEmbedPlayback';
export const NOTE_EMBED = 'musicNote.sunoEmbedPlayback';
export const RESPONSIVE_EMBED = 'explore.sunoResponsivePlayer';
export const HIDDEN_EMBED = 'explore.sunoHiddenPlayback';

// The global player belongs to the originating page, even after navigation.
export const NOTE_PLAYER_REGISTRY = FEATURE_DEFINITIONS.map(entry =>
  [LEGACY_EMBED, RESPONSIVE_EMBED].includes(entry.key) ? { ...entry, parent: 'page.musicNote' } : entry
);
const blocked: FeatureAccessResult = { allowed: false, loading: false, reason:'flag-off', usesNewVersion:false };
export function resolveNoteAccess(legacy: FeatureAccessResult, next: FeatureAccessResult, user: FeatureUserContext) {
  if (!user.authReady || !user.signedIn || !user.uid) return blocked;
  if (next.allowed && !next.loading) return next;
  // Missing/OFF new key keeps exactly the existing verified-admin path.
  return user.isAdminVerified && legacy.allowed && !legacy.loading ? legacy : blocked;
}
export function useNotePlaybackAccess(parentAllowed: boolean) {
  const user = useFeatureIdentity();
  const legacy = useFeatureAccess(LEGACY_EMBED, {parentAllowed, registry:NOTE_PLAYER_REGISTRY});
  const next = useFeatureAccess(NOTE_EMBED, {parentAllowed});
  return resolveNoteAccess(legacy,next,user);
}
export function useResponsivePlayback(note:boolean, parentAllowed:boolean) {
  return useFeatureAccess(RESPONSIVE_EMBED, {parentAllowed,
    registry:note ? NOTE_PLAYER_REGISTRY : FEATURE_DEFINITIONS});
}
// A published flag alone cannot authorize unsupported background playback.
// No hidden iframe is mounted, even if a cached/remote value is public.
export function mayRetainHiddenPlayback(_requested: boolean): boolean { return false; }

// Pin a started session to its original layout while verification completes. Revocation
// always falls back immediately; a new request can select the verified responsive layout.
export function resolveResponsiveSession<T>(pin: { session:T; responsive:boolean } | null, session:T, allowed:boolean) {
  return { session, responsive: pin?.session === session ? pin.responsive && allowed : allowed };
}
