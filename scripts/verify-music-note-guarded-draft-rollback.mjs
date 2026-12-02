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
// Integration guard: both settlement paths must hold a conflict before mutation.
const single=pageSource.slice(pageSource.indexOf('const flushFavoriteDetailPendingPatch = async'),pageSource.indexOf('const scheduleFavoriteDetailFlush'));
assert(single.indexOf('stored?.storageConflict')>=0 && single.indexOf('stored?.storageConflict')<single.indexOf('await updateFavorite('));
const all=pageSource.slice(pageSource.indexOf('const flushAllMusicNoteLocalChangesForPageExit'),pageSource.indexOf('// Stage414:'));
assert(all.indexOf('draft.storageConflict')>=0 && all.indexOf('draft.storageConflict')<all.indexOf('await updateFavorite('));
assert.match(pageSource,/clearMusicNoteDetailDraft\(uid, draft.sourceId, draft\)/);
assert.match(pageSource,/storedDraft: recovered/);
assert.match(pageSource,/persisted\?\.storageConflict/);
assert.match(pageSource,/updates: mergeMusicNoteDetailPatch\(guardedInFlight.updates, updates\)/);
assert.match(pageSource,/pending.storedDraft\?\.updates \|\| updates/);
assert.match(pageSource,/storedDraft: undefined,\s*baseVersion: committedVersion/);
const require=createRequire(join(process.env.RUNNER_TEMP,'app511-guarded-draft-qa','package.json'));
const {chromium}=require('playwright-core');
const executablePath=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium'].find(existsSync);
assert(executablePath,'Chromium required');
const origin='https://soridraw-draft-qa.invalid';
const assets=new Map([['/','<!doctype html><html><body>Isolated draft QA</body></html>'],['/old.js',transpile(legacy.toString('utf8'))],['/new.js',transpile(src)]]);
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
 console.log('APP377_GUARDED_DRAFT_ROLLBACK_CHROMIUM=PASS; REAL_INDEXEDDB; EXACT_OLD_MODULE; NO_USER_DATA_OR_LIVE_NETWORK');
} finally {await browser.close()}
