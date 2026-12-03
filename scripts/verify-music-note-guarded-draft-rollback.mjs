import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import ts from 'typescript';

const legacy = execFileSync('git',['show','fa81b02b695a8e935cdbbf8cab1efe1b2c9387f4:src/lib/musicNoteDetailDraft.ts']);
const blob = createHash('sha1').update(Buffer.from('blob '+legacy.length+'\0')).update(legacy).digest('hex');
assert.equal(blob,'c6e6fc307c3d7f61d1e06ce6b711cc4ee48cdc2a','exact APP377 storage source');
const transpile = source => ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const src=readFileSync('src/lib/musicNoteDetailDraft.ts','utf8');
const pageSource=readFileSync('src/pages/FavoritesPage.tsx','utf8');
const appSource=readFileSync('src/App.tsx','utf8');
assert.match(appSource,/\}, writeFavorite\);\s*\}catch\(error:any\)\{[\s\S]*canonicalWriteDefinitelyRejected=/);
assert.match(pageSource,/snap\.metadata\.fromCache\|\|snap\.metadata\.hasPendingWrites/);
// Both actual page paths share the lock and compare the entire snapshot.
const single=pageSource.slice(pageSource.indexOf('const flushFavoriteDetailPendingPatch = async'),pageSource.indexOf('const scheduleFavoriteDetailFlush'));
const all=pageSource.slice(pageSource.indexOf('const flushAllMusicNoteLocalChangesForPageExit'),pageSource.indexOf('// Stage414:'));
const queue=pageSource.slice(pageSource.indexOf('const queueFavoriteDetailPatch = async'),pageSource.indexOf('const flushAllMusicNoteLocalChangesForPageExit'));
for(const block of [single,all]){
 assert(block.includes('withMusicNoteDraftLock(uid,'));
 assert(block.indexOf('await requireCurrentMusicNoteDraft(')>=0 && block.indexOf('await requireCurrentMusicNoteDraft(')<block.indexOf('await updateFavorite('));
}
assert.match(pageSource,/cleanupMusicNoteDraftSettlement\(uid,draft.sourceId,attemptId\)/);
for(const block of [single,all]){
 assert(block.indexOf('await beginMusicNoteDraftSettlement(')>=0&&block.indexOf('await beginMusicNoteDraftSettlement(')<block.indexOf('await updateFavorite('));
 assert(block.indexOf('await acknowledgeMusicNoteDraftSettlement(')>=0&&block.indexOf('await acknowledgeMusicNoteDraftSettlement(')<block.indexOf('await cleanupMusicNoteDraftSettlement('));
}
assert.match(pageSource,/storedDraft: recovered/);
assert.match(queue,/favoriteDetailPendingPatchRef\.current\.get\(uid,safeSongId\)/);
assert.match(queue,/favoriteDetailPendingPatchRef\.current\.set\(uid,safeSongId,pending\)/);
assert.match(single,/if\(!stored\)\{[\s\S]*deleteExact\(uid,id,pending\);[\s\S]*requireDraftRefreshAfterMissing\(uid,id\)/);
assert.match(pageSource,/verified\.status!=='ready'\|\|verified\.draft/);
assert(queue.includes('withMusicNoteDraftLock(uid, safeSongId'));
assert(queue.indexOf('requireMusicNoteDraftStored(result)')>=0 && queue.indexOf('requireMusicNoteDraftStored(result)')<queue.indexOf('favoriteDetailPendingPatchRef.current.set(uid,safeSongId,pending);'));
assert.match(pageSource,/await queueFavoriteDetailPatch\(id,patch,guardedFingerprint\);[\s\S]*applyCommittedNoteLyricFields\(id,patch,false\)/);
// Execute the actual page callbacks as extracted from the exact candidate,
// with real IndexedDB/Web Locks and a synthetic canonical server/UI adapter.
// No copied queue/flush/reopen logic and no live Firebase account.
const extract=(start,end)=>{
 const a=pageSource.indexOf(start),b=pageSource.indexOf(end,a+start.length);
 assert(a>=0&&b>a,'missing actual page callback '+start);return pageSource.slice(a,b);
};
const pageCallbacks=[
 extract('const mergeMusicNoteDetailPatch =','type MusicNoteStructureSharedSession'),
 extract('const pruneFavoriteDetailPatchAgainstBaseline =','const draftConflictKey ='),
 extract('const draftConflictKey =','const scheduleFavoriteDetailFlush'),
 queue,all,
 extract('const openFavoriteDetail = async','const executeFavoriteMenuAction'),
].join('\n');
const pageAdapter=String.raw`
import {MusicNoteSongWorkIndex,withMusicNoteDraftLock,requireCurrentMusicNoteDraft,requireMusicNoteDraftStored,writeMusicNoteDetailDraft,clearMusicNoteDetailDraft,inspectMusicNoteDetailDraft,listMusicNoteDetailDrafts,mergeMusicNoteDetailDraft,beginMusicNoteDraftSettlement,acknowledgeMusicNoteDraftSettlement,beginMusicNoteDraftPublication,confirmMusicNoteDraftPublication,reopenRejectedMusicNoteDraftPublication,cleanupMusicNoteDraftSettlement,restoreRejectedMusicNoteDraftSettlement,recordRejectedMusicNoteDraftSettlement,musicNoteDraftNeedsPublication,musicNoteSettlementEffectPresent} from '/new.js';
export function createPage(uid){
 const user={uid},auth={currentUser:user},db={};
 const ref=current=>({current});
 const favoriteDetailPendingPatchRef=ref(new MusicNoteSongWorkIndex());
 const favoriteDetailFlushInFlightRef=ref(new MusicNoteSongWorkIndex());
 const favoriteDetailDraftPersistInFlightRef=ref(new MusicNoteSongWorkIndex());
 const detailDraftStorageConflictsRef=ref(new Set()),detailDraftRefreshNeededRef=ref(new Set()),detailDraftVerifiedSettlementRef=ref(new MusicNoteSongWorkIndex());
 const favoriteDetailServerBaselineRef=ref(null),activeFavoriteEditorSongIdRef=ref(null);
 const noteLyricEditorRef=ref(null),noteLyricRemotePendingRef=ref(null),noteLyricConflictRef=ref(null);
 const favoriteDetailOpenRequestRef=ref(0),popupOpenedSongIdRef=ref(null),favoriteEditorReadySongIdRef=ref(null);
 let selectedSong=null,saveStatus='idle',canonicalCalls=0,exactReads=0,gate=null,started=false,rejectNext=false,localOverlay=false,publicSong=false,cachedPublic=false,publicationCalls=0,publicationReads=0,publicationFail=false,publicationUnknown=false,publicationReadFail=false,publicationRejected=false,privateBeforeProjection=false;
 const key=id=>'qa-canonical:'+JSON.stringify([uid,id]);
 const getFavoriteDocumentId=s=>String(s?.firestoreId||s?.id||'');
 const getMusicNoteDetailSourceVersion=s=>Number(s?.updatedAtMs||0);
 const canonical=id=>JSON.parse(localStorage.getItem(key(id))||'null')||{uid,id,firestoreId:id,updatedAtMs:1,lyrics:{korean:'initial'},musicNoteMemo:'',noteMemo:''};
 const favoritesStore={getFavorites:()=>['A','B','C','D'].map(canonical)};
 const setSelectedSong=x=>{selectedSong=typeof x==='function'?x(selectedSong):x};
 const setFavoriteDetailSaveStatus=x=>{saveStatus=x};
 const showFavoriteToast=()=>{},clearFavoriteDetailFlushTimer=()=>{},scheduleFavoriteDetailFlush=()=>{};
 const syncFavoriteSunoCardMedia=()=>{},patchMusicNoteDetailCache=async()=>{},rememberMusicNoteMediaPreview=()=>{};
 const getExploreMusicNotePublicationState=async()=>({status:cachedPublic?'public':'private',registered:cachedPublic});
 const getExploreMusicNotePublicationStateForSettlement=async()=>{publicationReads++;if(publicationReadFail)throw Error('synthetic state read unavailable');return {status:publicSong?'public':'private',registered:publicSong};};
 const refreshExploreMusicNotePublicationContent428=async(_user,id,state,hooks)=>{
  if(publicationFail)throw Error('synthetic auth unavailable before request');
  await hooks.beforeSend();publicationCalls++;
  if(publicationRejected){await hooks.rejected();throw Error('synthetic definite SOURCE_ACCESS_DENIED');}
  if(privateBeforeProjection){publicSong=false;await hooks.confirmed();return;}
  if(!publicSong){if(state===null){await hooks.confirmed();return;}throw Error('unexpected private request');}
  localStorage.setItem('qa-public:'+JSON.stringify([uid,id]),JSON.stringify(canonical(id)));
  if(publicationUnknown)throw Error('synthetic lost network response after public update');
  await hooks.confirmed();return state;
 };
 const setExplorePublicationStateBySongId=()=>{};
 const isMusicNoteCardStateDirty=()=>false,flushMusicNoteCardStateServerWrite=async()=>{};
 const isMusicNoteSharedView=false,isSharedMusicNoteItem=()=>false;
 const setNoteLyricPicker=()=>{},setIsFavoriteDetailOpening=()=>{};
 const hydrateCatalogFavorite=async song=>song; // simulate the ordinary warm cached open
 const doc=(_db,_collection,id)=>id;
 const getDocFromServer=async id=>{exactReads++;return {metadata:{fromCache:false,hasPendingWrites:localOverlay},exists:()=>true,data:()=>canonical(id)}};
 const musicNoteLyricFingerprint=s=>JSON.stringify(s?.lyrics||{});
 const getMusicNoteMemo=s=>String(s?.musicNoteMemo??s?.noteMemo??'');
 const normalizeFavoriteLyricsForDisplay=x=>String(x||''),normalizeFavoritePromptForDisplay=x=>String(x||'');
 const cleanEditableTitleGenre=x=>String(x||''),getEditableFavoriteTitleGenre=s=>s?.displayGenre||'';
 const cleanTitlePart=x=>String(x||''),getNormalizedTitles=s=>({korean:s?.koreanTitle||'',english:s?.englishTitle||''});
 const getComparableFavoriteSunoState=s=>JSON.stringify(s?.sunoLinks||[]);
 const updateFavorite=async (id,updates,fingerprint)=>{
  canonicalCalls++; if(rejectNext){rejectNext=false;throw Object.assign(Error('definitive permission rejection'),{musicNoteCanonicalWriteRejected:true});}
  if(gate?.id===id){started=true;await gate.promise;}
  const current=canonical(id);
  if(fingerprint!==undefined&&musicNoteLyricFingerprint(current)!==fingerprint)throw Error('music-note-lyric-concurrent-change');
  const next={...mergeMusicNoteDetailDraft(current,updates),updatedAtMs:current.updatedAtMs+1};
  localStorage.setItem(key(id),JSON.stringify(next));return next;
 };
`+pageCallbacks+String.raw`
 return {
  queue:queueFavoriteDetailPatch,flush:flushFavoriteDetailPendingPatch,exit:flushAllMusicNoteLocalChangesForPageExit,
  open:async (id,warm)=>{await openFavoriteDetail(warm||canonical(id));activeFavoriteEditorSongIdRef.current=id;},
  delay:id=>{let resolve;const promise=new Promise(r=>resolve=r);gate={id,promise,resolve};started=false;},
  release:()=>{gate.resolve();gate=null},
  external:(id,patch)=>{const current=canonical(id);localStorage.setItem(key(id),JSON.stringify({...mergeMusicNoteDetailDraft(current,patch),updatedAtMs:current.updatedAtMs+1}));},
  canonical,
  rejectNext:()=>{rejectNext=true},localOverlay:value=>{localOverlay=value},
  publicSong:value=>{publicSong=value},cachedPublic:value=>{cachedPublic=value},publicationFail:value=>{publicationFail=value},publicationUnknown:value=>{publicationUnknown=value},publicationReadFail:value=>{publicationReadFail=value},publicationRejected:value=>{publicationRejected=value},privateBeforeProjection:value=>{privateBeforeProjection=value},publicSnapshot:id=>JSON.parse(localStorage.getItem('qa-public:'+JSON.stringify([uid,id]))||'null'),
  stats:id=>({canonicalCalls,exactReads,publicationCalls,publicationReads,started,saveStatus,selectedSong,pending:favoriteDetailPendingPatchRef.current.get(uid,id)||null,conflict:detailDraftStorageConflictsRef.current.has(draftConflictKey(uid,id)),refresh:detailDraftRefreshNeededRef.current.has(draftConflictKey(uid,id))}),
 };
}
`;
const require=createRequire(join(process.env.RUNNER_TEMP,'app511-guarded-draft-qa','package.json'));
const {chromium}=require('playwright-core');
const executablePath=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium'].find(existsSync);
assert(executablePath,'Chromium required');
const origin='https://soridraw-draft-qa.invalid';
const assets=new Map([['/','<!doctype html><html><body>Isolated draft QA</body></html>'],['/old.js',transpile(legacy.toString('utf8'))],['/new.js',transpile(src)],['/page.js',transpile(pageAdapter)]]);
const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
try{
 const ctx=await browser.newContext({serviceWorkers:'block'});
 await ctx.routeWebSocket('**/*',ws=>ws.close());
 await ctx.route('**/*',route=>{
  const request=route.request(),url=new URL(request.url());
  if(request.method()!=='GET'||url.origin!==origin||!assets.has(url.pathname))return route.abort();
  return route.fulfill({status:200,contentType:url.pathname==='/'?'text/html':'text/javascript',body:assets.get(url.pathname)});
 });
 const page=await ctx.newPage();
 await page.goto(origin+'/');
 // Exact APP377 module first, with normal synthetic pending work.
 await page.evaluate(async()=>{
  const old=await import('/old.js');
  await old.writeMusicNoteDetailDraft('owner-a','ordinary',1,{memo:'ordinary'});
  await old.writeMusicNoteDetailDraft('owner-a','protected',2,{memo:'before'});
 });
 await page.reload();
 await page.evaluate(async()=>{
  const next=await import('/new.js'),old=await import('/old.js');
  const check=(v,m)=>{if(!v)throw Error(m)};
  const uid='owner-a',g={lyrics:{korean:'new lyrics'},lyricGenerationHistoryV1:{a:'history'}};
  check((await next.readMusicNoteDetailDraft(uid,'ordinary')).updates.memo==='ordinary','legacy ordinary read');
  check(await next.writeMusicNoteDetailDraft(uid,'normal-new',1,{memo:'new'})==='stored','normal new write');
  check((await old.readMusicNoteDetailDraft(uid,'normal-new')).updates.memo==='new','old normal new read');
  const prior=await next.readMusicNoteDetailDraft(uid,'protected');
  check(await next.writeMusicNoteDetailDraft(uid,'protected',2,{...prior.updates,...g},'fp-1',prior)==='stored','atomic transition');
  check((await next.readMusicNoteDetailDraft(uid,'protected')).lyricExpectedFingerprint==='fp-1','protected write');
 });
 await page.reload();
 // Rollback: only APP377's actual storage module participates.
 await page.evaluate(async()=>{
  const old=await import('/old.js'),uid='owner-a';
  const check=(v,m)=>{if(!v)throw Error(m)};
  check(await old.readMusicNoteDetailDraft(uid,'protected')===null,'APP377 direct read invisible');
  check(!(await old.listMusicNoteDetailDrafts(uid)).some(x=>x.sourceId==='protected'),'APP377 enumeration invisible');
  await old.clearMusicNoteDetailDraft(uid,'protected');
  await old.writeMusicNoteDetailDraft(uid,'protected',3,{memo:'old app edit'});
  check((await old.readMusicNoteDetailDraft(uid,'protected')).updates.memo==='old app edit','APP377 still writable');
 });
 await page.reload();
 await page.evaluate(async()=>{
  const old=await import('/old.js'),next=await import('/new.js');
  const check=(v,m)=>{if(!v)throw Error(m)};
  const uid='owner-a',g={lyrics:{korean:'new lyrics'},lyricGenerationHistoryV1:{a:'history'}};
  const raw=async (mode,work)=>{
   const db=await new Promise((ok,no)=>{const r=indexedDB.open('soridraw_music_note_detail_draft_v1',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
   try{return await new Promise((ok,no)=>{let result;const t=db.transaction('drafts',mode),req=work(t.objectStore('drafts'));req.onsuccess=()=>{result=req.result};t.oncomplete=()=>ok(result);t.onabort=()=>no(t.error)})}finally{db.close()}
  };
  const collision=await next.readMusicNoteDetailDraft(uid,'protected');
  check(collision.storageConflict&&collision.updates.lyrics.korean==='new lyrics','re-forward retains guarded draft');
  check((await next.listMusicNoteDetailDrafts(uid)).find(x=>x.sourceId==='protected').storageConflict,'list collision fenced');
  await next.clearMusicNoteDetailDraft(uid,'protected',collision);
  check((await old.readMusicNoteDetailDraft(uid,'protected')).updates.memo==='old app edit','collision clear retains ordinary');
  check((await next.readMusicNoteDetailDraft(uid,'protected')).storageConflict,'collision clear retains protected');
  await old.clearMusicNoteDetailDraft(uid,'protected');
  const recover=await next.readMusicNoteDetailDraft(uid,'protected');
  check(!recover.storageConflict&&recover.updates.memo==='before','old clear never removed protected');
  check(await next.writeMusicNoteDetailDraft(uid,'protected',2,{...recover.updates,memo:'newer'},'fp-1',recover)==='stored','guard update');
  await next.clearMusicNoteDetailDraft(uid,'protected',recover);
  const newer=await next.readMusicNoteDetailDraft(uid,'protected');
  check(newer.updates.memo==='newer','stale clear cannot delete newer');
  // In-flight guarded settlement retains its exact patch plus a successor,
  // then rebase replaces only the known combined record after the ACK.
  check(await next.writeMusicNoteDetailDraft(uid,'protected',2,{...newer.updates,memo:'while saving'},'fp-1',newer)==='stored','combined inflight draft');
  const combined=await next.readMusicNoteDetailDraft(uid,'protected');
  check(combined.updates.lyrics.korean==='new lyrics'&&combined.updates.memo==='while saving','inflight crash retains both');
  check(await next.writeMusicNoteDetailDraft(uid,'protected',3,{memo:'while saving'},'fp-2',combined)==='stored','exact successor rebase');
  const successor=await next.readMusicNoteDetailDraft(uid,'protected');
  check(!successor.updates.lyrics&&successor.lyricExpectedFingerprint==='fp-2','no old lyric resend');
  await next.clearMusicNoteDetailDraft(uid,'protected',successor);
  check(await next.readMusicNoteDetailDraft(uid,'protected')===null,'exact clear');
  await old.writeMusicNoteDetailDraft(uid,'old-guard',3,{memo:'before'});
  let row=await old.readMusicNoteDetailDraft(uid,'old-guard');
  await raw('readwrite',s=>s.put({...row,updates:g,lyricExpectedFingerprint:'fp-legacy'}));
  check((await next.readMusicNoteDetailDraft(uid,'old-guard')).lyricExpectedFingerprint==='fp-legacy','legacy guarded transfer');
  check(await old.readMusicNoteDetailDraft(uid,'old-guard')===null,'migrated guarded row hidden');
  await old.writeMusicNoteDetailDraft(uid,'old-guard',4,{memo:'old replacement'});
  row=await old.readMusicNoteDetailDraft(uid,'old-guard');
  await raw('readwrite',s=>s.put({...row,updates:{lyrics:{korean:'other draft'}},lyricExpectedFingerprint:'fp-other'}));
  check((await next.listMusicNoteDetailDrafts(uid)).find(x=>x.sourceId==='old-guard').storageConflict,'competing guarded migration fenced');
  check(await old.readMusicNoteDetailDraft(uid,'old-guard')===null,'second guarded row hidden');
  const saved=await raw('readonly',s=>s.get(['guarded-lyric-v1',uid,'old-guard']));
  check(saved.draft.updates.lyrics.korean==='new lyrics'&&saved.conflicts[0].updates.lyrics.korean==='other draft','both records retained');
  check(!(await next.listMusicNoteDetailDrafts('owner-b')).length,'owner isolation');
  await old.writeMusicNoteDetailDraft(uid,'quota',1,{memo:'preserve'});
  const q=await old.readMusicNoteDetailDraft(uid,'quota');
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,...args){if(Array.isArray(value.key))throw new DOMException('synthetic failure','QuotaExceededError');return put.call(this,value,...args)};
  try{check(await next.writeMusicNoteDetailDraft(uid,'quota',1,{...q.updates,...g},'fp-q',q)==='unavailable','failed transfer reports unavailable')}finally{IDBObjectStore.prototype.put=put}
  check((await old.readMusicNoteDetailDraft(uid,'quota')).updates.memo==='preserve','failed transfer retains old record');
 });
 // Two real pages share the same origin/IndexedDB/Web Locks.
 const tabB=await ctx.newPage(); await tabB.goto(origin+'/');
 const uid='audit-owner';
 const a=await page.evaluate(async uid=>{
  const n=await import('/new.js'); await n.withMusicNoteDraftLock(uid,'ordinary',()=>n.writeMusicNoteDetailDraft(uid,'ordinary',1,{memo:'A'}));
  return n.readMusicNoteDetailDraft(uid,'ordinary');
 },uid);
 await tabB.evaluate(async ({uid,a})=>{
  const n=await import('/new.js'); const r=await n.withMusicNoteDraftLock(uid,'ordinary',()=>n.writeMusicNoteDetailDraft(uid,'ordinary',1,{memo:'B'},undefined,a));
  if(r!=='stored')throw Error('B ordinary admission failed');
 },{uid,a});
 const ordinary=await page.evaluate(async ({uid,a})=>{
  const n=await import('/new.js'); const cleared=await n.withMusicNoteDraftLock(uid,'ordinary',()=>n.clearMusicNoteDetailDraft(uid,'ordinary',a));
  return {cleared,row:await n.readMusicNoteDetailDraft(uid,'ordinary')};
 },{uid,a});
 assert.equal(ordinary.cleared,'stale');assert.equal(ordinary.row.updates.memo,'B');
 const ga=await page.evaluate(async uid=>{
  const n=await import('/new.js'); await n.withMusicNoteDraftLock(uid,'guard',()=>n.writeMusicNoteDetailDraft(uid,'guard',2,{lyrics:{korean:'A'}},'same-fp'));
  return n.readMusicNoteDetailDraft(uid,'guard');
 },uid);
 await tabB.evaluate(async ({uid,ga})=>{
  const n=await import('/new.js'); n.requireMusicNoteDraftStored(await n.withMusicNoteDraftLock(uid,'guard',()=>n.writeMusicNoteDetailDraft(uid,'guard',2,{lyrics:{korean:'B'}},'same-fp',ga)));
 },{uid,ga});
 const stale=await page.evaluate(async ({uid,ga})=>{
  const n=await import('/new.js');let calls=0;
  try{await n.withMusicNoteDraftLock(uid,'guard',async()=>{await n.requireCurrentMusicNoteDraft(uid,'guard',ga);calls++})}catch(e){if(!String(e).includes('draft-storage-conflict'))throw e}
  return {calls,row:await n.readMusicNoteDetailDraft(uid,'guard')};
 },{uid,ga});
 assert.equal(stale.calls,0);assert.equal(stale.row.updates.lyrics.korean,'B');
 await page.evaluate(async uid=>{
  const n=await import('/new.js');window.started=false;window.releaseSettlement=null;
  window.settlement=n.withMusicNoteDraftLock(uid,'guard',async()=>{
    const stored=await n.readMusicNoteDetailDraft(uid,'guard');
    await n.requireCurrentMusicNoteDraft(uid,'guard',stored);
    window.started=true;
    await new Promise(resolve=>{window.releaseSettlement=resolve});
    if(await n.clearMusicNoteDetailDraft(uid,'guard',stored)!=='cleared')throw Error('exact settle clear');
  });
 },uid);
 await page.waitForFunction(()=>window.started===true);
 await tabB.evaluate(async uid=>{
  const n=await import('/new.js');window.admitted=false;window.failed=false;
  window.admission=n.withMusicNoteDraftLock(uid,'guard',async()=>{
   const put=IDBObjectStore.prototype.put;
   IDBObjectStore.prototype.put=function(){throw new DOMException('synthetic quota','QuotaExceededError')};
   try{const result=await n.writeMusicNoteDetailDraft(uid,'guard',3,{memo:'unaccepted successor'},'new-fp');n.requireMusicNoteDraftStored(result);window.admitted=true}
   finally{IDBObjectStore.prototype.put=put}
  }).catch(e=>{if(!String(e).includes('draft-storage-unavailable'))throw e;window.failed=true});
 },uid);
 assert.equal(await tabB.evaluate(()=>window.admitted),false);
 // Song B must finish local admission before song A's simulated server ACK.
 const independent=await tabB.evaluate(async uid=>{
  const n=await import('/new.js');
  const result=await n.withMusicNoteDraftLock(uid,'other-song',()=>n.writeMusicNoteDetailDraft(uid,'other-song',1,{memo:'independent B'}));
  return {result,row:await n.readMusicNoteDetailDraft(uid,'other-song')};
 },uid);
 assert.equal(independent.result,'stored');assert.equal(independent.row.updates.memo,'independent B');
 await page.evaluate(async()=>{window.releaseSettlement();await window.settlement});
 const failed=await tabB.evaluate(async uid=>{
  await window.admission;const n=await import('/new.js');
  return {admitted:window.admitted,failed:window.failed,row:await n.readMusicNoteDetailDraft(uid,'guard')};
 },uid);
 assert.deepEqual(failed,{admitted:false,failed:true,row:null});
 const retry=await tabB.evaluate(async uid=>{
  const n=await import('/new.js');await n.withMusicNoteDraftLock(uid,'guard',async()=>n.requireMusicNoteDraftStored(await n.writeMusicNoteDetailDraft(uid,'guard',3,{memo:'retry'},'new-fp')));
  return n.readMusicNoteDetailDraft(uid,'guard');
 },uid);
 assert.equal(retry.updates.memo,'retry');
 const otherTabAck=await page.evaluate(async ({uid,retry})=>{
  const n=await import('/new.js');await n.withMusicNoteDraftLock(uid,'guard',()=>n.clearMusicNoteDetailDraft(uid,'guard',retry));
  return n.inspectMusicNoteDetailDraft(uid,'guard');
 },{uid,retry});
 assert.deepEqual(otherTabAck,{status:'ready',draft:null});
 const absent=await tabB.evaluate(async ({uid,retry})=>{
  const n=await import('/new.js');return n.withMusicNoteDraftLock(uid,'guard',()=>n.requireCurrentMusicNoteDraft(uid,'guard',retry));
 },{uid,retry});
 assert.equal(absent,null,'another tab cleanup is not a conflict or ACK');
 const aba=await page.evaluate(async uid=>{
  const n=await import('/new.js'),index=new n.MusicNoteSongWorkIndex();
  const put=async(id,patch)=>n.withMusicNoteDraftLock(uid,id,async()=>{
   const previous=index.get(uid,id);
   n.requireMusicNoteDraftStored(await n.writeMusicNoteDetailDraft(uid,id,1,{...previous?.updates,...patch},undefined,previous));
   index.set(uid,id,await n.readMusicNoteDetailDraft(uid,id));
  });
  await put('memo-a',{memo:'first A',prompt:'keep'});await put('memo-b',{memo:'B'});await put('memo-a',{memo:'second A'});
  return {a:await n.readMusicNoteDetailDraft(uid,'memo-a'),b:await n.readMusicNoteDetailDraft(uid,'memo-b'),ids:index.ids(uid)};
 },uid);
 assert.equal(aba.a.updates.memo,'second A');assert.equal(aba.a.updates.prompt,'keep');assert.equal(aba.b.updates.memo,'B');assert.deepEqual(aba.ids,['memo-a','memo-b']);
 console.log('SONG_SCOPED_ADMISSION_ABA_AND_ALREADY_ABSENT=PASS');
 // Run the same three reported scenarios through the real page callbacks.
 const owner='page-callback-qa';
 await page.evaluate(async uid=>{const {createPage}=await import('/page.js');window.qa=createPage(uid);},owner);
 await tabB.evaluate(async uid=>{const {createPage}=await import('/page.js');window.qa=createPage(uid);},owner);
 const abaPage=await page.evaluate(async uid=>{
  const n=await import('/new.js'),a=window.qa;
  await a.open('A');await a.queue('A',{musicNoteMemo:'first A',noteMemo:'first A'});
  await a.open('B');await a.queue('B',{musicNoteMemo:'first B',noteMemo:'first B'});
  await a.open('A');await a.queue('A',{musicNoteMemo:'second A',noteMemo:'second A'});
  return {a:await n.readMusicNoteDetailDraft(uid,'A'),b:await n.readMusicNoteDetailDraft(uid,'B'),state:a.stats('A')};
 },owner);
 assert.equal(abaPage.a.updates.musicNoteMemo,'second A');
 assert.equal(abaPage.b.updates.musicNoteMemo,'first B');
 assert.equal(abaPage.state.conflict,false);assert.equal(abaPage.state.canonicalCalls,0);
 // Both tabs recover the same exact pending row; B must not replay A's ACK.
 const loaded=await tabB.evaluate(async()=>{await window.qa.open('A');return window.qa.stats('A');});
 assert.equal(loaded.pending.updates.musicNoteMemo,'second A');assert.equal(loaded.exactReads,0);
 await page.evaluate(()=>window.qa.flush('manual','A'));
 const gone=await tabB.evaluate(async()=>{await window.qa.flush('manual','A');return window.qa.stats('A');});
 assert.equal(gone.canonicalCalls,0);assert.equal(gone.conflict,false);assert.equal(gone.pending,null);assert.equal(gone.refresh,true);
 const reopened=await tabB.evaluate(async()=>{
  const a=window.qa;await a.open('A',{uid:'page-callback-qa',id:'A',updatedAtMs:1,musicNoteMemo:'stale warm'});
  const state=a.stats('A');
  await a.queue('A',{musicNoteMemo:'third A',noteMemo:'third A'});
  return {state,next:a.stats('A')};
 });
 assert.equal(reopened.state.exactReads,1);assert.equal(reopened.state.selectedSong.musicNoteMemo,'second A');
 assert.equal(reopened.state.conflict,false);assert.equal(reopened.state.refresh,false);
 assert.equal(reopened.next.pending.updates.musicNoteMemo,'third A');
 // A blocked network settlement for B cannot delay either tab's local
 // admission of another song. Check the actual callbacks, not a duplicate.
 await page.evaluate(()=>{window.qa.delay('B');window.qa.delayed=window.qa.flush('manual','B');});
 await page.waitForFunction(()=>window.qa.stats('B').started===true);
 const c=await tabB.evaluate(async uid=>{
  const n=await import('/new.js'),a=window.qa;await a.open('C');await a.queue('C',{musicNoteMemo:'C saved while B waits',noteMemo:'C saved while B waits'});
  return {row:await n.readMusicNoteDetailDraft(uid,'C'),state:a.stats('C')};
 },owner);
 const d=await page.evaluate(async uid=>{
  const n=await import('/new.js'),a=window.qa;await a.open('D');await a.queue('D',{musicNoteMemo:'D same tab',noteMemo:'D same tab'});
  return {row:await n.readMusicNoteDetailDraft(uid,'D'),state:a.stats('D')};
 },owner);
 assert.equal(c.row.updates.musicNoteMemo,'C saved while B waits');assert.equal(c.state.canonicalCalls,0);
 assert.equal(d.row.updates.musicNoteMemo,'D same tab');assert.equal(d.state.started,true);
 await page.evaluate(async()=>{window.qa.release();await window.qa.delayed;});
 // Existing storage failure path must not admit a memory-only edit.
 const denied=await tabB.evaluate(async uid=>{
  const a=window.qa,n=await import('/new.js');await a.open('failure');
  const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){throw new DOMException('synthetic quota','QuotaExceededError')};
  let rejected=false;
  try{await a.queue('failure',{musicNoteMemo:'not accepted'})}catch(e){rejected=String(e).includes('draft-storage-unavailable')}finally{IDBObjectStore.prototype.put=put}
  return {rejected,state:a.stats('failure'),stored:await n.readMusicNoteDetailDraft(uid,'failure')};
 },owner);
 assert.equal(denied.rejected,true);assert.equal(denied.state.pending,null);assert.equal(denied.stored,null);assert.equal(denied.state.selectedSong.musicNoteMemo,'');
 // Canonical ACK followed by local journal cleanup failure: a DIFFERENT
 // tab and fresh JS instance must not replay the saved ordinary memo.
 const cleanup=await page.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='page-cleanup-qa',a=createPage(uid);
  await a.open('A');await a.queue('A',{musicNoteMemo:'saved A',noteMemo:'saved A'});
  const del=IDBObjectStore.prototype.delete;
  IDBObjectStore.prototype.delete=function(key){if(Array.isArray(key)&&key[0]==='detail-settlement-v1')throw new DOMException('synthetic cleanup error','QuotaExceededError');return del.call(this,key)};
  let rejected=false;
  try{await a.exit()}catch(e){rejected=String(e).includes('current detail draft still pending')||String(e).includes('draft-storage-conflict')}finally{IDBObjectStore.prototype.delete=del}
  a.external('A',{musicNoteMemo:'newer remote memo',noteMemo:'newer remote memo'});
  return {rejected,state:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
 });
 assert.equal(cleanup.rejected,true);assert.equal(cleanup.state.canonicalCalls,1);assert.equal(cleanup.local.draft,null);
 assert.equal(cleanup.local.settlement.state,'settled');assert.equal(cleanup.local.settlement.proof,'ack');
 assert.equal(cleanup.local.settlement.snapshot.updates.musicNoteMemo,'saved A');
 const otherCleanup=await tabB.evaluate(async()=>{
  const {createPage}=await import('/page.js'),old=await import('/old.js'),n=await import('/new.js'),uid='page-cleanup-qa',a=createPage(uid);
  await a.exit();
  return {state:a.stats('A'),canonical:a.canonical('A'),old:await old.readMusicNoteDetailDraft(uid,'A'),list:await n.listMusicNoteDetailDrafts(uid)};
 });
 assert.equal(otherCleanup.state.canonicalCalls,0);assert.equal(otherCleanup.canonical.musicNoteMemo,'newer remote memo');assert.equal(otherCleanup.old,null);assert.equal(otherCleanup.list.length,0);
 // Repeat for protected lyrics. The receipt is hidden even when DELETE
 // continues failing, yet an explicit fresh open must allow another edit.
 const lyric=await page.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='lyric-cleanup-qa',a=createPage(uid);
  await a.open('A');await a.queue('A',{lyrics:{korean:'saved lyric'}},JSON.stringify({korean:'initial'}));
  const del=IDBObjectStore.prototype.delete;
  IDBObjectStore.prototype.delete=function(key){if(Array.isArray(key)&&key[0]==='detail-settlement-v1')throw new DOMException('synthetic cleanup error','QuotaExceededError');return del.call(this,key)};
  try{await a.flush('manual','A')}finally{IDBObjectStore.prototype.delete=del}
  return {state:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
 });
 assert.equal(lyric.state.canonicalCalls,1);assert.equal(lyric.local.settlement.state,'settled');assert.equal(lyric.local.draft,null);
 await tabB.reload();
 const lyricReopen=await tabB.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='lyric-cleanup-qa',a=createPage(uid);
  const del=IDBObjectStore.prototype.delete;
  IDBObjectStore.prototype.delete=function(key){if(Array.isArray(key)&&key[0]==='detail-settlement-v1')throw new DOMException('synthetic cleanup error','QuotaExceededError');return del.call(this,key)};
  try{
    await a.open('A',{uid,id:'A',updatedAtMs:1,lyrics:{korean:'initial'}});
    const fresh=a.stats('A');
    await a.queue('A',{lyrics:{korean:'next lyric'}},JSON.stringify({korean:'saved lyric'}));
    return {fresh,next:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
  }finally{IDBObjectStore.prototype.delete=del}
 });
 assert.equal(lyricReopen.fresh.exactReads,1);assert.equal(lyricReopen.fresh.conflict,false);assert.equal(lyricReopen.fresh.refresh,false);
 assert.equal(lyricReopen.fresh.selectedSong.lyrics.korean,'saved lyric');assert.equal(lyricReopen.local.draft.updates.lyrics.korean,'next lyric');
 assert.equal(lyricReopen.next.canonicalCalls,0);
 // Receipt write fails AFTER canonical ACK: sending remains hidden and
 // cannot replay. Exact observed effect can resolve only on explicit open.
 const lostAck=await page.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='lost-ack-qa',a=createPage(uid);
  await a.open('A');await a.queue('A',{musicNoteMemo:'observed saved',noteMemo:'observed saved'});
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,...args){if(value?.key?.[0]==='detail-settlement-v1'&&value.state==='settled')throw new DOMException('synthetic ACK write error','QuotaExceededError');return put.call(this,value,...args)};
  try{await a.flush('manual','A')}finally{IDBObjectStore.prototype.put=put}
  return {state:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
 });
 assert.equal(lostAck.state.canonicalCalls,1);assert.equal(lostAck.local.settlement.state,'sending');assert.equal(lostAck.local.draft.storageConflict,true);
 const observed=await tabB.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='lost-ack-qa',a=createPage(uid);
  let held=false;try{await a.exit()}catch{held=true}
  await a.open('A',{uid,id:'A',updatedAtMs:1,musicNoteMemo:'old'});
  return {held,state:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
 });
 assert.equal(observed.held,true);assert.equal(observed.state.canonicalCalls,0);assert.equal(observed.state.exactReads,1);assert.equal(observed.state.selectedSong.musicNoteMemo,'observed saved');assert.equal(observed.state.conflict,false);assert.equal(observed.local.draft,null);
 console.log('ACTUAL_PAGE_CALLBACKS_FAILED_CLEANUP_NO_FALSE_SUCCESS_OR_REPLAY=PASS');
 console.log('DURABLE_SETTLEMENT_CROSS_TAB_RELOAD_LYRIC_REEDIT_AND_LOST_ACK=PASS');
 // Explicitly rejected canonical writes remain pending for the existing retry.
 const definitive=await page.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='definitive-rejection-qa',a=createPage(uid);
  await a.open('A');await a.queue('A',{musicNoteMemo:'retry preserved'});a.rejectNext();await a.flush('manual','A');
  const pending=await n.inspectMusicNoteDetailDraft(uid,'A');await a.flush('manual','A');
  return {pending,after:await n.inspectMusicNoteDetailDraft(uid,'A'),state:a.stats('A'),canonical:a.canonical('A')};
 });
 assert.equal(definitive.pending.draft.updates.musicNoteMemo,'retry preserved');assert.equal(definitive.pending.settlement,undefined);
 assert.equal(definitive.after.draft,null);assert.equal(definitive.state.canonicalCalls,2);assert.equal(definitive.canonical.musicNoteMemo,'retry preserved');
 // A pending local SDK overlay must never count as server proof of an unknown outcome.
 const overlay=await tabB.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='overlay-proof-qa',a=createPage(uid);
  await a.open('A');await a.queue('A',{musicNoteMemo:'overlay only'});
  const row=await n.readMusicNoteDetailDraft(uid,'A');await n.withMusicNoteDraftLock(uid,'A',()=>n.beginMusicNoteDraftSettlement(uid,'A',row,row.updates));
  a.external('A',{musicNoteMemo:'overlay only'});a.localOverlay(true);
  const fresh=createPage(uid);fresh.localOverlay(true);await fresh.open('A');
  return {state:fresh.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
 });
 assert.equal(overlay.local.settlement.state,'sending');assert.equal(overlay.state.refresh,true);assert.equal(overlay.state.canonicalCalls,0);
 console.log('DEFINITE_REJECTION_RETRY_AND_PENDING_OVERLAY_NOT_PROOF=PASS');
 // Public canonical edit still refreshes when ALL settled receipt writes fail.
 const publicAck=await page.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='public-ack-qa',a=createPage(uid);
  a.publicSong(true);await a.open('A');await a.queue('A',{lyrics:{korean:'public updated'}},JSON.stringify({korean:'initial'}));
  const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(v,...args){if(v?.key?.[0]==='detail-settlement-v1'&&v.state==='settled')throw new DOMException('ACK unavailable','QuotaExceededError');return put.call(this,v,...args)};
  try{await a.flush('manual','A')}finally{IDBObjectStore.prototype.put=put}
  return {state:a.stats('A'),publication:a.publicSnapshot('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
 });
 assert.equal(publicAck.state.canonicalCalls,1);assert.equal(publicAck.state.publicationCalls,1);assert.equal(publicAck.publication.lyrics.korean,'public updated');assert.equal(publicAck.local.settlement.state,'sending');assert.equal(publicAck.local.settlement.publicationStage,'done');
 // Reopen with the exact successful projection ACK but failed canonical receipt.
 const publicAckRecovered=await tabB.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='public-ack-qa',a=createPage(uid);a.publicSong(true);a.cachedPublic(false);
  await a.open('A');return {state:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
 });
 assert.equal(publicAckRecovered.state.canonicalCalls,0);assert.equal(publicAckRecovered.state.publicationCalls,0);assert.equal(publicAckRecovered.state.publicationReads,0);assert.equal(publicAckRecovered.local.settlement,undefined);
 // If publication itself did not finish, reopen refreshes current canonical,
 // without repeating the original Firestore save.
 const missed=await page.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='public-missed-qa',a=createPage(uid);
  a.publicSong(true);a.publicationFail(true);await a.open('A');await a.queue('A',{lyrics:{korean:'public recovered'}},JSON.stringify({korean:'initial'}));
  const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(v,...args){if(v?.key?.[0]==='detail-settlement-v1'&&v.state==='settled')throw new DOMException('ACK unavailable','QuotaExceededError');return put.call(this,v,...args)};
  try{await a.flush('manual','A')}finally{IDBObjectStore.prototype.put=put}
  return {state:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
 });
 assert.equal(missed.state.canonicalCalls,1);assert.equal(missed.state.publicationCalls,0);assert.equal(missed.local.settlement.publicationPending,true);
 await tabB.reload();
 const publicRecovered=await tabB.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='public-missed-qa',a=createPage(uid);a.publicSong(true);a.cachedPublic(false);
  await a.open('A',{uid,id:'A',updatedAtMs:1,lyrics:{korean:'initial'}});
  return {state:a.stats('A'),publication:a.publicSnapshot('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
 });
 assert.equal(publicRecovered.state.canonicalCalls,0);assert.equal(publicRecovered.state.publicationCalls,1);assert.equal(publicRecovered.state.publicationReads,1);assert.equal(publicRecovered.publication.lyrics.korean,'public recovered');assert.equal(publicRecovered.local.settlement,undefined);
 // Durable rejection recorded independently of restoring the active row.
 // Test both an aborted restore (delete) and unavailable journal+draft puts.
 for(const mode of ['delete','put']){
  const uid='rejected-restore-'+mode;
  const rejected=await page.evaluate(async ({uid,mode})=>{
   const {createPage}=await import('/page.js'),n=await import('/new.js'),a=createPage(uid);
   await a.open('A');await a.queue('A',{musicNoteMemo:'retry after recovery'});a.rejectNext();
   const put=IDBObjectStore.prototype.put,del=IDBObjectStore.prototype.delete;
   IDBObjectStore.prototype.put=function(v,...args){if(mode==='put'&&(v?.state==='rejected'||v?.key===uid+':A'))throw new DOMException('restore unavailable','QuotaExceededError');return put.call(this,v,...args)};
   IDBObjectStore.prototype.delete=function(k){if(mode==='delete'&&Array.isArray(k)&&k[0]==='detail-settlement-v1')throw new DOMException('restore delete unavailable','QuotaExceededError');return del.call(this,k)};
   try{await a.flush('manual','A')}finally{IDBObjectStore.prototype.put=put;IDBObjectStore.prototype.delete=del}
   return {state:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
  },{uid,mode});
  assert.equal(rejected.state.canonicalCalls,1);assert.equal(rejected.local.settlement.state,'rejected');assert.equal(rejected.local.draft.storageConflict,true);
  await tabB.reload();
  const resumed=await tabB.evaluate(async uid=>{
   const {createPage}=await import('/page.js'),n=await import('/new.js'),a=createPage(uid);await a.open('A');
   const before=a.stats('A');const local=await n.inspectMusicNoteDetailDraft(uid,'A');await a.flush('manual','A');
   return {before,local,after:a.stats('A'),canonical:a.canonical('A')};
  },uid);
  assert.equal(resumed.before.canonicalCalls,0);assert.equal(resumed.before.conflict,false);assert.equal(resumed.before.refresh,false);assert.equal(resumed.local.draft.updates.musicNoteMemo,'retry after recovery');assert.equal(resumed.local.settlement,undefined);assert.equal(resumed.after.canonicalCalls,1);assert.equal(resumed.canonical.musicNoteMemo,'retry after recovery');
 }
 // State read failure must leave the projection pending, not certify stale private.
 const stalePrivate=await page.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='stale-private-qa',a=createPage(uid);
  a.publicSong(true);a.cachedPublic(false);a.publicationReadFail(true);await a.open('A');await a.queue('A',{lyrics:{korean:'fresh public'}},JSON.stringify({korean:'initial'}));
  await a.flush('manual','A');return {state:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
 });
 assert.equal(stalePrivate.state.publicationCalls,0);assert.equal(stalePrivate.local.settlement.publicationPending,true);
 const freshPublic=await tabB.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='stale-private-qa',a=createPage(uid);a.publicSong(true);a.cachedPublic(false);
  await a.open('A');return {state:a.stats('A'),public:a.publicSnapshot('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
 });
 assert.equal(freshPublic.state.publicationCalls,1);assert.equal(freshPublic.public.lyrics.korean,'fresh public');assert.equal(freshPublic.local.settlement,undefined);
 // All receipt writes fail after the POST, so the exact backup ACK must
 // survive and no POST may recur in a fresh JS instance.
 const fallback=await page.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='projection-fallback-qa',a=createPage(uid);a.publicSong(true);
  await a.open('A');await a.queue('A',{lyrics:{korean:'backup ack'}},JSON.stringify({korean:'initial'}));
  const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(v,...args){if(v?.key?.[0]==='detail-settlement-v1'&&(v.state==='settled'||v.publicationStage==='done'))throw new DOMException('receipt unavailable','QuotaExceededError');return put.call(this,v,...args)};
  try{await a.flush('manual','A')}finally{IDBObjectStore.prototype.put=put}
  return {state:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
 });
 assert.equal(fallback.state.publicationCalls,1);assert.equal(fallback.local.settlement.publicationStage,'done');
 await tabB.reload();
 const fallbackRecovered=await tabB.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='projection-fallback-qa',a=createPage(uid);a.publicSong(true);
  await a.open('A');return {state:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
 });
 assert.equal(fallbackRecovered.state.publicationCalls,0);assert.equal(fallbackRecovered.local.settlement,undefined);
 // A definite pre-mutation rejection clears only the projection start marker.
 const deniedProjection=await page.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='projection-denied-qa',a=createPage(uid);
  a.publicSong(true);a.publicationRejected(true);await a.open('A');await a.queue('A',{lyrics:{korean:'permission retry'}},JSON.stringify({korean:'initial'}));await a.flush('manual','A');
  return {state:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A'),canonical:a.canonical('A'),public:a.publicSnapshot('A')};
 });
 assert.equal(deniedProjection.state.canonicalCalls,1);assert.equal(deniedProjection.state.publicationCalls,1);assert.equal(deniedProjection.canonical.lyrics.korean,'permission retry');assert.equal(deniedProjection.public,null);
 assert.equal(deniedProjection.local.settlement.publicationPending,true);assert.equal(deniedProjection.local.settlement.publicationStage,undefined);
 await tabB.reload();
 const resumedProjection=await tabB.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='projection-denied-qa',a=createPage(uid);a.publicSong(true);await a.open('A');
  return {state:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A'),public:a.publicSnapshot('A')};
 });
 assert.equal(resumedProjection.state.canonicalCalls,0);assert.equal(resumedProjection.state.publicationCalls,1);assert.equal(resumedProjection.public.lyrics.korean,'permission retry');assert.equal(resumedProjection.local.settlement,undefined);
 console.log('DEFINITE_PUBLICATION_REJECTION_REOPENS_ONLY_PROJECTION=PASS');
 const becamePrivate=await page.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='projection-private-race-qa',a=createPage(uid);
  a.publicSong(true);a.privateBeforeProjection(true);await a.open('A');await a.queue('A',{lyrics:{korean:'private stays private'}},JSON.stringify({korean:'initial'}));await a.flush('manual','A');
  return {state:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A'),canonical:a.canonical('A'),public:a.publicSnapshot('A')};
 });
 assert.equal(becamePrivate.state.canonicalCalls,1);assert.equal(becamePrivate.state.publicationCalls,1);assert.equal(becamePrivate.canonical.lyrics.korean,'private stays private');assert.equal(becamePrivate.public,null);assert.equal(becamePrivate.local.settlement,undefined);
 console.log('PUBLIC_TO_PRIVATE_DURING_CONTENT_SETTLEMENT=PASS');
 // A lost response leaves the durable started marker. Reopening resumes
 // only the content-only endpoint, never the canonical original mutation.
 const unknown=await page.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='projection-unknown-qa',a=createPage(uid);a.publicSong(true);a.publicationUnknown(true);
  await a.open('A');await a.queue('A',{lyrics:{korean:'unknown ack'}},JSON.stringify({korean:'initial'}));await a.flush('manual','A');
  return {state:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
 });
 assert.equal(unknown.state.publicationCalls,1);assert.equal(unknown.local.settlement.publicationStage,'started');
 await tabB.reload();
 const heldProjection=await tabB.evaluate(async()=>{
  const {createPage}=await import('/page.js'),n=await import('/new.js'),uid='projection-unknown-qa',a=createPage(uid);a.publicSong(true);
  await a.open('A');return {state:a.stats('A'),local:await n.inspectMusicNoteDetailDraft(uid,'A')};
 });
 assert.equal(heldProjection.state.canonicalCalls,0);assert.equal(heldProjection.state.publicationCalls,1);assert.equal(heldProjection.state.publicationReads,0);assert.equal(heldProjection.local.settlement,undefined);
 console.log('FRESH_PUBLICATION_STATE_AND_DURABLE_NO_DUPLICATE_POST=PASS');
 console.log('PUBLICATION_ACK_FAILURE_AND_DURABLE_REJECTION_RESTORE=PASS');
 console.log('ACTUAL_PAGE_CALLBACKS_ABA_OTHER_TAB_REOPEN_AND_OTHER_SONG_ADMISSION=PASS; SYNTHETIC_CANONICAL_AND_UI_ADAPTER; REAL_INDEXEDDB');
 console.log('TWO_TAB_EXACT_ACK_STALE_GUARDED_SETTLEMENT_AND_UNAVAILABLE_ADMISSION=PASS');
 console.log('APP377_GUARDED_DRAFT_ROLLBACK_CHROMIUM=PASS; REAL_INDEXEDDB; EXACT_OLD_MODULE; NO_USER_DATA_OR_LIVE_NETWORK');
} finally {await browser.close()}
