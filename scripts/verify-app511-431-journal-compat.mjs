
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {assertEvidenceCommit511,assertEvidenceRecord511,assertVisibleRules511,makeAdminEvidence511} from './app511-admin-evidence.mjs';
import {assertEffectiveJournalRules431,assertInitContext511,checkApprovedGenesis511,createEmptyGenesis511} from './app511-journal-init.mjs';
import {assertExclusiveJournal431,assertJournalBinding511,journal431,journalRulesetIds511,legacyJournal511,selectJournal511} from './app511-journal-profile.mjs';
import {createWorkerJournal511} from './app511-worker-journal.mjs';

const fixture={...journal431,rulesetIds:[101,102]};
const now=Date.parse('2026-12-08T01:00:00.000Z');
const attempt='00000000-0000-4000-8000-000000000001';
const genesisNonce='00000000-0000-4000-8000-000000000002';
const observedAt=new Date(now).toISOString(),expiresAt=new Date(now+300000).toISOString();
const hash=(bytes,algorithm='sha256')=>createHash(algorithm).update(bytes).digest('hex');
const reviewedCodeSha='a'.repeat(40),approvedMain='b'.repeat(40);
const rules=(id,types,bypass_actors)=>({id,target:'branch',source_type:'Repository',source:'andrawing1212/soridraw-music',
  enforcement:'active',updated_at:observedAt,conditions:{ref_name:{include:[fixture.ref],exclude:[]}},
  rules:types.map(type=>({type})),bypass_actors});
const protect=rules(101,['deletion','non_fast_forward'],[]);
const writer=rules(102,['creation','update'],[{actor_id:6059763,actor_type:'Integration',bypass_mode:'always'}]);
const args={reviewedCodeSha,observedAt,expiresAt,protect,writer,journalAbsent:true,legacyHead:fixture.legacyGenesis,genesisNonce};

assert.throws(()=>journalRulesetIds511({...journal431,rulesetIds:null}),/RULESET_PINS/);
assert.throws(()=>journalRulesetIds511({...fixture,rulesetIds:[legacyJournal511.rulesetIds[0],102]}),/RULESET_PINS/);
assert.throws(()=>journalRulesetIds511({...fixture,rulesetIds:[101,101]}),/RULESET_PINS/);
assert.throws(()=>selectJournal511('arbitrary'),/PROFILE/);
assert.throws(()=>assertInitContext511({APP511_JOURNAL_PROFILE:'431'}),/REPO/);
const context={
  GITHUB_REPOSITORY:'andrawing1212/soridraw-music',GITHUB_REPOSITORY_ID:'1188157610',
  GITHUB_REPOSITORY_OWNER_ID:'268937716',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',
  GITHUB_ACTOR_ID:'268937716',GITHUB_RUN_ATTEMPT:'1',
  GITHUB_WORKFLOW_REF:'andrawing1212/soridraw-music/.github/workflows/app511-journal-init-431.yml@refs/heads/main',
  GITHUB_WORKFLOW_SHA:approvedMain,GITHUB_SHA:approvedMain,APP511_APPROVED_MAIN:approvedMain,
  APP511_APPROVED_CODE:reviewedCodeSha,APP511_APPROVED_EVIDENCE:'c'.repeat(64),
  APP511_APPROVED_PLAN:fixture.digest,APP511_CONFIRM:'INITIALIZE_EMPTY_JOURNAL_ONLY_ADMIN_FREEZE',APP511_JOURNAL_PROFILE:'431',
};
assert.throws(()=>assertInitContext511(context),/APPROVED_GENESIS/);
const fullContext={...context,APP511_APPROVED_GENESIS:'d'.repeat(40)};
assert.equal(assertInitContext511(fullContext),journal431);
assert.throws(()=>assertInitContext511({...fullContext,APP511_APPROVED_MAIN:undefined}),/APPROVED_MAIN/);
assert.throws(()=>assertInitContext511({...fullContext,APP511_APPROVED_EVIDENCE:undefined}),/APPROVAL/);
assert.throws(()=>createWorkerJournal511({cwd:'unused',sourceSha:fixture.source,planDigest:fixture.digest,genesisSha:reviewedCodeSha}),/REF_PLAN/);
assert.throws(()=>createWorkerJournal511({cwd:'unused',sourceSha:fixture.source,planDigest:fixture.digest,genesisSha:reviewedCodeSha,
  profileId:'431',journalRef:fixture.ref}),/EXCLUSIVE_AUTHORITY/);
assert.doesNotThrow(()=>assertJournalBinding511(fixture,fixture.ref,fixture.source,fixture.digest));
assert.throws(()=>assertJournalBinding511(fixture,legacyJournal511.ref,fixture.source,fixture.digest),/REF_PLAN/);
assert.throws(()=>assertJournalBinding511(fixture,fixture.ref,fixture.source,legacyJournal511.digest),/REF_PLAN/);

const effective=[...protect.rules.map(rule=>({...rule,ruleset_id:protect.id})),
  ...writer.rules.map(rule=>({...rule,ruleset_id:writer.id}))];
assert.doesNotThrow(()=>assertEffectiveJournalRules431(effective,fixture));
assert.throws(()=>assertEffectiveJournalRules431(effective.slice(1),fixture),/EFFECTIVE_RULES/);
assert.throws(()=>assertEffectiveJournalRules431([...effective,{type:'update',ruleset_id:77}],fixture),/EFFECTIVE_RULES/);

