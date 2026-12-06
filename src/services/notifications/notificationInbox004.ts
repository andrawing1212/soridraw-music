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

/** One authenticated GET on explicit inbox open; no polling/tab-reads. */
export async function loadOwnNotifications004(user:User,signal?:AbortSignal):
  Promise<{items:InboxNotification[];preferences:NotificationAccountSettings003}>{
  if(!NOTIFICATION_INBOX_ENABLED_004)
    throw Error('NOTIFICATION_INBOX_NOT_ACTIVATED');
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
  const allow=new Set(['like','follow','message','announcement']);
  const preferences=parseNotificationAccountSettings003(value.data.preferences);
  const parsed=items.map((item:unknown)=>{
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
