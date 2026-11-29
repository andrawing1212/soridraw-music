import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {ABORT,verifyStageAbortRun,verifyStageAbortRecord,reconcileStageAbort} from './app738-stage-abort-reconciliation.mjs';
import {readFileSync} from 'node:fs';
import {firstPreviewApproval,verifyFirstPreviewRun,verifyFirstPreviewRefs} from './app738-first-preview-approval.mjs';
import {createApp738HostingApi,createApp738FirstPreviewApi} from './app738-firebase-hosting-runtime.mjs';
import {runFirstPreviewRelease,expectedPreviewServingDigest} from './app738-first-preview-release.mjs';
import {inspectPendingHostingOutcome} from './app738-hosting-writer-candidate.mjs';
const s='a'.repeat(40),j='b'.repeat(40),m='c'.repeat(40),d='d'.repeat(64);
const site='soridraw-preview',base={site,version:'sites/'+site+'/versions/oldv',release:'sites/'+site+'/releases/old',filesSha256:'1'.repeat(64),configSha256:'2'.repeat(64),config:{}};
const e={GITHUB_REPOSITORY:'andrawing1212/soridraw-music',GITHUB_REPOSITORY_ID:'1188157610',GITHUB_REPOSITORY_OWNER_ID:'268937716',GITHUB_REF:'refs/heads/main',GITHUB_WORKFLOW_REF:'andrawing1212/soridraw-music/.github/workflows/app738-hosting-writer.yml@refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_ACTOR_ID:'268937716',GITHUB_RUN_ATTEMPT:'1',GITHUB_WORKFLOW_SHA:m,GITHUB_SHA:m,APP738_FIRST_MODE:'first-preview',APP738_FIRST_APPROVAL:'DEPLOY_FIRST_PREVIEW_AND_ROLLBACK_IF_FAILED',APP738_FIRST_COORDINATION:'PAUSED_EXTERNAL_WRITERS_ACCEPT_NONATOMIC_PREVIEW',APP738_FIRST_SOURCE:s,APP738_FIRST_RUN:'123',APP738_FIRST_DIGEST:d,APP738_FIRST_JOURNAL:j,APP738_FIRST_BASE_VERSION:base.version,APP738_FIRST_BASE_RELEASE:base.release};
const x=firstPreviewApproval(e);
for(const [k,v] of [['GITHUB_EVENT_NAME','workflow_run'],['GITHUB_ACTOR_ID','0'],['GITHUB_RUN_ATTEMPT','2'],['GITHUB_REF','refs/heads/preview'],['GITHUB_SHA',s],['APP738_FIRST_MODE','production'],['APP738_FIRST_APPROVAL',''],['APP738_FIRST_COORDINATION',''],['APP738_FIRST_COORDINATION','true'],['APP738_FIRST_RUN','123;echo x'],['APP738_FIRST_DIGEST','x'],['APP738_FIRST_BASE_VERSION','sites/soridraw/versions/oldv']])assert.throws(()=>firstPreviewApproval({...e,[k]:v}),/HOLD/);
const run={id:123,head_sha:s,head_branch:'preview',head_repository:{id:1188157610},repository:{id:1188157610},path:'.github/workflows/app738-preview-artifact.yml',event:'workflow_dispatch',actor:{id:268937716},run_attempt:1,status:'completed',conclusion:'success'};
await verifyFirstPreviewRun(x,async p=>{assert.equal(p,'/actions/runs/123');return run;});
for(const delta of [{event:'push'},{head_sha:m},{run_attempt:2},{head_repository:{id:1}},{conclusion:'failure'}])await assert.rejects(()=>verifyFirstPreviewRun(x,async()=>({...run,...delta})),/BUILD_PROVENANCE/);
let refs=[];await verifyFirstPreviewRefs(x,async p=>{const name=p.split('/').at(-1);refs.push(name);return {ref:'refs/heads/'+name,object:{type:'commit',sha:{preview:s,'hosting-release-journal':j,main:m}[name]}};});
assert.deepEqual(refs,['preview','hosting-release-journal','main']);
await assert.rejects(()=>verifyFirstPreviewRefs(x,async()=>({ref:'refs/heads/preview',object:{type:'commit',sha:m}})),/REF_DRIFT/);
let network=0;const send=async()=>{network++;throw Error('unexpected network');};
const api=createApp738FirstPreviewApi('synthetic',{env:e,send,exclusiveWriter:true,verifyExclusiveWriter:()=>true});
assert.throws(()=>api.assertExclusiveReleaseAuthority(),/PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED/);
assert.equal(api.assertCoordinatedPreviewAuthority(),true);
assert.throws(()=>createApp738FirstPreviewApi('synthetic',{env:{...e,APP738_FIRST_COORDINATION:''},send,exclusiveWriter:true}),/COORDINATION_AND_RESIDUAL_RISK_APPROVAL_REQUIRED/);
await assert.rejects(()=>api.stagePreview({},{}),/PREVIEW_STAGE_SCOPE/);
await assert.rejects(()=>api.releasePreview('sites/soridraw-preview/versions/newv','APP738 preview '+s),/PREVIEW_RELEASE_SCOPE/);
await assert.rejects(()=>api.rollbackPreview(base.version),/PREVIEW_ROLLBACK_OWNERSHIP_REQUIRED/);
await assert.rejects(()=>api.clone('sites/soridraw-preview/versions/newv'),/PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED/);
await assert.rejects(()=>api.release('sites/soridraw/versions/newv','APP738 rollback to newv'),/PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED/);
await assert.rejects(()=>api.rollbackPreview('sites/soridraw-preview/versions/other'),/BASELINE_MISMATCH/);
await assert.rejects(()=>createApp738HostingApi('synthetic',{send,firstPreview:x}).releasePreview('sites/soridraw-preview/versions/newv','APP738 preview '+s),/PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED/);
assert.equal(network,0);
// Exercise the actual scoped HTTP adapter with fake Firebase responses.
// No credential or network access is used.
function transportFixture({lostAck=false,badAck=false,populateResponse}={}){
 let current={version:base.version,release:base.release},writes=[];
 const target='sites/'+site+'/versions/newv',newRelease='sites/'+site+'/releases/new';
 const fake=async(url,opts)=>{
  const u=new URL(url),p=u.pathname.replace('/v1beta1/',''),body=opts.body?JSON.parse(opts.body):null;
  let out;
  if(opts.method==='GET'){
   if(p==='sites/'+site+'/channels/live')out={name:p,release:{name:current.release,version:{name:current.version}}};
   else if(p.endsWith('/files'))out={files:[{path:'/index.html',hash:'f'.repeat(64),status:'ACTIVE'}]};
   else if(p===base.version||p===target)out={name:p,status:'FINALIZED',config:{},fileCount:1};
   else throw Error('unexpected GET '+p);
  }else{
   writes.push({method:opts.method,path:p,version:u.searchParams.get('versionName')});
   if(p==='sites/'+site+'/versions')out={name:target,status:'CREATED'};
   else if(p===target+':populateFiles')out=populateResponse===undefined?{uploadRequiredHashes:[]}:populateResponse;
   else if(p===target&&opts.method==='PATCH')out={name:target,status:'FINALIZED',config:body.config};
   else if(p==='sites/'+site+'/releases'){
    const version=u.searchParams.get('versionName');
    current={version,release:version===target?newRelease:'sites/'+site+'/releases/restored'};
    if(lostAck&&version===target)throw Error('lost transport ACK');
    out={name:badAck&&version===target?base.release:current.release,version:{name:version}};
   }else throw Error('unexpected mutation '+p);
  }
  return {ok:true,json:async()=>out};
 };
 return {api:createApp738FirstPreviewApi('synthetic',{env:e,send:fake}),target,writes,drift:()=>{current={...current,release:'sites/'+site+'/releases/foreign'};}};
}
const transportBundle={evidenceSha256:d,files:[['/index.html','f'.repeat(64)]],blobs:new Map()};
const releaseMessage='APP738 preview '+s;
const postCount=t=>t.writes.filter(w=>w.path==='sites/'+site+'/releases').length;
let t=transportFixture();
assert.equal(await t.api.stagePreview(transportBundle,{}),t.target);
await assert.rejects(()=>t.api.stagePreview(transportBundle,{}),/PREVIEW_STAGE_SCOPE/);
await assert.rejects(()=>t.api.releasePreview('sites/'+site+'/versions/otherv',releaseMessage),/PREVIEW_RELEASE_SCOPE/);
await t.api.releasePreview(t.target,releaseMessage);
await assert.rejects(()=>t.api.releasePreview(t.target,releaseMessage),/PREVIEW_RELEASE_SCOPE/);
await t.api.rollbackPreview(base.version);
await assert.rejects(()=>t.api.rollbackPreview(base.version),/PREVIEW_ROLLBACK_OWNERSHIP_REQUIRED/);
assert.equal(postCount(t),2);
t=transportFixture();t.drift();await assert.rejects(()=>t.api.stagePreview(transportBundle,{}),/PREVIEW_STAGE_BASELINE_DRIFT/);assert.equal(t.writes.length,0);
t=transportFixture();await t.api.stagePreview(transportBundle,{});t.drift();await assert.rejects(()=>t.api.releasePreview(t.target,releaseMessage),/PREVIEW_LIVE_DRIFT/);assert.equal(postCount(t),0);
t=transportFixture();await t.api.stagePreview(transportBundle,{});await t.api.releasePreview(t.target,releaseMessage);t.drift();await assert.rejects(()=>t.api.rollbackPreview(base.version),/PREVIEW_LIVE_DRIFT/);assert.equal(postCount(t),1);
for(const opts of [{lostAck:true},{badAck:true}]){
 t=transportFixture(opts);await t.api.stagePreview(transportBundle,{});
 await assert.rejects(()=>t.api.releasePreview(t.target,releaseMessage),/lost transport ACK|RELEASE_ACK_UNVERIFIED/);
 await assert.rejects(()=>t.api.releasePreview(t.target,releaseMessage),/PREVIEW_RELEASE_SCOPE/);
 await assert.rejects(()=>t.api.rollbackPreview(base.version),/PREVIEW_ROLLBACK_OWNERSHIP_REQUIRED/);
 assert.equal(postCount(t),1);
}
// Exact-version URL with omitted empty repeated field is legal. Finalized
// version file/config digest remains checked in runFirstPreviewRelease.
const expectedUpload='https://upload-firebasehosting.googleapis.com/upload/sites/'+site+'/versions/newv/files';
t=transportFixture({populateResponse:{uploadUrl:expectedUpload}});
assert.equal(await t.api.stagePreview(transportBundle,{}),t.target);
assert.equal(postCount(t),0);
for(const response of [{},{uploadUrl:'https://example.invalid/files'},{uploadUrl:expectedUpload,uploadRequiredHashes:null},{uploadRequiredHashes:'bad'},{uploadUrl:expectedUpload,uploadRequiredHashes:['9'.repeat(64)]},[]]){
 t=transportFixture({populateResponse:response});
 await assert.rejects(()=>t.api.stagePreview(transportBundle,{}),/PREVIEW_POPULATE_/);
 assert.equal(postCount(t),0);
 assert.equal(t.writes.some(w=>w.method==='PATCH'),false);
}
const rowDigest=rows=>createHash('sha256').update(JSON.stringify(rows.slice().sort(([a],[b])=>a.localeCompare(b)))).digest('hex');
const rows=[['/index.html','3'.repeat(64)]];
const reserved=[['/__/firebase/init.js','7'.repeat(64)],['/__/firebase/init.json','8'.repeat(64)]];
const oldRows=[['/index.html','1'.repeat(64)],...reserved];
const liveBase={...base,fileRows:oldRows,filesSha256:rowDigest(oldRows)};
const bundle={evidenceSha256:d,files:rows,filesSha256:rowDigest(rows)};
const expectedDigest=rowDigest([...rows,...reserved]);
assert.equal(expectedPreviewServingDigest(bundle,liveBase),expectedDigest);
assert.notEqual(expectedDigest,bundle.filesSha256);
for(const bad of [reserved.slice(0,1),[],[...oldRows,oldRows[0]]]){
 assert.throws(()=>expectedPreviewServingDigest(bundle,{...liveBase,fileRows:bad,filesSha256:rowDigest(bad)}),/HOLD/);
}
assert.throws(()=>expectedPreviewServingDigest(bundle,{...liveBase,filesSha256:d}),/SERVING_FILE_DIGEST_INVALID/);
assert.throws(()=>expectedPreviewServingDigest({...bundle,files:[...rows,reserved[0]],filesSha256:rowDigest([...rows,reserved[0]])},liveBase),/BUNDLE_RESERVED_PATH/);
function fixture({foreign=false,badBaseline=false,staleJournal=false,loseAck=false,denyAfterStage=false,denyAfterRelease=false,restoreSmoke=true,stagedRows}={}){
 let live=structuredClone(liveBase),state={schema:1,phase:'idle'},id=staleJournal?m:j,n=0,writes=[];
 const target={...liveBase,version:'sites/'+site+'/versions/newv',release:'sites/'+site+'/releases/new',filesSha256:stagedRows?rowDigest(stagedRows):expectedDigest};
 const journal={read:()=>({sha:id,state}),compareAppend:(prev,next)=>{assert.equal(prev,id);state=structuredClone(next);id=(++n).toString(16).padStart(40,'0');return id;}};
 const api={assertCoordinatedPreviewAuthority:async()=>!(denyAfterStage&&writes.includes('stage')||denyAfterRelease&&writes.includes('release')),snapshotLive:async()=>live,live:async()=>live,
  snapshotVersion:async v=>v===base.version?{...liveBase,...(badBaseline?{filesSha256:'9'.repeat(64)}:{})}:target,
  stagePreview:async()=>{assert.equal(state.checkpoints.at(-1).kind,'stage-intent');writes.push('stage');return target.version;},
  releasePreview:async()=>{assert.equal(state.checkpoints.at(-1).kind,'release-intent');writes.push('release');live=target;if(loseAck)throw Error('lost ACK');return {name:live.release,version:{name:live.version}};},
  rollbackPreview:async v=>{assert.equal(v,base.version);assert.equal(state.checkpoints.at(-1).kind,'rollback-intent');writes.push('rollback');live={...liveBase,release:'sites/'+site+'/releases/restored'};return {name:live.release,version:{name:live.version}};}};
 const args={approved:x,journal,api,bundle,readCurrentPreviewSha:async()=>s,readBaselineSmoke:async()=>({indexSha:'4'.repeat(64),version:'old-app'}),smokeRestored:async b=>{assert.deepEqual(b,{indexSha:'4'.repeat(64),version:'old-app'});return restoreSmoke;},smoke:async()=>{if(foreign)live={...live,release:'sites/'+site+'/releases/foreign'};return false;}};
 return {args,writes,state:()=>state,record:()=>journal.read(),live:()=>live};
}
let f=fixture();await runFirstPreviewRelease({...f.args,smoke:async()=>true});assert.deepEqual(f.writes,['stage','release']);assert.equal(f.state().phase,'idle');assert.equal(f.state().result.version,'sites/'+site+'/versions/newv');
for(const stagedRows of [rows,[...rows,...reserved,['/unexpected.js','9'.repeat(64)]],[...rows,[reserved[0][0],'9'.repeat(64)],reserved[1]],[...reserved,['/index.html','9'.repeat(64)]]]){
 f=fixture({stagedRows});await assert.rejects(()=>runFirstPreviewRelease(f.args),/STAGED_CONTENT_MISMATCH/);assert.deepEqual(f.writes,['stage']);assert.equal(f.state().phase,'pending');
}
f=fixture();await assert.rejects(()=>runFirstPreviewRelease(f.args),/ROLLED_BACK_REVIEW_REQUIRED/);assert.deepEqual(f.writes,['stage','release','rollback']);assert.equal(f.state().phase,'pending');assert.equal(inspectPendingHostingOutcome({record:f.record(),observed:f.live()}).outcome,'OWNED_ROLLBACK_OBSERVED');
f=fixture({foreign:true});await assert.rejects(()=>runFirstPreviewRelease(f.args),/ROLLBACK_FOREIGN/);assert.deepEqual(f.writes,['stage','release']);assert.equal(f.state().phase,'pending');
f=fixture({loseAck:true});await assert.rejects(()=>runFirstPreviewRelease(f.args),/lost ACK/);assert.deepEqual(f.writes,['stage','release']);assert.equal(f.state().phase,'pending');
for(const opts of [{badBaseline:true},{staleJournal:true}]){f=fixture(opts);await assert.rejects(()=>runFirstPreviewRelease(f.args),/HOLD/);assert.deepEqual(f.writes,[]);}
f=fixture();await assert.rejects(()=>runFirstPreviewRelease({...f.args,approved:{...x,before:{...x.before,release:'sites/'+site+'/releases/foreign'}}}),/BASELINE_DRIFT/);assert.deepEqual(f.writes,[]);
f=fixture({denyAfterStage:true});await assert.rejects(()=>runFirstPreviewRelease(f.args),/COORDINATED_WRITER_UNVERIFIED/);assert.deepEqual(f.writes,['stage']);assert.equal(f.state().phase,'pending');
f=fixture({denyAfterRelease:true});await assert.rejects(()=>runFirstPreviewRelease(f.args),/COORDINATED_WRITER_UNVERIFIED/);assert.deepEqual(f.writes,['stage','release']);assert.equal(f.state().phase,'pending');
f=fixture({restoreSmoke:false});await assert.rejects(()=>runFirstPreviewRelease(f.args),/ROLLBACK_DOMAIN_UNVERIFIED/);assert.deepEqual(f.writes,['stage','release','rollback']);assert.equal(f.state().phase,'pending');
const current={name:'sites/'+site+'/channels/live',release:{name:base.release,version:{name:base.version}},releases:[{name:'sites/'+site+'/releases/foreign',version:{name:'sites/'+site+'/versions/newv'}}]};
const liveApi=response=>createApp738HostingApi('synthetic',{send:async(url,opts)=>{
 assert.equal(url,'https://firebasehosting.googleapis.com/v1beta1/sites/'+site+'/channels/live');assert.equal(opts.method,'GET');
 return {ok:true,json:async()=>response};
}});
assert.deepEqual(await liveApi(current).live(site),{site,release:base.release,version:base.version});
for(const response of [{...current,release:undefined},{...current,name:'sites/soridraw/channels/live'},{...current,release:{...current.release,name:'sites/soridraw/releases/foreign'}},{...current,release:{...current.release,version:{name:'sites/soridraw/versions/foreign'}}}])await assert.rejects(()=>liveApi(response).live(site),/HOLD/);
const cli=readFileSync('scripts/app738-first-preview-cli.mjs','utf8');
assert.match(cli,/if\(mode==='check-bundle'\)\{[^\n]*assertApp738FirstPreviewWriteAuthority\(\)/);
assert.match(cli,/if\(mode!=='release'\)fail\('MODE'\);\n assertApp738FirstPreviewWriteAuthority\(\)/);
const wf=readFileSync('.github/workflows/app738-hosting-writer.yml','utf8');
assert.match(wf,/inputs\.mode == 'first-preview' && inputs\.preview_approval == 'DEPLOY_FIRST_PREVIEW_AND_ROLLBACK_IF_FAILED'/);
assert.match(wf,/Hard HOLD before auth, artifacts or journal writes\n\s+if: inputs\.mode != 'first-preview'/);
assert.ok(wf.indexOf('check-bundle "$RUNNER_TEMP/app738-bundle/preview-bundle.json"')<wf.indexOf('google-github-actions/auth@'));
assert.ok(wf.indexOf('check-run')<wf.indexOf('actions/download-artifact@'));
assert.match(wf,/node scripts\/app738-first-preview-cli\.mjs release/);
assert.match(wf,/inputs\.preview_coordination == 'PAUSED_EXTERNAL_WRITERS_ACCEPT_NONATOMIC_PREVIEW'/);
console.log('APP738_FIRST_PREVIEW_COORDINATED_AUTHORITY_LIVE_CHANNEL_ROLLBACK_DOMAIN=PASS_SYNTHETIC');

const a=ABORT;
const oldReq={mode:'preview',site:'soridraw-preview',sourceSha:a.source,filesSha256:'126efd9a2bfa54ea81e5084253e85f66f19ca215253954dd3463cb45b5bd5ad4',configSha256:a.configSha256,evidenceSha256:'140f92e0de310b2828fc2b51bebcbfadaa591bdf2c7659427bde8de5da0dc351',approval:null,targetVersion:null,stageFromBundle:true,before:{version:a.version,release:a.release}};
const oldState={schema:1,phase:'pending',attempt:a.attempt,requestDigest:a.requestDigest,request:oldReq,checkpoints:[{kind:'baseline',version:a.version,release:a.release,filesSha256:a.filesSha256,configSha256:a.configSha256},{kind:'stage-intent',version:a.version}],checkpointProtocol:2};
const oldRecord={sha:a.journal,state:oldState};
verifyStageAbortRecord(oldRecord);
for(const record of [{...oldRecord,sha:m},{...oldRecord,state:{...oldState,checkpoints:[...oldState.checkpoints,{kind:'release-intent',version:'sites/soridraw-preview/versions/newv'}]}},{...oldRecord,state:{...oldState,request:{...oldReq,sourceSha:m}}}])assert.throws(()=>verifyStageAbortRecord(record),/HOLD/);
const end='2026-11-29T19:15:53Z',oldRun={id:a.run,head_sha:a.main,head_branch:'main',path:'.github/workflows/app738-hosting-writer.yml',event:'workflow_dispatch',actor:{id:268937716},repository:{id:1188157610},head_repository:{id:1188157610},run_attempt:1,status:'completed',conclusion:'failure',updated_at:end},oldJob={id:a.job,run_id:a.run,name:'writer',status:'completed',conclusion:'failure',completed_at:end,steps:[{name:'Run trusted Hosting-only controller',status:'completed',conclusion:'failure'}]};
verifyStageAbortRun(oldRun,oldJob,Date.parse(end)+660001);
assert.throws(()=>verifyStageAbortRun(oldRun,oldJob,Date.parse(end)+1000),/TOKEN_DRAIN/);
assert.throws(()=>verifyStageAbortRun({...oldRun,run_attempt:2},oldJob,Date.parse(end)+660001),/NOT_TERMINAL/);
const observed={site:'soridraw-preview',version:a.version,release:a.release,filesSha256:a.filesSha256,configSha256:a.configSha256};
function recoveryFixture({drift=false,late=false,record=oldRecord}={}){
 let current=structuredClone(record),writes=0;
 const journal={read:()=>current,compareAppend:(prev,next)=>{assert.equal(prev,a.journal);writes++;current={sha:m,state:next};return m;}};
 return {args:{journal,api:{snapshotLive:async()=>({...observed,...(drift?{filesSha256:d}:{})}),live:async()=>({...observed,...(late?{release:'sites/soridraw-preview/releases/foreign'}:{})})},verifyTerminal:async()=>{},verifyRefs:async()=>{}},writes:()=>writes,state:()=>current.state};
}
let recovery=recoveryFixture();const receipt=await reconcileStageAbort(recovery.args);assert.equal(receipt.hostingWrites,0);assert.equal(recovery.writes(),1);assert.equal(recovery.state().phase,'idle');assert.equal(recovery.state().reconciliation.previousJournalSha,a.journal);
for(const opts of [{drift:true},{late:true},{record:{...oldRecord,sha:m}}]){
 recovery=recoveryFixture(opts);await assert.rejects(()=>reconcileStageAbort(recovery.args),/HOLD/);assert.equal(recovery.writes(),0);
}
const reconcileJob=wf.slice(wf.indexOf('  writer:'),wf.indexOf('  journal-proof:'));
assert.match(reconcileJob,/inputs\.preview_approval == 'RECONCILE_FAILED_PREVIEW_STAGE_46299836538'/);
assert.ok(reconcileJob.indexOf('app738-stage-abort-cli.mjs check')<reconcileJob.indexOf('google-github-actions/auth@'));
assert.match(reconcileJob,/Run trusted Hosting-only controller\n\s+if: inputs.mode != 'reconcile-first-preview-stage'/);
assert.match(reconcileJob,/Append exact reviewed abort receipt, no Hosting write\n\s+if: inputs.mode == 'reconcile-first-preview-stage'/);
assert.match(reconcileJob,/app738-stage-abort-cli\.mjs reconcile/);
assert.equal((wf.match(/google-github-actions\/auth@/g)||[]).length,1);
console.log('APP738_EXACT_FAILED_STAGE_JOURNAL_RECONCILIATION=PASS_SYNTHETIC');
