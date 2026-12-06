// APP542: one tiny, authenticated, owner-private RTDB subscription.
// No import from ExplorePage while the compile-time switch is OFF triggers a
// listener, canonical GET, Firestore read or server write.
import {getIdTokenResult} from 'firebase/auth';
import {onValue,ref as databaseRef,type Unsubscribe} from 'firebase/database';
import {auth,realtimeDb} from '../firebase';
import {subscribePublicProfileFollow668,type PublicProfileFollowSignal668} from './explorePublicFollowSync668';
import {mayListenToOwnerFollowHost797} from '../lib/followReleaseHosts797';

export const EXPLORE_OWNER_FOLLOW_REALTIME_542_ENABLED=true;
// General release-host owner listener (APP659/797). The PREVIEW-only QA
// canary paths (APP575 enrollment, APP608 fixed UID, APP634 URL opt-in,
// APP658) are intentionally not ported: no enrollment Function is called.
export const isOwnerFollowListenerHost797=(uid:string):boolean=>
 typeof window!=='undefined'&&mayListenToOwnerFollowHost797(window.location.hostname,uid);
const EPOCH=/^[0-9a-f]{32}$/;
const UID=/^[A-Za-z0-9_-]{1,128}$/;
// Match APP669's server-generated public account incarnation, not the
// private Auth epoch or a caller-supplied identity.
const publicGenerationForOwner=async(principal:NonNullable<typeof auth.currentUser>)=>{
 try{
  const birth=Date.parse(principal.metadata.creationTime||'');
  if(!UID.test(principal.uid)||!Number.isSafeInteger(birth)||birth<=0)return null;
  const input=JSON.stringify(['soridraw-public-follow-auth-669',principal.uid,birth]);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest).slice(0,16),v=>v.toString(16).padStart(2,'0')).join('');
 }catch{return null}
};
const prefix=(uid:string,epoch:string)=>
  'soridraw:explore:owner-follow-version:532:'+uid+':'+epoch;
export const readOwnerFollowerSeenVersion542=(uid:string,epoch:string):number=>{
 if(!UID.test(uid)||!EPOCH.test(epoch)||typeof localStorage==='undefined')return 0;
 try{
  const n=Number(localStorage.getItem(prefix(uid,epoch))||0);
  return Number.isSafeInteger(n)&&n>0?n:0;
 }catch{return 0}
};
export const rememberOwnerFollowerSeenVersion542=(uid:string,epoch:string,version:number)=>{
 if(!UID.test(uid)||!EPOCH.test(epoch)||!Number.isSafeInteger(version)||
    version<=0||typeof localStorage==='undefined')return;
 try{
  if(version>readOwnerFollowerSeenVersion542(uid,epoch))
   localStorage.setItem(prefix(uid,epoch),String(version));
 }catch{/* Storage quota must never block the onValue subscription. */}
};
export const subscribeExploreOwnerFollower542=async(
 uid:string,onSnapshot:(value:unknown,verifiedClaimEpoch:string)=>void,
 onPublicFallback?:(signal:PublicProfileFollowSignal668)=>void,
 onPublicObserved?:()=>void,
):Promise<Unsubscribe>=>{
 // Release hosts only; TEST and other hosts trigger zero Auth/RTDB reads.
 if(!EXPLORE_OWNER_FOLLOW_REALTIME_542_ENABLED||!UID.test(uid)||
    !isOwnerFollowListenerHost797(uid))return ()=>{};
 const principal=auth.currentUser;
 if(!principal||principal.uid!==uid)return ()=>{};
 // Cached ID token only (no forced refresh): an existing owner claim uses the
 // private stream; otherwise the public APP668 stream is the fallback.
 let token;
 try{token=await getIdTokenResult(principal);}catch{return ()=>{}}
 const epoch=token.claims.soridrawFollowEpoch532;
 if(auth.currentUser!==principal)return ()=>{};
 if(typeof epoch!=='string'||!EPOCH.test(epoch)){
  if(!onPublicFallback)return ()=>{};
  const generation=await publicGenerationForOwner(principal);
  if(!generation||auth.currentUser!==principal)return ()=>{};
  // Candidate only: existing APP680 public fallback. Private unenrolled
  // target delivery must be completed and verified before any release.
  return subscribePublicProfileFollow668(uid,signal=>{
   if(auth.currentUser===principal&&signal.generation===generation)
    onPublicFallback(signal);
  },()=>{if(auth.currentUser===principal)onPublicObserved?.();},generation);
 }
 // Rule is owner-only, bound to the exact claimed Auth generation. No client
 // writes, no 15s polling and no profile-wide listeners.
 return onValue(databaseRef(realtimeDb,'ownerFollowerSync532/'+uid),
   snapshot=>{
     if(auth.currentUser===principal)onSnapshot(snapshot.val(),epoch);
   },
   ()=>{/* Existing APP528 explicit cached-list fallback remains intact. */});
};
