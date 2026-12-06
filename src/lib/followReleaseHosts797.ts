// APP797 release hosts for the general (non-QA) follow listeners.
// Ported from PREVIEW without the APP634/575/608/658 QA canary opt-in paths:
// no URL opt-in, no fixed canary UID and no enrollment call. TEST and
// arbitrary hosts remain OFF before any Auth or RTDB operation.
const RELEASE_HOSTS_797=new Set(['soridraw.com','preview.soridraw.com']);
const UID_797=/^[A-Za-z0-9_-]{1,128}$/;

// Owner-private/public follower listener on the user's own profile.
export const mayListenToOwnerFollowHost797=(hostname:string,uid:string):boolean=>
 RELEASE_HOSTS_797.has(String(hostname||'').toLowerCase())&&UID_797.test(uid);

// Visitor public follow-count listener.
export const mayListenToPublicFollowHost797=(hostname:string):boolean=>
 RELEASE_HOSTS_797.has(String(hostname||'').toLowerCase());
