import {createHmac,timingSafeEqual} from 'node:crypto';
import type {Database} from 'firebase-admin/database';

// app431 server issuer + app432 one-event compact live delta.
// Browsers are read-only. Worker signs only after exact R2 state/tombstone write.
// The Function writes one latest tiny global Feed event plus one owner-scoped
// profile event; public-card bytes stay in shared Cloudflare Edge cache.
const SERVER_ACTOR_431='publication-server-431';
const FEED_SIGNAL_PATH_432='publicSync/explorePublication';
const PROFILE_SIGNAL_ROOT_432='publicSync/explorePublicationProfiles';

export type PublicationReleaseClaim431={
  schemaVersion:1;
  trackId:string;
  ownerUid:string;
  status:'public'|'private';
  stateUpdatedAt:number;
  signedAtMs:number;
};

type SignalRow431={
  trackId:string;
  ownerUid:string;
  at:number;
  status:'public'|'private';
};
type Signal431={
  version?:number;
  at?:number;
  actorUid?:string;
  rows?:SignalRow431[]|Record<string,SignalRow431>;
};

const validText431=(value:unknown,max:number)=>typeof value==='string'&&
  value.length>0&&value.length<=max;

const parseClaim431=(raw:string,nowMs:number):PublicationReleaseClaim431=>{
  let claim:PublicationReleaseClaim431;
  try{claim=JSON.parse(raw) as PublicationReleaseClaim431;}
  catch{throw Error('431_PUBLICATION_RELEASE_BAD_JSON');}
  const trackId=String(claim?.trackId||'').trim();
  const ownerUid=String(claim?.ownerUid||'').trim();
  const status=claim?.status;
  const stateUpdatedAt=Number(claim?.stateUpdatedAt||0);
  const signedAtMs=Number(claim?.signedAtMs||0);
  if(claim?.schemaVersion!==1||
     !validText431(trackId,512)||!validText431(ownerUid,128)||
     !trackId.startsWith('music_note_'+ownerUid+'_')||
     (status!=='public'&&status!=='private')||
     !Number.isSafeInteger(stateUpdatedAt)||stateUpdatedAt<=0||
     !Number.isSafeInteger(signedAtMs)||signedAtMs<=0||
     signedAtMs<nowMs-5*60_000||signedAtMs>nowMs+30_000||
     stateUpdatedAt>signedAtMs+5_000||
     stateUpdatedAt<signedAtMs-2*60_000)
    throw Error('431_PUBLICATION_RELEASE_BAD_CLAIM');
  return {schemaVersion:1,trackId,ownerUid,status,stateUpdatedAt,signedAtMs};
};

const firstRow431=(value:Signal431['rows']):SignalRow431|null=>{
  const rows=Array.isArray(value)?value:
    value&&typeof value==='object'?Object.values(value):[];
  const row=rows[0];
  if(!row||typeof row!=='object')return null;
  const trackId=String(row.trackId||'').trim();
  const ownerUid=String(row.ownerUid||'').trim();
  const at=Number(row.at||0);
  const status=row.status;
  if(!validText431(trackId,512)||!validText431(ownerUid,128)||
     !Number.isSafeInteger(at)||at<=0||
     (status!=='public'&&status!=='private'))return null;
  return {trackId,ownerUid,at,status};
};

const publishLatest431=async(
  db:Database,
  path:string,
  claim:PublicationReleaseClaim431,
  nowMs:number,
):Promise<{status:'PUBLISHED'|'DUPLICATE'|'STALE';changed:boolean}>=>{
  let outcome:'PUBLISHED'|'DUPLICATE'|'STALE'='PUBLISHED';
  let changed=false;
  const result=await db.ref(path).transaction((rawState:unknown)=>{
    changed=false;
    outcome='PUBLISHED';
    const current=(rawState&&typeof rawState==='object'&&!Array.isArray(rawState)
      ?rawState:{}) as Signal431;
    const version=Number(current.version||0);
    const currentAt=Number(current.at||0);
    if(version&&(!Number.isSafeInteger(version)||version<0)||
       currentAt&&(!Number.isSafeInteger(currentAt)||currentAt>nowMs+60_000))
      throw Error('431_PUBLICATION_SIGNAL_CORRUPT');

    const prior=firstRow431(current.rows);
    if(prior&&prior.trackId===claim.trackId&&prior.at===claim.stateUpdatedAt){
      outcome='DUPLICATE';
      return;
    }
    if(prior&&prior.at>claim.stateUpdatedAt){
      outcome='STALE';
      return;
    }

    changed=true;
    const row:SignalRow431={
      trackId:claim.trackId,
      ownerUid:claim.ownerUid,
      at:claim.stateUpdatedAt,
      status:claim.status,
    };
    return {
      version:Math.max(nowMs,version+1),
      at:nowMs,
      actorUid:SERVER_ACTOR_431,
      rows:[row],
    };
  },undefined,false);

  if(!result.committed&&!changed&&outcome==='PUBLISHED')
    throw Error('431_PUBLICATION_SIGNAL_NOT_COMMITTED');
  return {status:outcome,changed};
};

