// Two audit findings only: mock D1 and actual local bare Git CAS.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCounterPersistentJournal,initialCounterJournalState,appendCounterGitChild} from './lib/auth-counter-git-journal-20261201.mjs';
import {executeCounterStep,reconcilePendingCounterStep} from './lib/auth-counter-executor-20261201.mjs';
import {createCounterTable,createCounterIndex} from './lib/auth-counter-layout-migration-20261201.mjs';
const P='preview-rate',C='canonical',R='rowid',W='without-rowid',attemptId='fixture-remote';
const clone=v=>JSON.parse(JSON.stringify(v));
const hash=v=>createHash('sha1').update(JSON.stringify(v)).digest('hex');
let tick=1700000000000;const clock=()=>++tick;
function fixture(mode='normal'){
 let remote={sha:'a'.repeat(40),state:initialCounterJournalState()},writes=0,appends=0,failAppendAt=0,readsAfterPending=0;
 const layouts={[P]:R,[C]:R};
 const transport={read:async()=>{if(remote.state.journal?.pending){readsAfterPending++;if(mode==='lost-owner'&&readsAfterPending===2)remote={sha:'b'.repeat(40),state:{...remote.state,owner:'other-owner'}};}return clone(remote);},compareAppend:async(parent,state)=>{
  assert.equal(parent,remote.sha,'CAS_CONFLICT');
  appends++;remote={sha:hash([parent,state]),state:clone(state)};
  if(appends===failAppendAt)throw Error('ACK_LOST');
  return remote.sha;
 }};
 const adapter=(pin=remote.sha)=>createCounterPersistentJournal({transport,expectedJournalSha:pin,clock});
 const send=async(url,opt)=>{
  assert.ok(url.startsWith('https://pr1508.invalid/'));assert.equal(opt.headers.Authorization,'Bearer simulation-no-live-credential');
  const role=url.includes('aaaa0fd9-1f34-4c97-9a41-11ef75d31f0f')?P:C;
  const body=opt.body?JSON.parse(opt.body):null;
  const ok=result=>({ok:true,json:async()=>({success:true,result})});
  const row=x=>({success:true,meta:{rows_written:0,rows_read:1},results:[x]});
  if(!body)return ok({file_size:1000000});
  if(!body.batch.some(q=>q.sql.startsWith('CREATE TABLE')))return ok([row({n:4,keyBytes:41,expired:0,tableSql:createCounterTable('api_rate_limits',layouts[role]===W)}),row({sql:createCounterIndex}),row({n:0})]);
  assert.equal(remote.state.phase,'owned');assert.ok(remote.state.journal.pending);
  writes++;layouts[role]=layouts[role]===R?W:R;
  if(mode==='lost'&&writes===1)throw Error('REMOTE_ACK_LOST');
  return ok(body.batch.map(()=>({success:true,meta:{rows_read:2,rows_written:2}})));
 };
 const auth=async()=>true;
 const operationalEvidence=async()=>({asOf:clock(),inventoryComplete:true,compatibleVersionsConfirmed:true,exclusiveMigrationWindowConfirmed:true,temporarySpaceAndQuotaConfirmed:true,cleanupOwnerRuntimeConfirmed:true,growthBoundConfirmed:true,accountUsageFreshAndComplete:true,accountBytes:5000000,remainingReadRows:1000000,remainingWriteRows:100000,growth:{[P]:{rollbackGrowthBound:100,hourlyArrivalBound:100},[C]:{rollbackGrowthBound:100,hourlyArrivalBound:100}}});
 const args={attemptId,simulation:true,token:'mock-token-not-real-credential',authorize:auth,operationalEvidence,clock,send};
 const proof=q=>({...q,requestDrained:true,previousExecutorTerminated:true,exclusiveMigrationWindowConfirmed:true,atomicIntegrityConfirmed:true,status:q.proposedStatus,evidenceId:'fixture-proof',fenceId:'fixture-fence',asOf:clock(),fenceValidUntil:tick+60000});
 return {adapter,args,proof,remote:()=>clone(remote),writes:()=>writes,fail:n=>{failAppendAt=n;},run:(role,direction,journal=adapter())=>executeCounterStep({...args,journal,role,direction})};
}

