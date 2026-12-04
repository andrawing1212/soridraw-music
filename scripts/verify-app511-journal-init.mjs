// New initialization guards and local root creation only. No real auth or remote calls.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {REPO,REF,SOURCE,DIGEST,assertInitContext511,assertRules511,createEmptyGenesis511} from './app511-journal-init.mjs';
const sha='1'.repeat(40);
const context={GITHUB_REPOSITORY:REPO,GITHUB_REPOSITORY_ID:'1188157610',GITHUB_REPOSITORY_OWNER_ID:'268937716',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_ACTOR_ID:'268937716',GITHUB_RUN_ATTEMPT:'1',GITHUB_WORKFLOW_REF:REPO+'/.github/workflows/app511-journal-init.yml@refs/heads/main',GITHUB_WORKFLOW_SHA:sha,GITHUB_SHA:sha,APP511_APPROVED_MAIN:sha,APP511_APPROVED_PLAN:DIGEST,APP511_APPROVED_CODE:'2'.repeat(40),APP511_APPROVED_EVIDENCE:'3'.repeat(64),APP511_CONFIRM:'INITIALIZE_EMPTY_JOURNAL_ONLY_ADMIN_FREEZE'};
assert.doesNotThrow(()=>assertInitContext511(context));
for(const key of Object.keys(context))assert.throws(()=>assertInitContext511({...context,[key]:'wrong'}),/APP511_INIT_HOLD/);
assert.throws(()=>assertInitContext511({...context,APP511_CONFIRM:'INITIALIZE_EMPTY_JOURNAL_ONLY'}),/APP511_INIT_HOLD_APPROVAL/);
console.log('APP511_INIT_A_APPROVAL_CONTEXT=PASS; SYNTHETIC_ONLY');
if(process.argv.includes('--context-only'))process.exit(0);
const rules=(id,types,bypass_actors)=>({id,enforcement:'active',conditions:{ref_name:{include:[REF],exclude:[]}},rules:types.map(type=>({type})),bypass_actors});
const protect=rules(28754646,['deletion','non_fast_forward'],[]),writer=rules(28758248,['update'],[{actor_type:'Integration',actor_id:6059763,bypass_mode:'always'}]);
assert.doesNotThrow(()=>assertRules511(protect,writer));
for(const p of [{...protect,enforcement:'disabled'},{...protect,bypass_actors:writer.bypass_actors},{...protect,rules:[{type:'deletion'}]}])assert.throws(()=>assertRules511(p,writer),/PROTECTION/);
for(const w of [{...writer,bypass_actors:[]},{...writer,bypass_actors:[{...writer.bypass_actors[0],actor_id:1}]},{...writer,conditions:{ref_name:{include:['refs/heads/*'],exclude:[]}}}])assert.throws(()=>assertRules511(protect,w),/WRITER/);
const root=mkdtempSync(join(tmpdir(),'app511-init-test-'));
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
try{
 const first=createEmptyGenesis511(root),second=createEmptyGenesis511(root);
 assert.notEqual(first,second);
 assert.equal(git('rev-list','--parents','-n','1',first),first);
 assert.equal(git('rev-parse',first+'^{tree}'),'4b825dc642cb6eb9a060e54bf8d69288fbee4904');
 const record=JSON.parse(git('show','-s','--format=%B',first));
 assert.equal(record.state,null);assert.equal(record.sourceSha,SOURCE);assert.equal(record.planDigest,DIGEST);
 assert.equal(git('for-each-ref'),'');
 // Two unrelated unique roots cannot fast-forward each other.
 assert.throws(()=>git('merge-base','--is-ancestor',first,second));
}finally{rmSync(root,{recursive:true,force:true});}
console.log('APP511_INIT_GUARDS_AND_EMPTY_ROOT=PASS; LOCAL_ONLY; NO_AUTH; NO_REF_CREATION');
