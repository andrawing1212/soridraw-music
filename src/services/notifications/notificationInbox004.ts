import type {User} from 'firebase/auth';
import {auth,getFirebaseAppCheckToken} from '../../firebase';
import {EXPLORE_API_BASE} from '../../config/exploreEnvironment';
import {canUseReleaseInbox} from './notificationPreviewHost022';
import type {InboxNotification} from './notificationModel';
import {notificationRecentKey,notificationGenerationTime,notificationCreationLink} from './notificationLocalLinks.mjs';
import {parseNotificationAccountSettings003,
  type NotificationAccountSettings003} from './notificationAccountSyncCore003';

// Stage022: the already deployed PREVIEW Worker permits authenticated inbox
// GET only. Release host/API pairs only; TEST and mismatched overrides remain OFF.
// This constant never triggers a request until the notification panel opens.
export const NOTIFICATION_INBOX_ENABLED_004=
  typeof window!=='undefined' &&
  canUseReleaseInbox(window.location.hostname,EXPLORE_API_BASE);
const LIMIT_004=30;
const limitText=(value:unknown,max:number)=>
  typeof value==='string'?value.trim().slice(0,max):'';
const timestamp=(v:unknown):number|null=>
  typeof v==='number' && Number.isSafeInteger(v)&&v>0?v:null;

type ExistingGeneration004={
  id?:unknown;taskId?:unknown;title?:unknown;status?:unknown;
  createdAt?:unknown;updatedAt?:unknown;createdAtMs?:unknown;updatedAtMs?:unknown;audioUrl?:unknown;
  koreanTitle?:unknown;englishTitle?:unknown;
  imageUrl?:unknown;coverUrl?:unknown;prompt?:unknown;lyrics?:unknown;
};

/** Project already-loaded Recent Studio history, not a second server copy.
 * The caller passes the same canonical in-memory snapshot the dashboard uses. */
