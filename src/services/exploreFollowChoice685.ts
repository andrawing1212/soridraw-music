// APP685: bounded local choice fence for same-account follow UI.
// A user's explicit latest choice is not a canonical server ACK. This local
// receipt only protects the visible button against an older GET/retained RTDB
// snapshot after navigation or reload. No network I/O or background polling.
const PREFIX685='soridraw_follow_choice_685:';
const RETAIN_MS685=10*60_000;
type LocalChoice685={targetUid:string;following:boolean;at:number;settled:boolean;targetFollowerCount?:number;remoteSignalVersion377?:number};
type RemoteFollowReceipt377={at:number;version:number};
const safeUid685=(value:string)=>String(value||'').trim();
const storage685=(viewerUid:string)=>PREFIX685+viewerUid;

export const readExploreFollowLocalChoice685=(
  viewerUid:string,targetUid:string,now=Date.now(),
):LocalChoice685|null=>{
  const viewer=safeUid685(viewerUid),target=safeUid685(targetUid);
  if(!viewer||!target||typeof localStorage==='undefined')return null;
  try{
    const rows=JSON.parse(localStorage.getItem(storage685(viewer))||'{}') as
      Record<string,LocalChoice685>;
    const row=rows?.[target];
    if(!row||row.targetUid!==target||typeof row.following!=='boolean'||
      !Number.isSafeInteger(row.at)||row.at<=0||row.at>now+60_000||
      now-row.at>RETAIN_MS685)return null;
    return row;
  }catch{return null;}
};

export const rememberExploreFollowLocalChoice685=(
  viewerUid:string,targetUid:string,following:boolean,settled=false,
  now=Date.now(),targetFollowerCount?:number|null,
  remoteReceipt377?:RemoteFollowReceipt377,
):void=>{
  const viewer=safeUid685(viewerUid),target=safeUid685(targetUid);
  if(!viewer||!target||viewer===target||typeof localStorage==='undefined')return;
  try{
    const stored=JSON.parse(localStorage.getItem(storage685(viewer))||'{}') as
      Record<string,LocalChoice685>;
    const rows:Record<string,LocalChoice685>={};
    if(stored&&typeof stored==='object'&&!Array.isArray(stored)){
      for(const [uid,row] of Object.entries(stored)){
        if(uid&&row?.targetUid===uid&&Number.isSafeInteger(row.at)&&
          now-row.at<=RETAIN_MS685&&row.at<=now+60_000)
          rows[uid]=row;
      }
    }
    // A received RTDB receipt is shared by same-origin tabs, but its
    // ordering is the original event clock/version, not this tab's receive time.
    if(remoteReceipt377&&(!settled||!Number.isSafeInteger(remoteReceipt377.version)||
      remoteReceipt377.version<=0||!Number.isSafeInteger(remoteReceipt377.at)||
      remoteReceipt377.at<=0||remoteReceipt377.at>now+60_000||
      now-remoteReceipt377.at>RETAIN_MS685))return;
    // A short-lived VERIFIED target count accompanies a settled membership.
    // Unconfirmed clicks never gain a public count receipt. Later same-value
    // announcement helpers may retain the earlier exact count locally.
    const count=typeof targetFollowerCount==='number'&&
      Number.isSafeInteger(targetFollowerCount)&&targetFollowerCount>=0&&
      targetFollowerCount<=1_000_000_000?targetFollowerCount:
      settled&&stored?.[target]?.settled===true&&
      stored[target].following===following&&
      now-stored[target].at<=30_000&&
      Number.isSafeInteger(stored[target].targetFollowerCount)
        ?stored[target].targetFollowerCount:undefined;
    rows[target]={targetUid:target,following:following===true,
      at:remoteReceipt377?.at??now,settled,
      ...(remoteReceipt377?{remoteSignalVersion377:remoteReceipt377.version}:{}),
      ...(settled&&count!==undefined?{targetFollowerCount:count}:{})};
    // Bounded local-only retention; never touch the user’s other caches.
    const recent=Object.entries(rows).sort((a,b)=>b[1].at-a[1].at).slice(0,48);
    localStorage.setItem(storage685(viewer),JSON.stringify(Object.fromEntries(recent)));
  }catch{}
};

export const shouldKeepExploreFollowChoice685=(
 viewerUid:string,targetUid:string,
 staleFollowing:boolean,
 serverStartedAt:number,
 now=Date.now(),
):boolean=>{
 const choice=readExploreFollowLocalChoice685(viewerUid,targetUid,now);
 // Only hold a post-click local decision against a request started before
 // that decision. A new canonical request started after it may verify anew.
 return Boolean(choice&&choice.following!==staleFollowing&&
   (choice.at>=serverStartedAt||
    // An immediately revisited profile may receive a materialized GET that
    // still predates the last canonical ACK. Bound that display protection.
    (choice.settled&&now-choice.at<=30_000)||
    !choice.settled));
};
export const shouldIgnoreExploreFollowSignal685=(
 viewerUid:string,targetUid:string,signalAt:number,now=Date.now(),
 signal377?:{version:number;following:boolean},
):boolean=>{
 const choice=readExploreFollowLocalChoice685(viewerUid,targetUid,now);
 // Another tab applying this exact receipt must not consume it for this tab.
 // Only confirmed remote receipts use the ordered RTDB version. A real local
 // click/ACK (including older cache schema) keeps the original clock fence.
 if(choice?.settled===true&&Number.isSafeInteger(choice.remoteSignalVersion377)&&
    choice.remoteSignalVersion377!>0&&signal377&&
    Number.isSafeInteger(signal377.version)&&signal377.version>0){
  if(signal377.version===choice.remoteSignalVersion377)
   return signalAt!==choice.at||signal377.following!==choice.following;
  return signal377.version<choice.remoteSignalVersion377!;
 }
 return Boolean(choice&&signalAt<=choice.at);
};
// APP695: dedicated single-target invalid-choice cleanup, preserved when the
// APP693 PREVIEW restoration removes APP694's earlier helper on merge.
export const clearExploreFollowLocalChoice695=(viewerUid:string,targetUid:string):void=>{
 const viewer=safeUid685(viewerUid),target=safeUid685(targetUid);
 if(!viewer||!target||typeof localStorage==='undefined')return;
 try{
  const stored=JSON.parse(localStorage.getItem(storage685(viewer))||'{}') as
   Record<string,LocalChoice685>;
  if(!stored||typeof stored!=='object'||Array.isArray(stored)||
     !Object.prototype.hasOwnProperty.call(stored,target))return;
  delete stored[target];
  if(Object.keys(stored).length)
   localStorage.setItem(storage685(viewer),JSON.stringify(stored));
  else localStorage.removeItem(storage685(viewer));
 }catch{}
};