export async function publishPublicationRelease431(
  db:Database,raw:string,signature:string,secret:string,nowMs=Date.now(),
  feedPath=FEED_SIGNAL_PATH_432,
  profileRoot=PROFILE_SIGNAL_ROOT_432,
):Promise<{status:'PUBLISHED'|'DUPLICATE'|'STALE';trackId:string;signalChanged:boolean}>{
  if(!raw||raw.length>4_000||typeof secret!=='string'||secret.length<32||
     !/^[0-9a-f]{64}$/i.test(signature||'')||
     !Number.isSafeInteger(nowMs)||nowMs<=0||!feedPath||!profileRoot)
    throw Error('431_PUBLICATION_RELEASE_INVALID_AUTH');
  const expected=createHmac('sha256',secret).update(raw,'utf8').digest();
  const claimed=Buffer.from(signature,'hex');
  if(claimed.length!==expected.length||!timingSafeEqual(claimed,expected))
    throw Error('431_PUBLICATION_RELEASE_BAD_SIGNATURE');

  const claim=parseClaim431(raw,nowMs);
  const profilePath=profileRoot+'/'+encodeURIComponent(claim.ownerUid);
  const feed=await publishLatest431(db,feedPath,claim,nowMs);
  const profile=await publishLatest431(db,profilePath,claim,nowMs);

  const changed=feed.changed||profile.changed;
  const status: 'PUBLISHED'|'DUPLICATE'|'STALE'=
    changed?'PUBLISHED':
    feed.status==='DUPLICATE'&&profile.status==='DUPLICATE'?'DUPLICATE':'STALE';
  return {status,trackId:claim.trackId,signalChanged:changed};
}

const CURATED_SIGNAL_PATH_431 = 'publicSync/soridrawCuratedRevision';
const CURATED_SIGNATURE_DOMAIN_431 = 'soridraw-curated-revision-v1\n';
const validCuratedRevision431 = (value: unknown) =>
  typeof value === 'string' && /^[a-f0-9]{32}(?:-[0-9]+)?$/.test(value);

// The only destination is fixed by this function. The sender supplies a
// verified R2 revision and a digest of the ordered visible IDs and titles.
export async function publishCuratedRevision431(
  db: Database, raw: string, signature: string, secret: string, now = Date.now(),
): Promise<{ changed: boolean; stale: boolean }> {
  if (!raw || raw.length > 512 || typeof secret !== 'string' || secret.length < 32 ||
      !/^[a-f0-9]{64}$/i.test(signature)) throw Error('431_CURATED_INVALID_AUTH');
  const expected = createHmac('sha256', secret).update(CURATED_SIGNATURE_DOMAIN_431).update(raw).digest();
  if (!timingSafeEqual(Buffer.from(signature, 'hex'), expected)) throw Error('431_CURATED_BAD_SIGNATURE');
  let claim;
  try { claim = JSON.parse(raw); } catch { throw Error('431_CURATED_BAD_JSON'); }
  const { revision, fingerprint, observedAt, signedAt } = claim ?? {};
  if (Object.keys(claim ?? {}).length !== 4 || !validCuratedRevision431(revision) ||
      typeof fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(fingerprint) ||
      !Number.isSafeInteger(observedAt) || observedAt <= 0 || !Number.isSafeInteger(signedAt) ||
      signedAt < now - 120_000 || signedAt > now + 30_000 || observedAt > signedAt + 30_000)
    throw Error('431_CURATED_BAD_CLAIM');
  let stale = false, duplicate = false;
  const result = await db.ref(CURATED_SIGNAL_PATH_431).transaction((prior: unknown) => {
    stale = false; duplicate = false;
    if (prior != null) {
      if (typeof prior !== 'object' || !('version' in prior) || !Number.isSafeInteger(prior.version) ||
          !('fingerprint' in prior) || typeof prior.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(prior.fingerprint) ||
          !('revision' in prior) || !validCuratedRevision431(prior.revision))
        throw Error('431_CURATED_SIGNAL_CORRUPT');
      if ((prior.version as number) > observedAt) { stale = true; return; }
      if (prior.version === observedAt) {
        if (prior.revision !== revision || prior.fingerprint !== fingerprint) throw Error('431_CURATED_VERSION_CONFLICT');
        duplicate = true; return;
      }
    }
    return { version: observedAt, revision, fingerprint };
  }, undefined, false);
  if (!result.committed && !duplicate && !stale) throw Error('431_CURATED_NOT_COMMITTED');
  return { changed: result.committed, stale };
}
