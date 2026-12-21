// PR1508 dedicated Git journal, source-only. Reuses APP738's append-only
// unique-child/non-force/ack design; NEVER uses the Hosting journal ref.
// No live workflow, automatic bootstrap, unlock, force-push or credential mint.
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {isDeepStrictEqual} from 'node:util';
const REF='refs/heads/journal/pr1508-auth-counter';
const REPO='andrawing1212/soridraw-music';
const SHA=/^[a-f0-9]{40}$/;
const gitTransports=new WeakSet(),remoteJournals=new WeakSet(),simulationJournals=new WeakSet();
export const isCounterRemoteJournal=value=>remoteJournals.has(value);
export const isCounterSimulationJournal=value=>simulationJournals.has(value);
// Exact expected old ref on the wire. Despite Git's option name this permits
// only a direct child, never a rewind, recreation or unrelated replacement.
export function appendCounterGitChild(git,expected,state,auth){
 assert.ok(SHA.test(expected),'JOURNAL_PARENT_INVALID');
 const tree=git(['rev-parse',expected+'^{tree}']);
 const next=git(['-c','user.name=PR1508 journal','-c','user.email=pr1508@invalid.local','commit-tree',tree,'-p',expected],JSON.stringify(state)+'\n');
 assert.ok(SHA.test(next)&&next!==expected&&git(['rev-list','--parents','-n','1',next])===next+' '+expected,'JOURNAL_CHILD_INVALID');
 git(['push','--porcelain','--force-with-lease='+REF+':'+expected,'origin',next+':'+REF],undefined,auth);
 return next;
}
const ident=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(v);
const attempt=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{8,100}$/.test(v);
const copy=v=>JSON.parse(JSON.stringify(v));
const same=(a,b)=>isDeepStrictEqual(a,b);
const int=n=>Number.isSafeInteger(n)&&n>=0;
function valid(r){
 assert.ok(r&&SHA.test(r.sha)&&r.state?.schema===1&&r.state?.purpose==='PR1508_AUTH_COUNTER'&&['idle','owned'].includes(r.state.phase)&&Object.hasOwn(r.state,'journal'),'JOURNAL_STATE_INVALID');
 if(r.state.phase==='owned')assert.ok(ident(r.state.owner)&&attempt(r.state.attemptId),'JOURNAL_OWNER_INVALID');
 if(r.state.journal!==null)assert.ok(r.state.journal.version===1&&attempt(r.state.journal.attemptId)&&Array.isArray(r.state.journal.history)&&Object.hasOwn(r.state.journal,'pending'),'EXECUTOR_JOURNAL_INVALID');
 if(r.state.phase==='owned'&&r.state.journal)assert.equal(r.state.attemptId,r.state.journal.attemptId,'ATTEMPT_DRIFT');
 return r;
}
export function initialCounterJournalState(){return {schema:1,purpose:'PR1508_AUTH_COUNTER',phase:'idle',journal:null};}
// Exact fixed remote/ref, no arbitrary URL or caller-selected ref. The
// repository-scoped push credential may be supplied only by a trusted launcher
// after separate approval. All Git errors are redacted. No bootstrapping.
export function createCounterGitTransport({cwd,pushToken}){
 assert.ok(typeof cwd==='string'&&cwd&&typeof pushToken==='string'&&pushToken.length>=20,'GIT_JOURNAL_CREDENTIAL_REQUIRED');
 const git=(args,input,env=process.env)=>{
  try{return execFileSync('git',args,{cwd,input,encoding:'utf8',timeout:20000,stdio:[input===undefined?'ignore':'pipe','pipe','pipe'],env}).trim();}
  catch{throw Error('GIT_JOURNAL_OPERATION_UNCERTAIN');}
 };
 for(const args of [['remote','get-url','origin'],['remote','get-url','--push','origin']]){
  assert.ok(['https://github.com/'+REPO,'https://github.com/'+REPO+'.git'].includes(git(args)),'GIT_JOURNAL_ORIGIN');
 }
 const header='AUTHORIZATION: basic '+Buffer.from('x-access-token:'+pushToken).toString('base64');
 const auth={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_COUNT:'2',GIT_CONFIG_KEY_0:'http.https://github.com/.extraheader',GIT_CONFIG_VALUE_0:'',GIT_CONFIG_KEY_1:'http.https://github.com/.extraheader',GIT_CONFIG_VALUE_1:header};
 const read=()=>{
  const l=git(['ls-remote','--exit-code','origin',REF],undefined,auth).split(/\s+/);
  assert.ok(l.length===2&&SHA.test(l[0])&&l[1]===REF,'JOURNAL_REF_INVALID');
  git(['fetch','--no-tags','origin',l[0]],undefined,auth);
  assert.equal(git(['rev-parse',l[0]+'^{tree}']),'4b825dc642cb6eb9a060e54bf8d69288fbee4904','JOURNAL_TREE_NOT_EMPTY');
  return valid({sha:l[0],state:JSON.parse(git(['show','-s','--format=%B',l[0]]))});
 };
 const transport=Object.freeze({read,compareAppend(expected,state){
  assert.ok(SHA.test(expected)&&read().sha===expected,'JOURNAL_PARENT_DRIFT');
  const next=appendCounterGitChild(git,expected,state,auth);
  const ack=read();assert.ok(ack.sha===next&&same(ack.state,state),'JOURNAL_ACK_UNVERIFIED');
  return next;
 }});
 gitTransports.add(transport);return transport;
}
// Persistent owner record is acquired by CAS BEFORE the executor can read DBs.
// Every executor save is CAS + read-back. A failed operation never releases
// ownership in finally. Unknown outcome survives Actions runner disappearance.
// The public production constructor checks identity, before reading any
// properties of the supplied transport. Wrappers, proxies and unknown
// transports cannot be registered as either kind of journal.
export function createCounterPersistentJournal({transport,expectedJournalSha,clock=Date.now}){
 assert.ok(gitTransports.has(transport),'UNREGISTERED_GIT_TRANSPORT');
 const journal=buildCounterJournal(transport,expectedJournalSha,clock);
 remoteJournals.add(journal);return journal;
}
// The simulation constructor owns the entire store. No transport, callback,
// initial state or credential can be injected into its read/append path.
// Test fault controls take only bounded primitive values, never functions.
export function createCounterSimulationStore(){
 assert.equal(arguments.length,0,'SIMULATION_STORE_NO_ARGUMENTS');
 let record={sha:'a'.repeat(40),state:initialCounterJournalState()};
 let appends=0,failAt=0,pendingReads=0,loseAt=0;
 const faultCount=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000;
 const transport=Object.freeze({
  read(){
   if(record.state.journal?.pending&&++pendingReads===loseAt)
    record={sha:createHash('sha1').update(record.sha+':lost-owner').digest('hex'),state:{...record.state,owner:'other-owner'}};
   return copy(record);
  },
  compareAppend(parent,state){
   assert.equal(parent,record.sha,'CAS_CONFLICT');
   record={sha:createHash('sha1').update(JSON.stringify([parent,state])).digest('hex'),state:copy(state)};
   if(++appends===failAt)throw Error('ACK_LOST');
   return record.sha;
  }
 });
 return Object.freeze({
  journal(expectedJournalSha,clock=Date.now){
   const journal=buildCounterJournal(transport,expectedJournalSha,clock);
   simulationJournals.add(journal);return journal;
  },
  peek(){return copy(record);},
  failAppendAt(n){assert.ok(faultCount(n),'SIMULATION_FAULT_COUNT');failAt=n;},
  loseOwnerOnPendingRead(n){assert.ok(faultCount(n),'SIMULATION_FAULT_COUNT');loseAt=n;}
 });
}
// Shared coordinator is private; only the two distinct constructors above
// can brand its results. Neither exposes the other's persistence path.
function buildCounterJournal(transport,expectedJournalSha,clock){
 assert.ok(typeof expectedJournalSha==='string'&&SHA.test(expectedJournalSha)&&typeof clock==='function','APPROVED_JOURNAL_PIN_REQUIRED');
 const read=async()=>valid(await transport.read());
 async function append(parent,state){
  const proposed=copy({...state,nonce:randomUUID()});
  const sha=await transport.compareAppend(parent,proposed);
  const ack=await read();
  assert.ok(SHA.test(sha)&&sha!==parent&&ack.sha===sha&&same(ack.state,proposed),'JOURNAL_ACK_UNVERIFIED');
  return ack;
 }
 const journal=Object.freeze({
  async withJournal({attemptId},fn){
   assert.ok(attempt(attemptId)&&typeof fn==='function','ATTEMPT_REQUIRED');
   const start=await read();
   assert.equal(start.sha,expectedJournalSha,'APPROVED_JOURNAL_DRIFT');
   assert.equal(start.state.phase,'idle','PERSISTENT_OWNER_TAKEOVER_REQUIRED');
   assert.ok(!start.state.journal||start.state.journal.attemptId===attemptId,'ATTEMPT_DRIFT');
   const owner=randomUUID();
   let owned=await append(start.sha,{...start.state,phase:'owned',owner,attemptId});
   let fault=false;
   const check=async()=>{
    const r=await read();
    assert.ok(r.sha===owned.sha&&r.state.phase==='owned'&&r.state.owner===owner&&same(r.state,owned.state),'JOURNAL_OWNERSHIP_LOST');
   };
   const load=async()=>{await check();return copy(owned.state.journal);};
   const save=async value=>{
    try{
     assert.ok(!fault&&value?.attemptId===attemptId,'JOURNAL_SAVE_INVALID');
     await check();owned=await append(owned.sha,{...owned.state,journal:copy(value)});
    }catch(e){fault=true;throw e;}
   };
   const result=await fn(load,save);
   assert.ok(!fault,'JOURNAL_SAVE_UNCERTAIN');
   await check();
   const {owner:unused,...rest}=owned.state;
   await append(owned.sha,{...rest,phase:'idle'});
   return result;
  },
  // Remote takeover requires external proof of previous runner termination,
  // request drain and exclusive writer/deploy fence. Never clears pending.
  // A crashed-before-dispatch owner without a journal cannot be reused for
  // forward: persist a recovery-only tombstone requiring a new reviewed plan.
  async takeover({attemptId,authorize,verifyTakeover}){
   assert.ok(attempt(attemptId)&&typeof authorize==='function'&&typeof verifyTakeover==='function','TAKEOVER_AUTH_REQUIRED');
   const start=await read();
   assert.equal(start.sha,expectedJournalSha,'APPROVED_JOURNAL_DRIFT');
   assert.equal(start.state.phase,'owned','NO_PERSISTENT_OWNER');
   assert.equal(start.state.attemptId,attemptId,'ATTEMPT_DRIFT');
   const owner=start.state.owner,pending=start.state.journal?.pending??null,stepId=pending?.stepId??null;
   const scope={attemptId,owner,stepId,journalSha:start.sha,action:'takeover-pr1508-git-journal'};
   assert.equal(await authorize(Object.freeze({...scope})),true,'TAKEOVER_NOT_AUTHORIZED');
   const proof=await verifyTakeover(Object.freeze({...scope}));
   const fresh=()=>{
    const now=clock();
    return proof?.attemptId===attemptId&&proof.owner===owner&&proof.stepId===stepId&&proof.journalSha===start.sha&&proof.previousExecutorTerminated===true&&proof.requestDrained===true&&proof.exclusiveMigrationWindowConfirmed===true&&ident(proof.evidenceId)&&ident(proof.fenceId)&&int(proof.asOf)&&proof.asOf<=now&&now-proof.asOf<=300000&&int(proof.fenceValidUntil)&&proof.fenceValidUntil>=now;
   };
   assert.ok(fresh(),'TAKEOVER_EVIDENCE_REQUIRED');
   assert.equal((await read()).sha,start.sha,'JOURNAL_OWNERSHIP_DRIFT');
   assert.ok(fresh(),'TAKEOVER_FENCE_EXPIRED');
   const receipt={...scope,evidenceId:proof.evidenceId,fenceId:proof.fenceId,asOf:proof.asOf,fenceValidUntil:proof.fenceValidUntil,previousExecutorTerminated:true,requestDrained:true,exclusiveMigrationWindowConfirmed:true,takenOverAt:clock()};
   const j=start.state.journal;
   const journal=j?{...j,mode:'recovery-only',history:[...j.history,receipt]}:{version:1,attemptId,mode:'recovery-only',firstStartedAt:null,initialRows:{},expected:{},history:[receipt],pending:null};
   const {owner:unused,...rest}=start.state;
   const ack=await append(start.sha,{...rest,phase:'idle',journal});
   return {sha:ack.sha,receipt,pendingRetained:pending!==null};
  }
 });
 return journal;
}
