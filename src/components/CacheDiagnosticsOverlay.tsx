import { lazy, Suspense, useEffect, useState } from 'react';
import { auth } from '../firebase';
import { hasAdminPermission } from '../constants/adminPermissions';
import { USER_PROFILE_CACHE_EVENT, readUserProfileCache } from '../lib/userProfileCache';

// Master diagnostics are not part of the ordinary listener/render path.
// Load the full diagnostic panel only for accounts that may use it: master
// admins, or accounts holding the 'appSettings' admin permission (same rule
// the panel itself applies). Regular users never download the panel.
const CacheDiagnosticsOverlayImpl = lazy(() => import('./CacheDiagnosticsOverlayImpl'));

const canUseCacheDiagnostics = (isAdmin: boolean): boolean =>
  isAdmin || hasAdminPermission(readUserProfileCache(String(auth.currentUser?.uid || '')), 'appSettings');

export default function CacheDiagnosticsOverlay({ isAdmin }: { isAdmin: boolean }) {
  const [, setAccessRevision] = useState(0);
  useEffect(() => {
    const onProfileCache = () => setAccessRevision((value) => value + 1);
    window.addEventListener(USER_PROFILE_CACHE_EVENT, onProfileCache as EventListener);
    return () => window.removeEventListener(USER_PROFILE_CACHE_EVENT, onProfileCache as EventListener);
  }, []);
  if (!canUseCacheDiagnostics(isAdmin)) return null;
  return <Suspense fallback={null}><CacheDiagnosticsOverlayImpl isAdmin={isAdmin} /></Suspense>;
}
