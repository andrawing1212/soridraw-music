import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import vm from 'node:vm';
import {runOwned075Signal511} from './app511-owned-075-signal.mjs';
// Same existing receiver source, compiled locally; SQLite emulates its
// RTDB transaction contract. No Firebase SDK/network or live credentials.
const require=createRequire(import.meta.url);
const ts=createRequire(process.env.APP511_RUNTIME_TOOLS)('typescript');
const source=readFileSync(new URL('../functions/src/exploreLikePublicRelease416.ts',import.meta.url),'utf8');
const mod={exports:{}};
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,require,Buffer,JSON,Object,Array,Number,Set,Map,Error,Date},{timeout:2500});
const publish=mod.exports.publishPublicLikeRelease416;
const hash=s=>createHash('sha256').update(s).digest('hex');
const dir=mkdtempSync(join(tmpdir(),'app511-075-signal-'));
const file=join(dir,'journal.sqlite');
let db;
const open=()=>{db=new DatabaseSync(file);db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS kv(key TEXT PRIMARY KEY,value TEXT NOT NULL)');};
const get=key=>{const r=db.prepare('SELECT value FROM kv WHERE key=?').get(key);return r?JSON.parse(r.value):undefined;};
const put=(key,value)=>db.prepare('INSERT INTO kv VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(value));
const storage={get:async k=>get(k),put:async(k,v)=>put(k,v)};
const receiverDB={ref:path=>({transaction:async update=>{
 db.exec('BEGIN IMMEDIATE');
 try{
  const old=get(path)??null,next=update(old);
  if(next!==undefined){put(path,next);put('writes:'+path,(get('writes:'+path)??0)+1);}
  db.exec('COMMIT');return {committed:next!==undefined,snapshot:{val:()=>next===undefined?old:next}};
 }catch(e){db.exec('ROLLBACK');throw e;}
}})};
const now=1700080500000,owner='d'.repeat(64),secret='synthetic-fixture-secret-only-not-a-live-credential';
const grant={kind:'global-like-user-wave075',owner,attempt:'00000000-0000-4000-8000-000000000511',planDigest:'a'.repeat(64),fenceId:'b'.repeat(64),cutoff:1000,from:[0,''],rows:[[101,'C']],signalWindowId:'00000000-0000-4000-8000-000000000512',signalDeadline:now-1000};
const identity=hash(JSON.stringify([grant.attempt,grant.planDigest,grant.fenceId,owner,grant.cutoff,grant.from,grant.rows]));
const projection=[{trackId:'song',ownerUid:'owner',likeCount:2}];
const body=JSON.stringify({card:{id:'song',likeCount:2}});
let r2=body,allow=true,lose=true,wrong=false,calls=0;
const bucket={get:async key=>{assert.equal(key,'fixture-card');return {text:async()=>r2};}};
const receiver={kind:'stage416-public-release',endpoint:'https://fixture.cloudfunctions.net/publicLikeRelease416Candidate',secret,http:async(url,init)=>{
 assert.equal(url,receiver.endpoint);calls++;
 const data=await publish(receiverDB,init.body,init.headers['X-Soridraw-416-Public-Release-Signature'],secret,JSON.parse(init.body).signedAtMs,'fixture-marker','fixture-signal');
 if(lose){lose=false;throw Error('lost receiver ACK');}
 return {ok:true,json:async()=>({ok:true,data:wrong?{...data,windowId:'wrong'}:data})};
}};
const run=(g=grant,t=now)=>runOwned075Signal511({storage,owner,grant:g,authority:{assertHeld:async()=>allow},cache:bucket,shared:bucket,receiver,now:t});
try{
 open();
 put('app511-owned-user-wave075',{identity,phase:'D1_SETTLED_PROJECTION_PENDING',projection});
 put('app511-owned-075-projection',{identity,projectionDigest:hash(JSON.stringify(projection)),phase:'R2_VERIFIED_SIGNAL_PENDING',effects:[{bucket:'shared',key:'fixture-card',digest:hash(body)}]});
 allow=false;await assert.rejects(run(),/AUTHORITY/);allow=true;
 r2='drift';await assert.rejects(run(),/R2_DRIFT/);r2=body;assert.equal(calls,0);
 await assert.rejects(run(grant,grant.signalDeadline+180000),/EXPIRED_WINDOW/);assert.equal(calls,0);
 await assert.rejects(run(),/lost receiver ACK/);
 assert.equal(get('app511-owned-075-signal').phase,'SIGNAL_INTENT');
 assert.equal(get('fixture-marker').status,'PUBLISHED');
 assert.equal(get('writes:fixture-marker'),2);assert.equal(get('writes:fixture-signal'),1);
 assert.equal(get('fixture-signal').rows[0].trackId,'song');
 db.close();open();
 await assert.rejects(run({...grant,signalWindowId:'00000000-0000-4000-8000-000000000513'}),/JOURNAL_DRIFT/);
 wrong=true;await assert.rejects(run(),/RECEIPT/);wrong=false;
 assert.equal(get('writes:fixture-signal'),1);assert.equal(get('writes:fixture-marker'),2);
 const result=await run();assert.equal(result.phase,'SIGNAL_VERIFIED');assert.equal(result.fullHandoff,false);assert.match(result.effect,/^[a-f0-9]{64}$/);
 assert.equal(get('app511-owned-075-signal').receiptStatus,'DUPLICATE');
 db.close();open();assert.deepEqual(await run(),result);
 assert.equal(calls,3);assert.equal(get('writes:fixture-signal'),1);assert.equal(get('writes:fixture-marker'),2);
 r2='later drift';await assert.rejects(run(),/R2_DRIFT/);
 console.log('APP511_075_STAGE416_RECEIVER_ACK_RECOVERY=PASS; SIGNAL_WRITES=1; RETRY_WRITES=0; FULL_HANDOFF=false; LIVE_RECEIVER=UNVERIFIED');
}finally{db?.close();rmSync(dir,{recursive:true,force:true});}