const evidence=makeAdminEvidence511(args,fixture);
assert.equal(evidence.journalRef,fixture.ref);
assert.doesNotThrow(()=>assertVisibleRules511(evidence,protect,writer,now,fixture));
assert.throws(()=>assertEvidenceRecord511(evidence,now,legacyJournal511),/PIN/);
assert.throws(()=>assertEvidenceRecord511({...evidence,journalRef:legacyJournal511.ref},now,fixture),/JOURNAL_PINS/);
assert.throws(()=>assertEvidenceRecord511({...evidence,planDigest:legacyJournal511.digest},now,fixture),/PIN/);
assert.throws(()=>assertEvidenceRecord511({...evidence,legacyHead:approvedMain},now,fixture),/JOURNAL_PINS/);
assert.throws(()=>assertVisibleRules511(evidence,{...protect,rules:[{type:'deletion'}]},writer,now,fixture),/RULE_SHAPE/);
assert.throws(()=>assertVisibleRules511(evidence,protect,{...writer,rules:[{type:'update'}]},now,fixture),/RULE_SHAPE/);
assert.throws(()=>assertVisibleRules511(evidence,protect,{...writer,bypass_actors:[]},now,fixture),/LIVE_BYPASS/);
assert.throws(()=>makeAdminEvidence511({...args,writer:{...writer,conditions:legacyJournal511.ref}},fixture),/RULE_SCOPE/);
assert.throws(()=>assertEvidenceRecord511(evidence,Date.parse(expiresAt),fixture),/EXPIRED/);

const bytes=Buffer.from(JSON.stringify(evidence));
const blob=hash(Buffer.concat([Buffer.from('blob '+bytes.length+'\0'),bytes]),'sha1');
const approvedEvidence=hash(bytes);
const commit={sha:approvedMain,parents:[{sha:reviewedCodeSha}],files:[{filename:fixture.evidencePath,status:'added',sha:blob}]};
const commitInput={bytes,commit,approvedMain,approvedCode:reviewedCodeSha,approvedEvidence,now,profile:fixture};
assert.deepEqual(assertEvidenceCommit511(commitInput),evidence);
assert.throws(()=>assertEvidenceCommit511({...commitInput,approvedMain:undefined}),/APPROVED_PINS/);
assert.throws(()=>assertEvidenceCommit511({...commitInput,approvedEvidence:undefined}),/APPROVED_PINS/);
assert.throws(()=>assertEvidenceCommit511({...commitInput,commit:{...commit,files:[{...commit.files[0],filename:legacyJournal511.evidencePath}]} }),/EVIDENCE_ONLY/);

const lease={verified:true,ref:fixture.ref,planDigest:fixture.digest,attempt,fenceId:'f'.repeat(64),expiresAt:now+10000};
assert.doesNotThrow(()=>assertExclusiveJournal431([lease],attempt,now));
for(const leases of [undefined,[],[lease,lease],[lease,{...lease,ref:legacyJournal511.ref}],[{...lease,verified:false}]]){
  assert.throws(()=>assertExclusiveJournal431(leases,attempt,now),/EXCLUSIVE_AUTHORITY/);
}
assert.throws(()=>assertExclusiveJournal431([lease],attempt,lease.expiresAt),/EXCLUSIVE_AUTHORITY/);

const root=realpathSync(tmpdir());
const first=realpathSync(mkdtempSync(join(root,'app511-431-first-')));
const second=realpathSync(mkdtempSync(join(root,'app511-431-second-')));
assert.equal(dirname(first),root);
assert.equal(dirname(second),root);
try{
  const genesis=createEmptyGenesis511(first,{profile:fixture,evidence});
  assert.equal(createEmptyGenesis511(second,{profile:fixture,evidence}),genesis);
  assert.doesNotThrow(()=>checkApprovedGenesis511(genesis,{APP511_APPROVED_GENESIS:genesis},fixture));
  assert.throws(()=>checkApprovedGenesis511(genesis,{},fixture),/GENESIS_APPROVAL_MISMATCH/);
  assert.throws(()=>checkApprovedGenesis511(genesis,{APP511_APPROVED_GENESIS:approvedMain},fixture),/GENESIS_APPROVAL_MISMATCH/);
  const record=JSON.parse(execFileSync('git',['show','-s','--format=%B',genesis],{cwd:first,encoding:'utf8'}));
  assert.deepEqual(record,{schema:511,kind:'worker-transition-journal',sourceSha:fixture.source,
    planDigest:fixture.digest,journalRef:fixture.ref,state:null,nonce:genesisNonce});
  assert.throws(()=>createEmptyGenesis511(first,{profile:fixture,evidence:{...evidence,genesisNonce:null}}),/JOURNAL_PINS/);
  const legacy=createEmptyGenesis511(second);
  const old=JSON.parse(execFileSync('git',['show','-s','--format=%B',legacy],{cwd:second,encoding:'utf8'}));
  assert.equal(old.planDigest,legacyJournal511.digest);
  assert.equal(old.state,null);
  assert.equal(Object.hasOwn(old,'journalRef'),false);
}finally{
  for(const dir of [first,second])rmSync(dir,{recursive:true,force:true});
}

const template=readFileSync(new URL('./app511-journal-init-431.workflow.yml',import.meta.url),'utf8');
assert.ok(template.includes('app511-journal-init-431.yml@refs/heads/main'));
assert.ok(template.includes(fixture.digest));
assert.ok(template.indexOf('--preflight') < template.indexOf('create-github-app-token@'));
assert.ok(template.includes('approved_genesis_sha'));
console.log('APP511_431_JOURNAL_COMPAT_PASS; INITIALIZATION_NOT_AUTHORIZED; RELEASE_HOLD; CLOUD_WRITES=0');