const a=fixture();
const base={...a.args,role:P,direction:'forward'};
await assert.rejects(executeCounterStep({...base,simulation:false,send:undefined}),/REMOTE_GITHUB_JOURNAL_REQUIRED/);
await assert.rejects(executeCounterStep({...base,simulation:false,journal:a.adapter(),send:undefined}),/REMOTE_GITHUB_JOURNAL_REQUIRED/);
await assert.rejects(executeCounterStep({...base,simulation:false,journal:{withJournal(){throw Error('must not run');}}}),/REMOTE_GITHUB_JOURNAL_REQUIRED/);
await assert.rejects(executeCounterStep({...base,send:undefined}),/EXPLICIT_MOCK_HTTP_REQUIRED/);
assert.equal(a.writes(),0);
const b=fixture('lost-owner');
await assert.rejects(b.run(P,'forward'),/JOURNAL_OWNERSHIP_LOST/);assert.equal(b.writes(),0);
const c=fixture();c.fail(2);
await assert.rejects(c.run(P,'forward'),/ACK_LOST/);assert.equal(c.writes(),0);
const ok=fixture();await ok.run(P,'forward');assert.equal(ok.writes(),1);
console.log('REMOTE_JOURNAL_REQUIRED_AND_PENDING_RECHECK=PASS');
const root=mkdtempSync(join(tmpdir(),'pr1508-cas-'));
try{
 const bare=join(root,'remote.git'),local=join(root,'local');
 const raw=(cwd,args,input)=>execFileSync('git',args,{cwd,input,encoding:'utf8',stdio:[input===undefined?'ignore':'pipe','pipe','pipe']}).trim();
 raw(root,['init','--bare',bare]);raw(root,['init',local]);raw(local,['remote','add','origin',bare]);
 const ref='refs/heads/journal/pr1508-auth-counter';
 const tree=raw(local,['mktree'],'');
 const commit=(parent,msg)=>raw(local,['-c','user.name=fixture','-c','user.email=fixture@invalid.local','commit-tree',tree,...(parent?['-p',parent]:[])],msg+'\n');
 const genesis=commit(null,'genesis'),parent=commit(genesis,'parent');
 const set=sha=>{if(sha)raw(local,['push','--force','origin',sha+':'+ref]);else raw(local,['push','origin',':'+ref]);};
 const actual=()=>raw(local,['ls-remote','origin',ref]).split(/\s+/)[0]||null;
 for(const mode of ['unchanged','deleted','rewound','sibling']){
  set(parent);
  const sibling=commit(parent,'sibling-'+mode);
  let atPush=false;
  const git=(args,input)=>{
   if(args[0]==='push'){
    assert.ok(args.includes('--force-with-lease='+ref+':'+parent));atPush=true;
    if(mode==='deleted')set(null);
    if(mode==='rewound')set(genesis);
    if(mode==='sibling')set(sibling);
   }
   return raw(local,args,input);
  };
  if(mode==='unchanged'){
   const next=appendCounterGitChild(git,parent,{mode},undefined);
   assert.equal(actual(),next);assert.equal(raw(local,['rev-parse',next+'^']),parent);
  }else{
   assert.throws(()=>appendCounterGitChild(git,parent,{mode},undefined));
   assert.equal(actual(),mode==='deleted'?null:mode==='rewound'?genesis:sibling);
  }
  assert.ok(atPush);
 }
 console.log('EXACT_PARENT_GIT_LEASE_DELETE_REWIND_SIBLING=PASS; LOCAL_BARE_GIT_ONLY=1; LIVE_WRITES=0; DEPLOY=0');
}finally{rmSync(root,{recursive:true,force:true});}
