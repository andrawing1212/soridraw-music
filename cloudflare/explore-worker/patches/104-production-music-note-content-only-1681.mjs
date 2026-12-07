// Minimal production adaptation of PREVIEW 102/103. No runtime bindings or migrations.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const dir=process.argv[2]; if(!dir)throw Error('INPUT_DIRECTORY_REQUIRED');
const digest=s=>createHash('sha256').update(s).digest('hex');
const input=readFileSync(join(dir,'production-main.mjs'),'utf8');
if(digest(input)!=='6c67fce027f438d6e9b68a4e4ec22621c5fe19d94e408d6251c106360b7150e0'||digest(readFileSync(join(dir,'entry.mjs')))!=='77a115467f34a80dfbe8b11aa9f186d561dddc7796035d4add96b9293f2749b1')throw Error('ACTIVE_SOURCE_PIN_MISMATCH');
let source=input;
function replace(a,b){if(source.split(a).length!==2)throw Error('ANCHOR_HOLD: '+a.slice(0,90));source=source.replace(a,()=>b);}
function edit(name,edits){const pattern='function '+name+'(';const i=source.indexOf(pattern);if(i<0)throw Error(name);const j=source.indexOf('\n}',i)+2;if(j<=i)throw Error(name);const old=source.slice(i,j);let next=old;for(const [a,b] of edits){if(next.split(a).length!==2)throw Error(name+' anchor: '+a.slice(0,90));next=next.replace(a,()=>b);}replace(old,next);}
edit('sharedFeedNext069',[["sharedFeedId069(item) === trackId ? { ...item, ...patch } : item", "sharedFeedId069(item) === trackId ? (operation.contentOnly511 ? mergeMusicNotePublicContent511(item, patch) : { ...item, ...patch }) : item"]]);
edit('syncExploreSharedFeedTargeted069',[["      const next = sharedFeedNext069(previous, sort, operation);", "      if (operation.contentOnly511 && !Array.isArray(previous?.payload?.data?.items)) return {ok:false,repairNeeded:true};\n      const next = sharedFeedNext069(previous, sort, operation);"]]);
edit('syncExploreFeedR2OptionPatch043Core044',[["(env, trackId, patch)","(env, trackId, patch, contentOnly511 = false)"],["if (!data || !Array.isArray(data.items)) return null;","if (!data || !Array.isArray(data.items)) { if (contentOnly511) throw Error('PUBLICATION_CONTENT_FEED_INVALID'); return null; }"],["      changed = true;\n      return { ...item, ...patch };","      const next = contentOnly511 ? mergeMusicNotePublicContent511(item, patch) : { ...item, ...patch };\n      if (!contentOnly511 || JSON.stringify(next)!==JSON.stringify(item)) changed = true;\n      return next;"]]);
for(const name of ['patchExploreProfileR2Publication043Core044','patchExploreSharedProfilePublication091']){
 const shared=name.includes('Shared'); const arr=shared?'previousItems':'previousData.items';
 edit(name,[[`      const previous = ${arr}.find((item) => getProfileTrackId019(item) === trackId) || {};\n      const nextItem = change?.item ? {`, `      const existing = ${arr}.find((item) => getProfileTrackId019(item) === trackId);\n      if (change?.contentOnly511 && !existing) return ${shared?'{ok:true,changed:false}':'null'};\n      const previous = existing || {};\n      const nextItem = change?.contentOnly511 ? mergeMusicNotePublicContent511(previous,change.patch) : change?.item ? {`],["      items.push(nextItem);",`      if (change?.contentOnly511 && JSON.stringify(nextItem)===JSON.stringify(existing)) return ${shared?'{ok:true,changed:false}':'null'};\n      items.push(nextItem);`],...(!shared?[["if (!validExploreProfileR2Bundle020(bundle)) return null;","if (!validExploreProfileR2Bundle020(bundle)) { if(change?.contentOnly511) throw Error('PUBLICATION_CONTENT_PROFILE_INVALID'); return null; }"]]:[])]);
}
const handlers=`// APP511 content-only, 103 writer cutover fence (no index mutation).
function isPublicMusicNoteContentRow511(row,uid,sourceId,trackId){
  return row?.id===trackId && row.owner_uid===uid && row.source_type==='music_note' && row.source_id===sourceId && Number(row.is_public)===1 && row.status==='published';
}
function mergeMusicNotePublicContent511(existing,patch){
  if(Number(existing?.updatedAt||0)>Number(patch?.updatedAt||0))return existing;
  const shareBundle=patch?.shareBundle;
  return {...existing,...patch,shareBundle:shareBundle && existing?.allowNextSongApply!==true ? {...shareBundle,nextSong:null}:shareBundle};
}
async function patchExistingPublicObject511(bucket,key,transform){
  if(!bucket)throw Error('PUBLICATION_CONTENT_BUCKET_MISSING');
  for(let attempt=0;attempt<6;attempt++){
    const object=await bucket.get(key);if(!object)return null;
    const previous=JSON.parse(await object.text()),next=transform(previous);
    if(!next)return null;
    if(JSON.stringify(previous)===JSON.stringify(next))return {value:previous,changed:false};
    if(!object.etag)throw Error('PUBLICATION_CONTENT_ETAG_MISSING');
    const saved=await bucket.put(key,JSON.stringify(next),{onlyIf:{etagMatches:object.etag},httpMetadata:{contentType:'application/json; charset=utf-8'},customMetadata:{...(object.customMetadata||{}),updatedAt:String(Date.now())}});
    if(saved)return {value:next,changed:true,etag:saved.etag};
  }
  throw Error('PUBLICATION_CONTENT_CAS_CONTENTION');
}
function catalogOwnerFieldsChanged103(before,after){
  return String(before?.title||'').trim()!==String(after.title||'').trim() || catalogGenreFromCard066(before)!==catalogGenreFromCard066(after) || Boolean(before?.profilePinned)!==Boolean(after.profilePinned);
}
async function patchMusicNoteContentCatalog511(env,card){
  if(!isExploreR2CatalogEnabled066(env))return;
  const object=await catalogBucket066(env).get(catalogMetaKey066(card.id));
  if(!object)throw Error('PUBLICATION_CONTENT_CATALOG_MISSING');
  const previous=JSON.parse(await object.text());
  if(previous?.trackId!==card.id||previous.public!==true||previous.track?.ownerUid!==card.ownerUid)throw Error('PUBLICATION_CONTENT_CATALOG_STALE');
  const next={...previous.track,title:String(card.title||'').trim(),primaryGenre:catalogGenreFromCard066(card)};
  if(catalogTrackSignature066(next,true,catalogMarkerKeys066(next))!==previous.signature)throw Error('TRACK_CATALOG_WRITER_CUTOVER_REQUIRED');
}
async function patchMusicNotePublicProjections511(request,env,row){
  const trackId=row.id,uid=row.owner_uid,item=mapTrackRow(row),patch={};
  for(const key of ['title','description','lyrics','style','primaryGenre','shareBundle','updatedAt'])patch[key]=item[key];
  const bucket=env.PROFILE_MEDIA;
  // Check catalog before any derived write, and again after the card CAS.
  await patchMusicNoteContentCatalog511(env,item);
  const cardResult=await patchExistingPublicObject511(bucket,exploreSharedTrackCardKey062(trackId),bundle=>{
    const existing=bundle?.card;
    if(bundle?.trackId!==trackId||existing?.id!==trackId||existing.ownerUid!==uid||existing.sourceType!=='music_note'||existing.sourceId!==row.source_id)return null;
    const card=mergeMusicNotePublicContent511(existing,patch);
    return JSON.stringify(card)===JSON.stringify(existing)?bundle:{...bundle,card,updatedAt:Date.now()};
  });
  if(!cardResult)return null;
  const card=cardResult.value.card;
  await patchMusicNoteContentCatalog511(env,card);
  const change={trackId,contentOnly511:true,patch,trackCountDelta:0};
  const results=await Promise.all([syncExploreFeedR2OptionPatch043Core044(env,trackId,patch,true),syncExploreSharedFeedTargeted069(env,{kind:'options',trackId,patch,contentOnly511:true}),patchExploreProfileR2Publication043Core044(env,uid,change),patchExploreSharedProfilePublication091(env,uid,change)]);
  const verified=result=>result?.ok===true&&result.repairNeeded!==true&&result.skippedNewerState!==true&&(!Array.isArray(result.results)||result.results.every(verified));
  if(!results.every(verified))return null;
  const state=await patchExistingPublicObject511(bucket,publicationStateKey429(trackId),previous=>{
    if(previous?.trackId!==trackId||previous.ownerUid!==uid||previous.status!=='public'||previous.card?.id!==trackId)return null;
    const nextCard=mergeMusicNotePublicContent511(previous.card,patch);
    return JSON.stringify(nextCard)===JSON.stringify(previous.card)?previous:{...previous,card:nextCard,updatedAt:Math.max(Date.now(),Number(previous.updatedAt||0)+1)};
  });
  if(!state)return null;
  await invalidatePublicationProfileCaches017(request,env,uid,'');
  return {card,state};
}
async function handleMusicNotePublicationContent511(request,env,cors){
  const auth=await requireExploreAuth(request),body=await readJsonBody(request,8192);
  const sourceId=typeof body?.sourceId==='string'?body.sourceId.trim():'';
  if(body?.sourceType!=='music_note'||!sourceId||sourceId.length>256)throwApi('SOURCE_ID_REQUIRED','뮤직노트 원본 ID를 확인하지 못했습니다.',400);
  const uid=auth.uid,trackId='music_note_'+uid+'_'+sourceId;
  const reply=(outcome,card=null)=>json({ok:true,data:{contentOnly:true,outcome,trackId,sourceType:'music_note',sourceId,...(card?{snapshotItem:card}:{})}},200,cors);
  const read=()=>publicationReadState016(env,uid,trackId),isPublic=row=>isPublicMusicNoteContentRow511(row,uid,sourceId,trackId);
  const before=await read();if(!isPublic(before))return reply('not-public');
  const src=await resolvePublicationSource({sourceType:'music_note',sourceId},auth);
  if(src.id!==trackId||src.sourceId!==sourceId||src.sourceType!=='music_note')throwApi('SOURCE_ACCESS_DENIED','원본 곡을 확인하지 못했습니다.',403);
  const fields=[['title',src.title],['description',src.description],['lyrics',src.lyrics],['style',src.style],['prompt',src.prompt],['search_text',src.searchText],['share_schema_version',Number(src.shareSchemaVersion||0)],['share_payload_json',src.sharePayloadJson||null],['primary_genre',publicationPrimaryGenre016(src)||null]];
  const changed=fields.filter(([name,value])=>(before[name]??null)!==(value??null));
  const target={...before,...Object.fromEntries(changed)};
  // The production 103 writer is not installed; never alter marker ownership.
  if(isExploreR2CatalogEnabled066(env)&&catalogOwnerFieldsChanged103(mapTrackRow(before),mapTrackRow(target)))throwApi('TRACK_CATALOG_WRITER_CUTOVER_REQUIRED','공개곡 인덱스 갱신을 아직 사용할 수 없습니다.',503);
  if(changed.length){
    const now=Math.max(Date.now(),Number(before.updated_at||0)+1);
    const row=await env.DB.prepare('UPDATE tracks SET '+changed.map(([name])=>name+'=?').join(',')+",updated_at=? WHERE id=? AND owner_uid=? AND source_type='music_note' AND source_id=? AND is_public=1 AND status='published' AND updated_at IS ? RETURNING *").bind(...changed.map(([,value])=>value??null),now,trackId,uid,sourceId,before.updated_at??null).first();
    if(!row){if(!isPublic(await read()))return reply('not-public');throwApi('PUBLICATION_CONTENT_CONFLICT','공개곡이 변경되었습니다. 다시 확인해주세요.',409);}
  }
  const current=await read();if(!isPublic(current))return reply('not-public');
  const projection=await patchMusicNotePublicProjections511(request,env,current);
  const latest=await read();if(!isPublic(latest))return reply('not-public');
  if(!projection?.card||Number(latest.updated_at)!==Number(current.updated_at)||Number(projection.card.updatedAt)!==Number(current.updated_at))throwApi('PUBLICATION_CONTENT_PROJECTION_PENDING','공개곡 갱신을 확인하지 못했습니다.',503);
  if(projection.state?.changed){
    const live=await readPublicationState429(env,trackId);
    if(live?.status==='public'&&live.ownerUid===uid&&live.updatedAt===projection.state.value.updatedAt){try{await publishPublicationInvalidation431(env,live,live.updatedAt);}catch(error){console.warn('[APP511] content invalidation deferred');}}
  }
  return reply(changed.length?'updated':'unchanged',projection.card);
}
`;
replace('async function handleMusicNotePublicationSingleWrite016(request, env, cors, authContext, source, publicationOptions) {',handlers+'\nasync function handleMusicNotePublicationSingleWrite016(request, env, cors, authContext, source, publicationOptions) {');
replace('    if (url.pathname === "/v1/publications" && request.method === "POST") {','    if (url.pathname === "/v1/music-note-publication-content" && request.method === "POST") {\n      const response = await handleMusicNotePublicationContent511(request, env, cors);\n      if (response.ok) await invalidateExploreFeedEdgeCache(request);\n      return response;\n    }\n    if (url.pathname === "/v1/publications" && request.method === "POST") {');
// Keep production's existing curated repair journal; extend only the content-only case.
edit('syncCuratedPublicationResults307',[["  if (sharedCuratedEnabled466(env)) {","  if (Array.isArray(results)) results=results.filter(item=>!(item?.contentOnly511&&item.status==='private'));\n  if (sharedCuratedEnabled466(env)) {"],["    const previous = itemByTrackId.get(trackId);\n    let projectedTrack20261128 = track;","    const previous = itemByTrackId.get(trackId);\n    if (result.contentOnly511 && !previous) continue;\n    let projectedTrack20261128 = track;\n    if(result.contentOnly511){\n      if(Number(previous.track?.updatedAt||0)>Number(track.updatedAt||0))continue;\n      const content={};for(const key of ['title','description','style','primaryGenre','lyrics','updatedAt'])if(Object.prototype.hasOwnProperty.call(track,key))content[key]=track[key];\n      projectedTrack20261128={...previous.track,...content};\n      if(JSON.stringify(projectedTrack20261128)===JSON.stringify(previous.track))continue;\n    }"],["projectedTrack20261128 = { ...track, likeCount: previousCount20261128 };","projectedTrack20261128 = { ...projectedTrack20261128, likeCount: previousCount20261128 };"],["if (track.stats && typeof track.stats === \"object\" && !Array.isArray(track.stats)) projectedTrack20261128.stats = { ...track.stats, likeCount: previousCount20261128 };","if (projectedTrack20261128.stats && typeof projectedTrack20261128.stats === 'object' && !Array.isArray(projectedTrack20261128.stats)) projectedTrack20261128.stats = { ...projectedTrack20261128.stats, likeCount: previousCount20261128 };"],["const shadow475 = curatedWriterShadowEnabled471(env);","const shadow475 = curatedWriterShadowEnabled471(env) || results.some(item=>item?.contentOnly511===true);"]]);
replace("const directPublicationBody = request.method === 'POST' && url.pathname === '/v1/publications'", "const isContentOnly511 = request.method === 'POST' && url.pathname === '/v1/music-note-publication-content';\nconst directPublicationBody = request.method === 'POST' && (url.pathname === '/v1/publications' || isContentOnly511)");
replace("status: isDirectCuratedPublication || mutationPayload307?.data?.isPublic === true ? 'public' : 'private',", "status: isContentOnly511 ? (mutationPayload307?.data?.outcome==='not-public'?'private':'public') : isDirectCuratedPublication || mutationPayload307?.data?.isPublic === true ? 'public' : 'private',\n              contentOnly511:isContentOnly511,");
replace("(isDirectMusicNotePublication20261128 && String(result20261128.snapshotItem?.id || '').trim() !== result20261128.trackId)","(isDirectMusicNotePublication20261128 && !(isContentOnly511&&result20261128.status==='private') && String(result20261128.snapshotItem?.id || '').trim() !== result20261128.trackId)");
replace("        console.warn('[app307] curated publication sync skipped:', String(error?.message || error || 'unknown'));\n      }\n    }\n    if ((isProfileUpdate244", "        console.warn('[app307] curated publication sync skipped:', String(error?.message || error || 'unknown'));\n        if(isContentOnly511)return Response.json({ok:false,error:{code:'PUBLICATION_CONTENT_PROJECTION_PENDING',message:'공개곡 갱신을 확인하지 못했습니다.'}},{status:503,headers:response.headers});\n      }\n    }\n    if ((isProfileUpdate244");
const candidateHash=digest(source);
if(candidateHash!=='fa4f54a06ea42f2d9dfeadba19030ba8ee006505a703cae4a7849ed5758b5d5a')throw Error('CANDIDATE_SHA_MISMATCH');
writeFileSync(join(dir,'production-main.candidate.mjs'),source,{mode:0o600});
console.log('CANDIDATE_SHA256='+candidateHash);
