// APP668: public follow-counter notification transport, dormant until the
// canonical issuer, shared Rules and account-deletion revocation are VERIFIED.
// Do not use the owner's private ownerFollowerSync532 signal for visitors.
import {onValue,ref as databaseRef,type Unsubscribe} from 'firebase/database';
import {auth,realtimeDb} from '../firebase';
import {mayListenToPublicFollowHost797} from '../lib/ownerFollowCanaryTab634';
import {normalizePublicProfileFollow668,acceptPublicProfileFollow668,
 type PublicProfileFollowSignal668} from './explorePublicFollowCore668';

export const PUBLIC_FOLLOW_VISITOR_668_ENABLED=true;
export const PUBLIC_FOLLOW_PROFILE_ROOT_668='publicSync/exploreFollowProfiles667';
export type {PublicProfileFollowSignal668} from './explorePublicFollowCore668';
const UID=/^[A-Za-z0-9_-]{1,128}$/;
export const subscribePublicProfileFollow668=(
 profileUid:string,
 onConfirmed:(signal:PublicProfileFollowSignal668,liveChange:boolean)=>void,
):Unsubscribe=>{
 // Release hosts only. TEST and other hosts remain OFF. The production
 // candidate must not be deployed before separately verified backend parity.
 if(!PUBLIC_FOLLOW_VISITOR_668_ENABLED||
    typeof window==='undefined'||!mayListenToPublicFollowHost797(window.location.hostname)||
    !UID.test(profileUid)||auth.currentUser===null)return ()=>{};
 const principal=auth.currentUser;
 let seen:PublicProfileFollowSignal668|null=null;
 let observedSnapshot=false;
 return onValue(databaseRef(realtimeDb,
  PUBLIC_FOLLOW_PROFILE_ROOT_668+'/'+profileUid),snapshot=>{
   if(auth.currentUser!==principal)return;
   const liveChange=observedSnapshot;
   observedSnapshot=true;
   const next=normalizePublicProfileFollow668(snapshot.val(),profileUid);
   if(!next||!acceptPublicProfileFollow668(seen,next))return;
   seen=next;
   onConfirmed(next,liveChange);
 },()=>{/* Owner-private path and explicit per-profile fallback are intact. */});
};