export function projectCompletedExistingGenerations004(
  history:readonly unknown[],now=Date.now(),limit=LIMIT_004
):InboxNotification[]{
  if(!Array.isArray(history)||!Number.isSafeInteger(now)||
     !Number.isSafeInteger(limit)||limit<1||limit>LIMIT_004)return [];
  const seen=new Set<string>(),out:InboxNotification[]=[];
  for(const item of history.slice(0,Math.min(history.length,200))){
    if(!item||typeof item!=='object')continue;
    const song=item as ExistingGeneration004;
    // Recent Studio keeps *completed* prompt/lyrics SongResult entries
    // without a status field or a Suno track id. Never mark a draft pending
    // Suno response as complete; the existing canonical history is the proof.
    const key=notificationRecentKey(song);
    const recentResult=typeof song.status==='undefined' &&
      (Boolean(key)||(typeof song.prompt==='string' && !!song.prompt.trim() &&
      !!song.lyrics && typeof song.lyrics==='object'));
    const canonicalResult=(song.status===null||song.status==='success')&&Boolean(key);
    if(song.status!=='completed' && !recentResult&&!canonicalResult)continue;
    const title=limitText(song.title,150)||limitText(song.koreanTitle,150)||limitText(song.englishTitle,150);
    const at=notificationGenerationTime(song.createdAt)||notificationGenerationTime(song.createdAtMs)||
      notificationGenerationTime(song.updatedAt)||notificationGenerationTime(song.updatedAtMs);
    if(!title||!at||at>now+300000)continue;
    // Preserve old notice IDs when possible. Stable keys disambiguate generation
    // batches, even when the title/time were edited or two results share a title.
    const legacyAt=notificationGenerationTime(song.updatedAt)||at;
    let stable=limitText(song.id||song.taskId,256)||('recent-'+legacyAt+'-'+title);
    if(seen.has(stable)&&key)stable=key;
    if(seen.has(stable))continue;
    seen.add(stable);
    const creationLink=notificationCreationLink(song);
    const audio=limitText(song.audioUrl,4096);
    const image=limitText(song.imageUrl||song.coverUrl,4096);
    out.push({id:'generated:'+stable,category:'complete',actorName:'SORIDRAW',
      text:title+' 생성이 완료되었습니다.',createdAt:at,
      ...(key?{recentKey:key}:{}),
      ...(creationLink?{creationLink}:{}),
      ...(song.status==='completed' && /^https:\/\//i.test(audio)
        ? {song:{id:stable,title,audioUrl:audio,
          ...(/^https:\/\//i.test(image)?{coverUrl:image}:{})}}:{})});
    if(out.length===limit)break;
  }
  return out.sort((a,b)=>b.createdAt-a.createdAt);
}

/** Only an exact notice in the current canonical ten can be opened. */
export function findNotificationRecentIndex(history:readonly unknown[],id:string,now=Date.now()):number{
  const matches:number[]=[];
  const projected=projectCompletedExistingGenerations004(history.slice(0,10),now);
  const notice=projected.find(row=>row.id===id);
  if(!notice)return -1;
  history.slice(0,10).forEach((song,index)=>{
    if(notice.recentKey?notificationRecentKey(song)===notice.recentKey:
      projectCompletedExistingGenerations004([song],now,1)[0]?.id===id)matches.push(index);
  });
  return matches.length===1?matches[0]:-1;
}

/** Validate server rows. Shared by the live GET and the account-local cache. */
function parseInboxItems004(items:unknown[]):InboxNotification[]{
  const allow=new Set(['like','follow','message','announcement']);
  return items.map((item:unknown)=>{
    if(!item||typeof item!=='object')throw Error('NOTIFICATION_INBOX_INVALID_ROW');
    const x=item as Record<string,unknown>;
    const id=limitText(x.id,512),actorName=limitText(x.actorName,80);
    const text=limitText(x.text,240),createdAt=timestamp(x.createdAt);
    if(!id||!text||!actorName||!createdAt||!allow.has(String(x.category)))
      throw Error('NOTIFICATION_INBOX_INVALID_ROW');
    const category=x.category as InboxNotification['category'];
    const subject=x.song && typeof x.song==='object'
      ? x.song as Record<string,unknown> : null;
    return {id,category,actorName,text,createdAt,
      ...(typeof x.body==='string'?{body:x.body.slice(0,4000)}:{}),
      ...(typeof x.actorUid==='string'?{actorUid:x.actorUid.slice(0,256)}:{}),
      ...(subject&&typeof subject.id==='string'&&typeof subject.title==='string'
        ? {song:{id:subject.id.slice(0,512),title:subject.title.slice(0,150)}}:{})
    } as InboxNotification;
  });
}

// Account-scoped last-good inbox: a reopen/refresh paints rows at once while the
// existing single GET revalidates. Written only from that GET's result (no extra
// read, subscription, polling or server write). Keyed per uid and size-bounded.
const CACHE_MAX_AGE_MS_004=7*86_400_000;
const CACHE_MAX_CHARS_004=150_000;
export const notificationInboxCacheKey004=(uid:string)=>
  'soridraw:notification-inbox-cache:v1:'+encodeURIComponent(uid);
const cacheStorage004=():Storage|null=>{
  try{return typeof window!=='undefined'?window.localStorage??null:null;}
  catch{return null;}
};
type CachedInbox004={savedAt:number;items:InboxNotification[];preferences:NotificationAccountSettings003};
const readCacheRaw004=(uid:string):CachedInbox004|null=>{
  const store=cacheStorage004();
  if(!uid||!store)return null;
  try{
    const text=store.getItem(notificationInboxCacheKey004(uid));
    if(!text||text.length>CACHE_MAX_CHARS_004)return null;
    const value=JSON.parse(text);
    if(!value||value.uid!==uid||!timestamp(value.savedAt)||!Array.isArray(value.items)||
       value.items.length>LIMIT_004)return null;
    return {savedAt:value.savedAt,items:parseInboxItems004(value.items),
      preferences:parseNotificationAccountSettings003(value.preferences)};
  }catch{return null;}
};
/** Latest cached inbox for exactly this account, or null (never another uid's). */
export function readCachedNotificationInbox004(uid:string,now=Date.now()):
  {items:InboxNotification[];preferences:NotificationAccountSettings003}|null{
  const hit=readCacheRaw004(uid);
  if(!hit||hit.savedAt>now+300000||now-hit.savedAt>CACHE_MAX_AGE_MS_004)return null;
  return {items:hit.items,preferences:hit.preferences};
}
function writeCachedNotificationInbox004(uid:string,requestedAt:number,
  result:{items:InboxNotification[];preferences:NotificationAccountSettings003}){
  const store=cacheStorage004();
  if(!uid||!store)return;
  try{
    // An older response never replaces a cache written by a newer request.
    const previous=readCacheRaw004(uid);
    if(previous&&previous.savedAt>requestedAt)return;
    const text=JSON.stringify({uid,savedAt:requestedAt,...result});
    if(text.length>CACHE_MAX_CHARS_004){store.removeItem(notificationInboxCacheKey004(uid));return;}
    store.setItem(notificationInboxCacheKey004(uid),text);
  }catch{
    // Quota/private mode: the cache is optional; drop it rather than keep a stale copy.
    try{store.removeItem(notificationInboxCacheKey004(uid));}catch{/* ignore */}
  }
}

/** One authenticated GET on explicit inbox open; no polling/tab-reads. */
export async function loadOwnNotifications004(user:User,signal?:AbortSignal):
  Promise<{items:InboxNotification[];preferences:NotificationAccountSettings003}>{
  if(!NOTIFICATION_INBOX_ENABLED_004)
    throw Error('NOTIFICATION_INBOX_NOT_ACTIVATED');
  const startedAt=Date.now();
  const [jwt,appCheck]=await Promise.all([
    user.getIdToken(),getFirebaseAppCheckToken()
  ]);
  if(!jwt||!appCheck||auth.currentUser!==user)throw Error('NOTIFICATION_INBOX_AUTH_UNAVAILABLE');
  const response=await fetch(EXPLORE_API_BASE+'/v1/me/notifications/inbox',{
    method:'GET',cache:'no-store',signal,
    headers:{Authorization:'Bearer '+jwt,'X-Firebase-AppCheck':appCheck,
      'Accept':'application/json'}
  });
  if(!response.ok)throw Error('NOTIFICATION_INBOX_HTTP_'+response.status);
  const value=await response.json().catch(()=>null);
  const items=value?.data?.items;
  if(value?.ok!==true||!Array.isArray(items)||items.length>LIMIT_004)
    throw Error('NOTIFICATION_INBOX_INVALID_DATA');
  const preferences=parseNotificationAccountSettings003(value.data.preferences);
  const parsed=parseInboxItems004(items);
  writeCachedNotificationInbox004(user.uid,startedAt,{items:parsed,preferences});
  return {items:parsed,preferences};
}

const INBOX_REUSE_MS = 15_000;
let inboxRequest: {
  user: User;
  expiresAt: number;
  result: ReturnType<typeof loadOwnNotifications004>;
} | undefined;

export function invalidateOwnNotificationInbox004(user: User) {
  if (inboxRequest?.user === user) inboxRequest = undefined;
  // Settings changed: the cached copy carries the old preferences.
  try { cacheStorage004()?.removeItem(notificationInboxCacheKey004(user.uid)); } catch { /* ignore */ }
}

// Keep one memory-only result per active Firebase session, including an in-flight reopen.
export function readOwnNotificationInbox004(user: User) {
  if (auth.currentUser !== user) return Promise.reject(Error('NOTIFICATION_INBOX_AUTH_UNAVAILABLE'));
  if (inboxRequest?.user === user && inboxRequest.expiresAt > Date.now()) return inboxRequest.result;
  const entry = {
    user,
    expiresAt: Infinity,
    result: loadOwnNotifications004(user).then(result => {
      entry.expiresAt = Date.now() + INBOX_REUSE_MS;
      return result;
    }).catch(error => {
      if (inboxRequest === entry) inboxRequest = undefined;
      throw error;
    }),
  };
  inboxRequest = entry;
  return entry.result;
}
