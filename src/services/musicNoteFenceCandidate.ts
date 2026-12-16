// Private Music Note lyric fence client.
// The only endpoint is the pinned literal inside createMusicNoteFenceApplicationTransport;
// callers cannot supply a URL. The fence is ON only on the exact production origins that
// the server CORS allow-list accepts (functions/src/musicNotePrivateLyricHttpP0.ts) and
// whose Explore D1 the server admission reads. Every other origin (preview, test,
// localhost, other Hosting domains) keeps the existing OFF path, so no request can
// leave the browser there. No environment variable or runtime toggle exists.
import type { MusicNoteFenceAttempt } from '../lib/musicNoteGuardedDraft';
export const MUSIC_NOTE_FENCE_ORIGINS: readonly string[] = ['https://soridraw.com','https://soridraw.web.app'];
const musicNoteFenceCurrentOrigin = typeof location === 'undefined' ? '' : String(location.origin || '');
export const MUSIC_NOTE_FENCE_ENABLED: boolean = MUSIC_NOTE_FENCE_ORIGINS.includes(musicNoteFenceCurrentOrigin);
type UserToken = { uid: string; getIdToken: () => Promise<string> };
export type MusicNoteFenceTransport = (user:UserToken, body:Record<string,unknown>) => Promise<any>;

// Exact key set the server accepts in a private lyric save patch (request
// contract is unchanged). Anything else cannot be sent through the fence.
export const MUSIC_NOTE_FENCE_PATCH_KEYS: readonly string[] = ['lyrics','koreanTitle','englishTitle','appliedKeywords','lyricGenerationHistoryV1'];
export const isMusicNoteFencePatchSupported=(patch:Record<string,any>):boolean=>{
  const keys=Object.keys(patch||{});
  return keys.length>0&&keys.every(key=>MUSIC_NOTE_FENCE_PATCH_KEYS.includes(key));
};

// Split a mixed draft: lyric keys go through the fence, everything else keeps
// the ordinary save path with its own ACK/recovery.
export const splitMusicNoteFencePatch=(updates:Record<string,any>):{lyric:Record<string,any>;rest:Record<string,any>}=>{
  const lyric:Record<string,any>={},rest:Record<string,any>={};
  Object.entries(updates||{}).forEach(([key,value])=>{(MUSIC_NOTE_FENCE_PATCH_KEYS.includes(key)?lyric:rest)[key]=value;});
  return {lyric,rest};
};

// Server rejections raised before any write (HTTP 401/409 with a FENCE_* code).
// Anything else (5xx, network, timeout, malformed body, account drift after send)
// is an UNKNOWN outcome and must keep the sending receipt; it is never replayed.
const definiteRejectionMessages:Record<string,string>={
  FENCE_LYRIC_CONFLICT:'music-note-lyric-concurrent-change',
  FENCE_SONG_UNAVAILABLE:'music-note-lyric-target-unavailable',
  FENCE_NOT_PRIVATE:'music-note-private-state-unverified',
  FENCE_UNAVAILABLE:'music-note-fence-unavailable',
  FENCE_AUTH_REQUIRED:'music-note-fence-auth-required',
  FENCE_BAD_REQUEST:'music-note-fence-bad-request',
  FENCE_PATCH_INVALID:'music-note-fence-patch-invalid',
  FENCE_ACK_CAPACITY:'music-note-lyric-history-capacity',
};
export const isMusicNoteFenceDefiniteRejection=(error:unknown):boolean=>(error as any)?.musicNoteFenceDefiniteRejection===true;
const definiteRejection=(message:string,fenceCode:string)=>Object.assign(Error(message),{fenceCode,musicNoteFenceDefiniteRejection:true,musicNoteCanonicalWriteRejected:true});
// Nothing is sent when the fence is unavailable, so the attempt is provably unsent.
export const musicNoteFenceUnavailableError=()=>definiteRejection('music-note-fence-unavailable','FENCE_UNAVAILABLE');
const unavailable:MusicNoteFenceTransport=async()=>{throw musicNoteFenceUnavailableError();};
const ackUnknown=()=>Object.assign(Error('music-note-fence-ack-unknown'),{fenceCode:'FENCE_ACK_UNKNOWN'});

