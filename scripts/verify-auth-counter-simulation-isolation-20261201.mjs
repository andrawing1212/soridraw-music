// Only the remaining audit finding: unknown/wrapped transports cannot become simulation journals.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCounterGitTransport,createCounterPersistentJournal,createCounterSimulationStore,isCounterRemoteJournal,isCounterSimulationJournal} from './lib/auth-counter-git-journal-20261201.mjs';
import {executeCounterStep,inspectPendingCounterStep,reconcilePendingCounterStep} from './lib/auth-counter-executor-20261201.mjs';
const root=mkdtempSync(join(tmpdir(),'pr1508-simulation-isolation-'));
const trace=join(root,'git-trace.log'),previousTrace=process.env.GIT_TRACE;
const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']});
try{
 git(['init']);
 // Construct the genuine production adapter without any remote operation.
 // Local protocol prohibition prevents accidental network even on regression.
 git(['remote','add','origin','https://github.com/andrawing1212/soridraw-music.git']);
 git(['config','protocol.https.allow','never']);
 const transport=createCounterGitTransport({cwd:root,pushToken:'fixture-not-a-real-token'});
 const journal=createCounterPersistentJournal({transport,expectedJournalSha:'a'.repeat(40)});
 assert.equal(isCounterRemoteJournal(journal),true);
 assert.equal(isCounterSimulationJournal(journal),false);
 let authCalls=0,httpCalls=0,proofCalls=0;
 const opts={role:'preview-rate',direction:'forward',attemptId:'fixture-simulation',journal,simulation:true,
  token:'fixture-not-a-real-token',
  authorize:async()=>{authCalls++;return true;},
  send:async()=>{httpCalls++;throw Error('UNEXPECTED_HTTP');},
  operationalEvidence:async()=>{proofCalls++;throw Error('UNEXPECTED_PROOF');},
  verifyReconciliation:async()=>{proofCalls++;throw Error('UNEXPECTED_PROOF');}};
 process.env.GIT_TRACE=trace;
 // The reported bypass: wrap the genuine Git transport, then try the public
 // factory. It must reject without reading a property or contacting GitHub.
 let touched=0;
 const wrapped={read(...args){touched++;return transport.read(...args);},
  compareAppend(...args){touched++;return transport.compareAppend(...args);}};
 const getterTransport={get read(){touched++;return transport.read;},
  get compareAppend(){touched++;return transport.compareAppend;}};
 for(const candidate of [wrapped,{...transport},new Proxy(transport,{}),getterTransport,{}]){
  assert.throws(()=>createCounterPersistentJournal({transport:candidate,expectedJournalSha:'a'.repeat(40)}),/UNREGISTERED_GIT_TRANSPORT/);
 }
 assert.throws(()=>createCounterSimulationStore(wrapped),/SIMULATION_STORE_NO_ARGUMENTS/);
 assert.equal(touched,0);
 for(const run of [executeCounterStep,inspectPendingCounterStep,reconcilePendingCounterStep]){
  await assert.rejects(run(opts),/SIMULATION_JOURNAL_ONLY/);
  // Structural wrappers are not recognized simulation adapters either.
  await assert.rejects(run({...opts,journal:{withJournal:journal.withJournal}}),/SIMULATION_JOURNAL_ONLY/);
 }
 assert.equal(authCalls,0);assert.equal(httpCalls,0);assert.equal(proofCalls,0);
 assert.ok(!existsSync(trace)||readFileSync(trace,'utf8')==='','NO_GIT_OPERATIONS_ALLOWED');
 // Positive controls: actual local and factory-created mock journal routes
 // still reach their existing checks; no mutation is needed to prove routing.
 const store=createCounterSimulationStore();
 const mock=store.journal(store.peek().sha);
 assert.equal(isCounterSimulationJournal(mock),true);
 assert.equal(isCounterRemoteJournal(mock),false);
 assert.throws(()=>createCounterPersistentJournal({transport:store,expectedJournalSha:store.peek().sha}),/UNREGISTERED_GIT_TRANSPORT/);
 // Simulated ownership CAS stays inside the private in-memory store.
 await assert.rejects(inspectPendingCounterStep({...opts,journal:mock}),/JOURNAL_IDENTITY/);
 assert.equal(store.peek().state.phase,'owned');
 assert.equal(store.peek().state.journal,null);
 assert.ok(!existsSync(trace)||readFileSync(trace,'utf8')==='','NO_GIT_OPERATIONS_ALLOWED');
 await assert.rejects(inspectPendingCounterStep({...opts,journal:undefined,journalPath:join(root,'local.json')}),/JOURNAL_IDENTITY/);
 assert.equal(authCalls,2);assert.equal(httpCalls,0);assert.equal(proofCalls,0);
 console.log('WRAPPED_AND_UNKNOWN_TRANSPORT_REJECTED=PASS; PRIVATE_SIMULATION_STORE_ONLY=PASS; EXECUTE_INSPECT_RECONCILE=PASS; LOCAL_MOCK_ALLOWED=PASS; LIVE_GIT_OPERATIONS=0; LIVE_D1_WRITES=0; DEPLOY=0');
}finally{
 if(previousTrace===undefined)delete process.env.GIT_TRACE;else process.env.GIT_TRACE=previousTrace;
 rmSync(root,{recursive:true,force:true});
}
