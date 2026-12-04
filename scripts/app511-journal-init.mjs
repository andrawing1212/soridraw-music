// Source-only candidate. The live entry point is restricted to an approved main workflow.
import {execFileSync} from 'node:child_process';
import {randomUUID,createHash} from 'node:crypto';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {assertPinnedPlan511} from './app511-release-pin.mjs';
import {journalGitEnvironment511} from './app511-journal-auth.mjs';
import {createWorkerJournal511} from './app511-worker-journal.mjs';
import {assertEvidenceCommit511,assertVisibleRules511,assertEvidenceRecord511,TRUST_CONFIRM} from './app511-admin-evidence.mjs';
export const REPO='andrawing1212/soridraw-music',REF='refs/heads/journal/app511-worker-transition';
export const SOURCE='971b666f078a310b79971da518b18a4fde4d26af',DIGEST='2b91c7a9a5a00077598461b30c3335befb821ecff326d39d9129af46fd51f813';
const BLOB='a13c9ee66154c75f7997958964841d942eb25f8d',EMPTY='4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const SHA=/^[a-f0-9]{40}$/,need=(ok,why)=>{if(!ok)throw Error('APP511_INIT_HOLD_'+why);};
export function assertInitContext511(e){
 need(e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REPOSITORY_ID==='1188157610'&&e.GITHUB_REPOSITORY_OWNER_ID==='268937716','REPO');
 need(e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&e.GITHUB_ACTOR_ID==='268937716'&&e.GITHUB_RUN_ATTEMPT==='1','ACTOR_REF');
 need(e.GITHUB_WORKFLOW_REF===REPO+'/.github/workflows/app511-journal-init.yml@refs/heads/main','WORKFLOW');
 need(SHA.test(e.GITHUB_WORKFLOW_SHA||'')&&e.GITHUB_SHA===e.GITHUB_WORKFLOW_SHA&&e.APP511_APPROVED_MAIN===e.GITHUB_SHA,'APPROVED_MAIN');
 need(e.APP511_APPROVED_PLAN===DIGEST&&e.APP511_CONFIRM===TRUST_CONFIRM&&SHA.test(e.APP511_APPROVED_CODE||'')&&/^[a-f0-9]{64}$/.test(e.APP511_APPROVED_EVIDENCE||''),'APPROVAL');
}
export function assertRules511(protect,writer){
 const exact=(r,id)=>r?.id===id&&r.enforcement==='active'&&JSON.stringify(r.conditions?.ref_name?.include)===JSON.stringify([REF])&&JSON.stringify(r.conditions?.ref_name?.exclude)==='[]';
 const types=r=>r.rules?.map(x=>x.type).sort().join(',');
 need(exact(protect,28754646)&&types(protect)==='deletion,non_fast_forward'&&Array.isArray(protect.bypass_actors)&&protect.bypass_actors.length===0,'PROTECTION');
 need(exact(writer,28758248)&&types(writer)==='update'&&writer.bypass_actors?.length===1&&writer.bypass_actors[0].actor_type==='Integration'&&writer.bypass_actors[0].actor_id===6059763&&writer.bypass_actors[0].bypass_mode==='always','WRITER');
}
export function genesisRecord511(){return {schema:511,kind:'worker-transition-journal',sourceSha:SOURCE,planDigest:DIGEST,state:null,nonce:randomUUID()};}
function verifyPlan(){
 const bytes=readFileSync(new URL('./app511-pinned-release-plan.json',import.meta.url));
 need(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')===BLOB,'PLAN_BLOB');
 const r=JSON.parse(bytes);need(r.digest===DIGEST&&r.plan?.sourceSha===SOURCE&&r.plan.releaseAllowed===false&&r.plan.approval===null,'PLAN');
 assertPinnedPlan511(r.plan,r.digest);
}
async function preflight(e,expectedGenesis=null){
 assertInitContext511(e);verifyPlan();
 need(typeof e.APP511_READ_TOKEN==='string'&&e.APP511_READ_TOKEN.length>20,'READ_TOKEN');
 const get=async(path,absent=false)=>{
  const r=await fetch('https://api.github.com/repos/'+REPO+path,{method:'GET',headers:{Authorization:'Bearer '+e.APP511_READ_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(20000)});
  if(absent&&r.status===404)return null;
  need(r.status===200,'GET_'+r.status);return r.json();
 };
 const [repo,main,preview,protect,writer,journal,commit]=await Promise.all([get(''),get('/git/ref/heads/main'),get('/git/ref/heads/preview'),get('/rulesets/28754646'),get('/rulesets/28758248'),get('/git/ref/heads/journal/app511-worker-transition',true),get('/commits/'+e.GITHUB_SHA)]);
 need(repo.id===1188157610&&repo.owner?.id===268937716,'REPO_ID');
 need(main.object?.sha===e.GITHUB_SHA&&preview.object?.sha===SOURCE,'SOURCE_DRIFT');
 const record=assertEvidenceCommit511({bytes:readFileSync(new URL('./app511-admin-evidence.json',import.meta.url)),commit,approvedMain:e.GITHUB_SHA,approvedCode:e.APP511_APPROVED_CODE,approvedEvidence:e.APP511_APPROVED_EVIDENCE});
 assertVisibleRules511(record,protect,writer);
 need(expectedGenesis===null?journal===null:journal?.object?.sha===expectedGenesis,'JOURNAL_REF');
 return record;
}
// Local Git only; a unique parentless commit cannot fast-forward any existing ref.
export function createEmptyGenesis511(cwd){
 const git=(args,input)=>execFileSync('git',args,{cwd,input,encoding:'utf8',stdio:[input===undefined?'ignore':'pipe','pipe','pipe'],env:journalGitEnvironment511()}).trim();
 git(['init','--bare','--object-format=sha1','.']);
 const tree=git(['mktree'],'');need(tree===EMPTY,'EMPTY_TREE');
 const record=genesisRecord511();
 const sha=git(['-c','user.name=APP511 journal','-c','user.email=app511@invalid.local','commit-tree',tree],JSON.stringify(record)+'\n');
 need(SHA.test(sha)&&git(['rev-list','--parents','-n','1',sha])===sha&&git(['rev-parse',sha+'^{tree}'])===EMPTY,'ROOT');
 return sha;
}
async function initialize(e){
 await preflight(e);
 need(e.APP511_APP_SLUG==='soridraw-app511-journal-writer'&&/^[1-9][0-9]*$/.test(e.APP511_INSTALLATION_ID||''),'APP_IDENTITY');
 const env=journalGitEnvironment511({network:true,token:e.APP511_JOURNAL_APP_TOKEN});
 const cwd=mkdtempSync(join(tmpdir(),'app511-init-'));
 try{
  const genesis=createEmptyGenesis511(cwd);
  const git=(args,network=false)=>{
   try{return execFileSync('git',args,{cwd,env:network?env:journalGitEnvironment511(),encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']}).trim();}
   catch{throw Error('APP511_INIT_HOLD_GIT_'+args[0]);}
  };
  git(['remote','add','origin','https://github.com/'+REPO]);
  const heads=()=>{
   const raw=git(['ls-remote','--refs','origin','refs/heads/main','refs/heads/preview',REF],true);
   const entries=raw.split('\n').map(x=>x.split('\t'));
   need(entries.every(x=>x.length===2&&SHA.test(x[0])&&['refs/heads/main','refs/heads/preview',REF].includes(x[1])),'REF_RESPONSE');
   const m=new Map(entries.map(x=>[x[1],x[0]]));need(m.size===entries.length&&m.get('refs/heads/main')===e.GITHUB_SHA&&m.get('refs/heads/preview')===SOURCE,'SOURCE_DRIFT');return m;
  };
  need(!heads().has(REF),'ALREADY_EXISTS');
  const evidence=await preflight(e);
  assertEvidenceRecord511(evidence,Date.now());
  // Print the intended SHA before the single create attempt for ACK-unknown recovery.
  console.log('APP511_GENESIS_INTENT='+genesis);
  try{
   git(['push','--porcelain','origin',genesis+':'+REF],true);
   need(heads().get(REF)===genesis,'GENESIS_READBACK');
   const reader=createWorkerJournal511({cwd,sourceSha:SOURCE,planDigest:DIGEST,genesisSha:genesis,pushToken:e.APP511_JOURNAL_APP_TOKEN});
   need(await reader.readJournal(randomUUID())===null&&heads().get(REF)===genesis,'GENESIS_STATE');
   await preflight(e,genesis);
  }catch{throw Error('APP511_INIT_HOLD_ACK_UNKNOWN_NO_RETRY');}
  console.log('APP511_EMPTY_GENESIS_READBACK='+genesis+'; ADMIN_POSTCHECK_REQUIRED; RELEASE=HOLD');
 }finally{rmSync(cwd,{recursive:true,force:true});}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
  need(process.argv.length===3&&['--preflight','--initialize'].includes(process.argv[2]),'MODE');
  if(process.argv[2]==='--preflight'){await preflight(process.env);console.log('APP511_INIT_PREFLIGHT=PASS; NO_WRITE');}
  else await initialize(process.env);
 }catch(e){console.error(/^APP511_(INIT_HOLD|PINNED_PLAN|JOURNAL_AUTH_HOLD)_[A-Z0-9_]+$/.test(e?.message||'')?e.message:'APP511_INIT_HOLD_ERROR');process.exitCode=1;}
}
