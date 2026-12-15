// APP685: bounded local choice fence for same-account follow UI.
// A user's explicit latest choice is not a canonical server ACK. This local
// receipt only protects the visible button against an older GET/retained RTDB
// snapshot after navigation or reload. No network I/O or background polling.
const PREFIX685='soridraw_follow_choice_685:';
const RETAIN_MS685=10*60_000;
type LocalChoice685={targetUid:string;following:boolean;at:number;settled:boolean;targetFollowerCount?:number;remoteSignalVersion377?:number;remoteSignalAt377?:number};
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

// Reuse the existing bounded, UID-scoped receipt storage; never refresh its age.
export const readExploreFollowLocalChoices685=(viewerUid:string):LocalChoice685[]|null=>{
  const viewer=safeUid685(viewerUid);
  if(!viewer||typeof localStorage==='undefined')return null;
  try{
    const rows=JSON.parse(localStorage.getItem(storage685(viewer))||'{}');
    if(!rows||typeof rows!=='object'||Array.isArray(rows))return null;
    const now=Date.now();
    const result:LocalChoice685[]=[];
    for(const [target,value] of Object.entries(rows)){
      const row=value as LocalChoice685;
      if(!row||row.targetUid!==target||typeof row.following!=='boolean'||
        !Number.isSafeInteger(row.at)||row.at<=0||row.at>now+60_000||
        typeof row.settled!=='boolean')return null;
      if(row.settled&&now-row.at<=RETAIN_MS685)result.push(row);
    }
    return result;
  }catch{return null;}
};

// Only unresolved missed-interval debt keeps these bounded membership proofs.
export type FollowRepairProof466 = Pick<LocalChoice685,'targetUid'|'following'|'at'>;
export const mergeFollowRepairProofs466 = (left: unknown, right: unknown): FollowRepairProof466[] | null => {
  if (!Array.isArray(left) || !Array.isArray(right)) return null;
  const rows = new Map<string, FollowRepairProof466>();
  for (const row of [...left, ...right]) {
    if (!row || typeof row.targetUid !== 'string' || !row.targetUid.trim() ||
        typeof row.following !== 'boolean' || !Number.isSafeInteger(row.at) || row.at <= 0) return null;
    const previous = rows.get(row.targetUid);
    if (previous && previous.at === row.at && previous.following !== row.following) return null;
    if (!previous || row.at > previous.at) rows.set(row.targetUid, {
      targetUid: row.targetUid, following: row.following, at: row.at,
    });
    if (rows.size > 96) return null; // fail closed; never evict unresolved proof
  }
  return [...rows.values()];
};
// A failed local debt write must not certify recovery in this runtime.
const failedRepairProofWrites466 = new Set<string>();
const followRepairDebtKey466 = (viewerUid: string) => 'soridraw:explore:follow-signal-seen:377:' + viewerUid + ':deferred';
const retainSettledRepairProof466 = (viewerUid: string, choice: LocalChoice685): void => {
  let debt: any;
  try {
    const key = followRepairDebtKey466(viewerUid);
    const raw = localStorage.getItem(key);
    if (raw === null) return; // ordinary receipts do not create debt
    debt = JSON.parse(raw);
    if (!Number.isSafeInteger(debt?.version) || debt.version <= 0) throw Error('invalid repair debt');
    if (debt.proofOverflow === true) return;
    const proofs = mergeFollowRepairProofs466(debt.proofs ?? [], [choice]);
    const next = JSON.stringify({ ...debt, ...(proofs ? { proofs } : { proofOverflow: true }) });
    if (next !== raw) {
      localStorage.setItem(key, next);
      if (localStorage.getItem(key) !== next) throw Error('repair proof write not confirmed');
    }
  } catch {
    failedRepairProofWrites466.add(viewerUid);
    // Preserve the existing debt, marking it unsafe if storage still permits.
    try {
      if (Number.isSafeInteger(debt?.version) && debt.version > 0) {
        const key = followRepairDebtKey466(viewerUid);
        const latest = JSON.parse(localStorage.getItem(key) || 'null');
        if (latest?.version === debt.version) localStorage.setItem(key, JSON.stringify({ ...latest, proofOverflow: true }));
      }
    } catch { /* storage unavailable; in-memory hold remains */ }
  }
};
// null = no debt; undefined = unreadable, malformed or overflowed debt.
export const readFollowRepairProofs466 = (viewerUid: string): FollowRepairProof466[] | null | undefined => {
  if (failedRepairProofWrites466.has(viewerUid)) return undefined;
  try {
    const raw = window.localStorage.getItem(followRepairDebtKey466(viewerUid));
    if (raw === null) return null;
    const debt = JSON.parse(raw);
    if (!Number.isSafeInteger(debt?.version) || debt.version <= 0 || debt.proofOverflow === true) return undefined;
    return mergeFollowRepairProofs466(debt.proofs ?? [], []) ?? undefined;
  } catch { return undefined; }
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
    // Keep the original receive/display clock for the existing GET fences.
    // Remote event identity is separate; a replay must not renew retention.
    // The subscription already bounds signal age before invoking the page.
    if(remoteReceipt377&&(!settled||!Number.isSafeInteger(remoteReceipt377.version)||
      remoteReceipt377.version<=0||!Number.isSafeInteger(remoteReceipt377.at)||
      remoteReceipt377.at<=0||remoteReceipt377.at>now+60_000))return;
    if(remoteReceipt377){
      if(shouldIgnoreExploreFollowSignal685(viewer,target,remoteReceipt377.at,now,
         {version:remoteReceipt377.version,following}))return;
      const previous=rows[target];
      if(previous?.settled===true&&
         previous.remoteSignalVersion377===remoteReceipt377.version&&
         previous.remoteSignalAt377===remoteReceipt377.at&&
         previous.following===following)return;
    }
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
      at:now,settled,
      ...(remoteReceipt377?{remoteSignalVersion377:remoteReceipt377.version,
        remoteSignalAt377:remoteReceipt377.at}:{}),
      ...(settled&&count!==undefined?{targetFollowerCount:count}:{})};
    // Capture an accepted settlement before the display receipt can expire or be evicted.
    // Pending choices, rejected remote signals and exact replays never enter this path.
    if (settled) retainSettledRepairProof466(viewer, rows[target]);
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
    choice.remoteSignalVersion377!>0&&Number.isSafeInteger(choice.remoteSignalAt377)&&
    choice.remoteSignalAt377!>0&&signal377&&
    Number.isSafeInteger(signal377.version)&&signal377.version>0){
  if(signal377.version===choice.remoteSignalVersion377)
   return signalAt!==choice.remoteSignalAt377||signal377.following!==choice.following;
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
