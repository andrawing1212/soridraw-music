// APP542: one tiny, authenticated, owner-private RTDB subscription.
// No import from ExplorePage while the compile-time switch is OFF triggers a
// listener, canonical GET, Firestore read or server write.
import {getIdTokenResult} from 'firebase/auth';
import {getApp} from 'firebase/app';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {onValue,ref as databaseRef,type Unsubscribe} from 'firebase/database';
import {auth,realtimeDb} from '../firebase';
import {subscribePublicProfileFollow668,type PublicProfileFollowSignal668} from './explorePublicFollowSync668';
import { hasOwnerFollowCanaryOptIn634, mayListenToApprovedOwnerOnPreview658,
 mayListenToPreviewOwnerGeneral659,mayListenToProductionOwner797 } from '../lib/ownerFollowCanaryTab634';

export const EXPLORE_OWNER_FOLLOW_REALTIME_542_ENABLED=true;
export const APP608_APPROVED_CANARY_UID='rcZ2GZrBndOZzT8C635eiNBjYIJ2';
// APP660: release Hosting only after the coordinated PREVIEW server rollout.
// Other hosts remain blocked before any Auth, enrollment or RTDB operation.
export const APP659_GENERAL_PREVIEW_OWNERS_ENABLED=true;
const isGeneralPreviewOwner659=(uid:string):boolean=>
 typeof window!=='undefined'&&mayListenToPreviewOwnerGeneral659(
  window.location.hostname,uid,APP659_GENERAL_PREVIEW_OWNERS_ENABLED,
 );
const isGeneralReleaseOwner797=(uid:string):boolean=>isGeneralPreviewOwner659(uid)||
 (typeof window!=='undefined'&&mayListenToProductionOwner797(window.location.hostname,uid));
// APP575: PREVIEW explicit QA URL only, never a general login/page-entry
// registration, scan, poll or Firestore mutation. Kept OFF until server
// canary UID, Rules, Functions and DO are safely installed and checked.
export const APP575_OWNER_CANARY_BOOTSTRAP_ENABLED=true;
export const shouldAttemptOwnerFollowCanary575=(
 hostname:string,search:string,enabled=APP575_OWNER_CANARY_BOOTSTRAP_ENABLED,
)=>enabled&&hostname==='preview.soridraw.com'&&
 new URLSearchParams(search).get('ownerFollowCanary')==='1';
// The explicit root URL may navigate / -> /explore -> ?profile=uid, which
// erases ownerFollowCanary from location.search. APP634 restores ONLY the
// same-tab opt-in originally captured on preview.soridraw.com.
const hasExplicitOwnerFollowTabOptIn634=():boolean=>{
 if(typeof window==='undefined')return false;
 try{return hasOwnerFollowCanaryOptIn634(
  window.location.hostname.toLowerCase(),window.location.search,window.sessionStorage,
 )}catch{return false}
};
// APP658: already-enrolled exact owner listens on PREVIEW even after PWA
// relaunch loses ?ownerFollowCanary=1. Other users/hosts remain entirely OFF.
export const isApp608OwnerCanaryVisible=(uid:string):boolean=>
 (uid===APP608_APPROVED_CANARY_UID&&typeof window!=='undefined'&&
  mayListenToApprovedOwnerOnPreview658(
   window.location.hostname,uid,APP608_APPROVED_CANARY_UID,
  ))||isGeneralReleaseOwner797(uid);
const enrollmentAttempts575=new WeakMap<object,Promise<boolean>>();
const tryOwnerFollowCanaryEnrollment575=(
 uid:string,principal:NonNullable<typeof auth.currentUser>,
):Promise<boolean>=>{
 // Only the already-approved explicit PREVIEW QA canary can enroll here.
 // General profile entry must never call a lifecycle mutation.
 if(!isApp608OwnerCanaryVisible(uid)||uid!==APP608_APPROVED_CANARY_UID||
    !hasExplicitOwnerFollowTabOptIn634()||
    auth.currentUser!==principal)return Promise.resolve(false);
 // Initial lifecycle enrollment at most once per authenticated principal;
 // no repeated profile-entry D1/RTDB list query or focus poll.
 const prior=enrollmentAttempts575.get(principal);
 if(prior)return prior;
 // One explicit attempt per account per SPA lifetime. Failed enrollment is
 // not retried on focus/profile navigation; QA must explicitly reload.
 const task=(async()=>{
  try{
   // Created only for a PREVIEW principal with no existing owner epoch.
   const callable=httpsCallable(getFunctions(getApp(),'asia-northeast3'),
     'enrollOwnerFollow544Candidate');
   await callable({});
   if(auth.currentUser!==principal)return false;
   const refreshed=await getIdTokenResult(principal,true);
   return auth.currentUser===principal&&
    typeof refreshed.claims.soridrawFollowEpoch532==='string'&&
    /^[0-9a-f]{32}$/.test(refreshed.claims.soridrawFollowEpoch532);
  }catch{return false}
 })();
 enrollmentAttempts575.set(principal,task);
 return task;
};
const EPOCH=/^[0-9a-f]{32}$/;
const UID=/^[A-Za-z0-9_-]{1,128}$/;
// APP658: a second device may hold a cached pre-enrollment ID token. Probe
// the fresh claim once per Auth principal, with no database write or polling.
const ownerEpochProbe658=new WeakMap<object,Promise<string|null>>();
const probeOwnerEpoch658=(principal:NonNullable<typeof auth.currentUser>):Promise<string|null>=>{
 const prior=ownerEpochProbe658.get(principal);
 if(prior)return prior;
 const task=getIdTokenResult(principal,true).then(token=>{
   const e=token.claims.soridrawFollowEpoch532;
   return typeof e==='string'&&EPOCH.test(e)?e:null;
 }).catch(()=>null);
 ownerEpochProbe658.set(principal,task);
 return task;
};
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
 // APP658: only the approved PREVIEW owner can inspect Auth on its own profile.
 // Other owners, TEST and PRODUCTION trigger zero Auth/RTDB reads.
 if(!EXPLORE_OWNER_FOLLOW_REALTIME_542_ENABLED||!UID.test(uid)||
    !isApp608OwnerCanaryVisible(uid))return ()=>{};
 const principal=auth.currentUser;
 if(!principal||principal.uid!==uid)return ()=>{};
 let token;
 try{token=await getIdTokenResult(principal);}catch{return ()=>{}}
 let epoch=token.claims.soridrawFollowEpoch532;
 if(typeof epoch!=='string'||!EPOCH.test(epoch)){
   epoch=await probeOwnerEpoch658(principal)??undefined;
 }
 // Only explicit PREVIEW canary QA may bootstrap. Ordinary owners with
 // no claim use a read-only public stream; no implicit enrollment.
 if((typeof epoch!=='string'||!EPOCH.test(epoch))&&
    await tryOwnerFollowCanaryEnrollment575(uid,principal)){
  try{token=await getIdTokenResult(principal);}catch{return ()=>{}}
  epoch=token.claims.soridrawFollowEpoch532;
 }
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