export type MusicNoteFenceHttpOptions = {
  endpoint: string;
  fetchImpl: (url:string, init:Record<string,any>) => Promise<{status:number; ok:boolean; json:()=>Promise<any>}>;
  // Re-checked before and after the request so an account switch cannot attach
  // one user's token or ACK to another user's local state.
  currentUid: () => string | null | undefined;
  timeoutMs?: number;
};
export function createMusicNoteFenceHttpTransport(options:MusicNoteFenceHttpOptions):MusicNoteFenceTransport{
  const url=new URL(options.endpoint);
  if(url.protocol!=='https:'||url.username||url.password||url.hash||url.search)throw Error('music-note-fence-endpoint-config');
  const href=url.href,timeoutMs=Math.max(1000,Math.floor(options.timeoutMs??30000));
  return async(user,body)=>{
    // The server derives the owner from the verified ID token only.
    if(Object.prototype.hasOwnProperty.call(body,'uid'))throw definiteRejection('music-note-fence-bad-request','FENCE_BAD_REQUEST');
    if(!user?.uid||options.currentUid()!==user.uid)throw definiteRejection('music-note-fence-auth-required','FENCE_AUTH_REQUIRED');
    let token:string;
    try{token=await user.getIdToken();}catch{throw definiteRejection('music-note-fence-auth-required','FENCE_AUTH_REQUIRED');}
    if(!token||options.currentUid()!==user.uid)throw definiteRejection('music-note-fence-auth-required','FENCE_AUTH_REQUIRED');
    const controller=typeof AbortController==='undefined'?null:new AbortController();
    const timer=controller?setTimeout(()=>controller.abort(),timeoutMs):null;
    // The timer covers headers AND the body read, so a stalled body cannot hold
    // the UID/song lock forever. An abort here is an unknown outcome (never replayed).
    let response:any,payload:any;
    try{
      const stalled=new Promise<never>((_,reject)=>{controller?.signal.addEventListener('abort',()=>reject(Error('timeout')));});
      stalled.catch(()=>{});
      const read=(async()=>{
        response=await options.fetchImpl(href,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body),redirect:'error',cache:'no-store',credentials:'omit',...(controller?{signal:controller.signal}:{})});
        try{payload=await response.json();}catch{payload=undefined;}
      })();
      read.catch(()=>{});
      await Promise.race([read,stalled]);
    }catch{throw ackUnknown();}
    finally{if(timer)clearTimeout(timer);}
    if(!response.ok){
      const code=payload&&typeof payload.code==='string'?payload.code:'';
      if((response.status===409||response.status===401)&&payload?.ok===false&&Object.prototype.hasOwnProperty.call(definiteRejectionMessages,code))
        throw definiteRejection(definiteRejectionMessages[code],code);
      throw ackUnknown();
    }
    if(options.currentUid()!==user.uid)throw ackUnknown();
    return payload;
  };
}

// Application wiring uses the exact Firebase HTTPS function, never an arbitrary URL.
// Keep the compile-time gate and the server admission gate independent.
export function createMusicNoteFenceApplicationTransport(options: {
  enabled: boolean;
  currentUid: () => string | null | undefined;
  fetchImpl: MusicNoteFenceHttpOptions['fetchImpl'];
}): MusicNoteFenceTransport {
  if (!options.enabled) return unavailable;
  return createMusicNoteFenceHttpTransport({
    endpoint: 'https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/saveMusicNotePrivateLyricP0',
    currentUid: options.currentUid,
    fetchImpl: options.fetchImpl,
  });
}

// Explicit transport injection remains available for isolated tests.
export async function readPrivateMusicNoteFenceEpoch(user:UserToken,sourceId:string,transport:MusicNoteFenceTransport=unavailable):Promise<number>{
  const a=await transport(user,{action:'eligibility',sourceId});
  if(a?.uid!==user.uid||a.sourceId!==sourceId||!Number.isSafeInteger(a.epoch)||a.epoch<0)throw ackUnknown();
  return a.epoch;
}
export async function savePrivateMusicNoteFence(user:UserToken,sourceId:string,expectedFingerprint:string,patch:Record<string,any>,attempt:MusicNoteFenceAttempt,transport:MusicNoteFenceTransport=unavailable):Promise<Record<string,any>>{
  // Fail before any network call: the persisted attempt must be exact and the
  // patch must be representable in the server contract. Never fall back to a
  // direct Firestore write.
  if(!attempt||typeof attempt.operationId!=='string'||!attempt.operationId||!Number.isSafeInteger(attempt.expectedEpoch)||attempt.expectedEpoch<0||!expectedFingerprint)
    throw definiteRejection('music-note-fence-bad-request','FENCE_BAD_REQUEST');
  if(!isMusicNoteFencePatchSupported(patch))throw definiteRejection('music-note-fence-patch-unsupported','FENCE_PATCH_INVALID');
  const a=await transport(user,{action:'save',sourceId,operationId:attempt.operationId,expectedEpoch:attempt.expectedEpoch,expectedFingerprint,patch});
  if(a?.ok!==true||a.uid!==user.uid||a.sourceId!==sourceId||a.operationId!==attempt.operationId||a.epoch!==attempt.expectedEpoch+1||a.outcome!=='committed'||!a.committedUpdates||!Number.isSafeInteger(a.committedUpdates.updatedAtMs)||a.committedUpdates.updatedAtMs<=0)throw ackUnknown();
  return a.committedUpdates;
}
