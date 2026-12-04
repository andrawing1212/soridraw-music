// Conditional trust model A: the owner freezes ruleset administration during
// the approved window. Timestamps are drift signals, not an atomic lock.
// No network, credentials, approval issuance or ref writes in this module.
import {createHash} from 'node:crypto';
const REF='refs/heads/journal/app511-worker-transition';
const REPO='andrawing1212/soridraw-music';
const SOURCE='971b666f078a310b79971da518b18a4fde4d26af';
const DIGEST='2b91c7a9a5a00077598461b30c3335befb821ecff326d39d9129af46fd51f813';
export const EVIDENCE_PATH='scripts/app511-admin-evidence.json';
export const TRUST_CONFIRM='INITIALIZE_EMPTY_JOURNAL_ONLY_ADMIN_FREEZE';
export const MAX_WINDOW_MS=10*60*1000;
const SHA=/^[a-f0-9]{40}$/,HEX=/^[a-f0-9]{64}$/;
const need=(ok,why)=>{if(!ok)throw Error('APP511_INIT_HOLD_EVIDENCE_'+why);};
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const timestamp=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(x);
function shape(r,id){
 need(r?.id===id&&r.target==='branch'&&r.source_type==='Repository'&&r.source===REPO&&r.enforcement==='active'&&timestamp(r.updated_at),'RULE_ID');
 need(equal(r.conditions,{ref_name:{include:[REF],exclude:[]}}),'RULE_SCOPE');
 const expected=id===28754646?[{type:'deletion'},{type:'non_fast_forward'}]:[{type:'update'}];
 const rules=Array.isArray(r.rules)?[...r.rules].sort((a,b)=>a.type.localeCompare(b.type)):null;
 need(equal(rules,expected),'RULE_SHAPE');
 return {id:r.id,target:r.target,source:r.source,source_type:r.source_type,enforcement:r.enforcement,updated_at:r.updated_at,conditions:r.conditions,rules};
}
function full(r,id){
 const visible=shape(r,id);
 const expected=id===28754646?[]:[{actor_id:6059763,actor_type:'Integration',bypass_mode:'always'}];
 need(Object.hasOwn(r,'bypass_actors')&&equal(r.bypass_actors,expected),'BYPASS');
 return {...visible,bypass_actors:expected};
}
// The existing administrator connection supplies observations, not authorization.
// It must read both complete rulesets and confirm the exact absent ref before
// constructing this record; the owner separately authorizes the final main SHA.
export function makeAdminEvidence511({reviewedCodeSha,observedAt,expiresAt,protect,writer,journalAbsent}){
 need(SHA.test(reviewedCodeSha||'')&&journalAbsent===true,'INPUT');
 const record={schema:511,kind:'app511-admin-observation',repoId:1188157610,ownerId:268937716,sourceSha:SOURCE,planDigest:DIGEST,reviewedCodeSha,observedAt,expiresAt,journalAbsent:true,rulesets:[full(protect,28754646),full(writer,28758248)]};
 assertEvidenceRecord511(record,Date.parse(observedAt));
 return record;
}
export function assertEvidenceRecord511(record,now){
 need(record?.schema===511&&record.kind==='app511-admin-observation'&&record.repoId===1188157610&&record.ownerId===268937716&&record.sourceSha===SOURCE&&record.planDigest===DIGEST&&SHA.test(record.reviewedCodeSha||'')&&record.journalAbsent===true,'PIN');
 need(timestamp(record.observedAt)&&timestamp(record.expiresAt)&&Number.isFinite(now),'TIME');
 const start=Date.parse(record.observedAt),end=Date.parse(record.expiresAt);
 need(end>start&&end-start<=MAX_WINDOW_MS&&now>=start&&now<end,'EXPIRED');
 need(Array.isArray(record.rulesets)&&record.rulesets.length===2,'RULE_COUNT');
 for(const [i,id] of [28754646,28758248].entries()){
  const r=record.rulesets[i];
  need(equal(r,full(r,id))&&Date.parse(r.updated_at)<=start,'OBSERVATION');
 }
 return true;
}
export function assertEvidenceCommit511({bytes,commit,approvedMain,approvedCode,approvedEvidence,now=Date.now()}){
 need(SHA.test(approvedMain||'')&&SHA.test(approvedCode||'')&&HEX.test(approvedEvidence||''),'APPROVED_PINS');
 need(bytes instanceof Uint8Array&&bytes.length<=16384,'BYTES');
 need(createHash('sha256').update(bytes).digest('hex')===approvedEvidence,'HASH');
 const blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 const record=JSON.parse(Buffer.from(bytes).toString('utf8'));
 assertEvidenceRecord511(record,now);
 need(record.reviewedCodeSha===approvedCode&&commit?.sha===approvedMain&&commit.parents?.length===1&&commit.parents[0].sha===approvedCode,'PARENT');
 need(commit.files?.length===1&&commit.files[0].filename===EVIDENCE_PATH&&['added','modified'].includes(commit.files[0].status)&&commit.files[0].sha===blob,'EVIDENCE_ONLY');
 return record;
}
export function assertVisibleRules511(record,protect,writer,now=Date.now()){
 assertEvidenceRecord511(record,now);
 for(const [i,id] of [28754646,28758248].entries()){
  const actual=[protect,writer][i],expected=record.rulesets[i];
  const {bypass_actors,...visible}=expected;
  need(equal(shape(actual,id),visible),'DRIFT');
  // Missing field is the explicitly accepted trust boundary; a returned field
  // must match in full. Never treat an empty/incorrect array as absent.
  if(Object.hasOwn(actual,'bypass_actors'))need(equal(actual.bypass_actors,bypass_actors),'LIVE_BYPASS');
 }
 return true;
}
