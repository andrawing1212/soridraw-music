// Only the remaining audit finding: simulation cannot acquire a live journal.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCounterGitTransport,createCounterPersistentJournal,isCounterRemoteJournal,isCounterSimulationJournal} from './lib/auth-counter-git-journal-20261201.mjs';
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
 for(const run of [executeCounterStep,inspectPendingCounterStep,reconcilePendingCounterStep]){
  await assert.rejects(run(opts),/SIMULATION_JOURNAL_ONLY/);
  // Structural wrappers are not recognized simulation adapters either.
  await assert.rejects(run({...opts,journal:{withJournal:journal.withJournal}}),/SIMULATION_JOURNAL_ONLY/);
 }
 assert.equal(authCalls,0);assert.equal(httpCalls,0);assert.equal(proofCalls,0);
 assert.ok(!existsSync(trace)||readFileSync(trace,'utf8')==='','NO_GIT_OPERATIONS_ALLOWED');
 // Positive controls: actual local and factory-created mock journal routes
 // still reach their existing checks; no mutation is needed to prove routing.
 const mock=createCounterPersistentJournal({transport:{
  read:async()=>{throw Error('MOCK_REACHED');},compareAppend:async()=>{throw Error('UNEXPECTED_APPEND');}
 },expectedJournalSha:'a'.repeat(40)});
 assert.equal(isCounterSimulationJournal(mock),true);
 await assert.rejects(inspectPendingCounterStep({...opts,journal:mock}),/MOCK_REACHED/);
 await assert.rejects(inspectPendingCounterStep({...opts,journal:undefined,journalPath:join(root,'local.json')}),/JOURNAL_IDENTITY/);
 assert.equal(authCalls,2);assert.equal(httpCalls,0);assert.equal(proofCalls,0);
 console.log('SIMULATION_REMOTE_JOURNAL_REJECTED_BEFORE_AUTH_AND_OWNERSHIP=PASS; EXECUTE_INSPECT_RECONCILE=PASS; LOCAL_MOCK_ALLOWED=PASS; LIVE_GIT_OPERATIONS=0; LIVE_D1_WRITES=0; DEPLOY=0');
}finally{
 if(previousTrace===undefined)delete process.env.GIT_TRACE;else process.env.GIT_TRACE=previousTrace;
 rmSync(root,{recursive:true,force:true});
}
