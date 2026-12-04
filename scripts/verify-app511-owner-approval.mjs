import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeOwnerApprovalPort511,createOwnerApprovedApp511Execution} from './app511-owner-approval.mjs';
const sourceSha='971b666f078a310b79971da518b18a4fde4d26af';
const planDigest='2b91c7a9a5a00077598461b30c3335befb821ecff326d39d9129af46fd51f813';
const attempt='a0000000-0000-4000-8000-000000000001',phase='COMPATIBLE_OFF',commentId=123;
const evidenceBytes=Buffer.from('synthetic exact phase evidence'),evidenceDigest=createHash('sha256').update(evidenceBytes).digest('hex');
const token='synthetic-test-read-token-not-a-secret',url='https://api.github.com/repos/andrawing1212/soridraw-music/issues/comments/123';
const original={id:commentId,issue_url:'https://api.github.com/repos/andrawing1212/soridraw-music/issues/1538',
 user:{id:268937716,type:'User'},author_association:'OWNER',performed_via_github_app:null,
 created_at:'2026-12-04T20:00:00Z',updated_at:'2026-12-04T20:00:00Z',
 body:['/app511-worker-transition',phase,attempt,sourceSha,planDigest,evidenceDigest].join(' ')};
let comment=structuredClone(original),status=200,calls=0;
const request=async(u,o)=>{calls++;assert.equal(u,url);assert.equal(o.method,'GET');assert.equal(o.redirect,'error');
 assert.equal(o.headers.Authorization,'Bearer '+token);return {ok:status===200,json:async()=>structuredClone(comment)};};
const options={sourceSha,planDigest,attempt,approvals:[{phase,commentId,evidenceBytes}],token,request};
const verify=makeOwnerApprovalPort511(options),ctx={attempt,planDigest,sourceSha,phase};
const p=await verify(ctx);assert.equal(p.verified,true);assert.equal(p.evidenceDigest,evidenceDigest);assert.equal(p.phase,phase);
assert.match(p.approvalId,/^[a-f0-9]{64}$/);assert.deepEqual(await verify(ctx),p);
const before=calls;
for(const delta of [{phase:'ADMISSION_ON'},{phase:'RECOVER'},{sourceSha:'1'.repeat(40)},{planDigest:'2'.repeat(64)},{attempt:'b0000000-0000-4000-8000-000000000002'}])assert.equal(await verify({...ctx,...delta}),null);
assert.equal(calls,before);
for(const delta of [{user:{id:2,type:'User'}},{author_association:'MEMBER'},{performed_via_github_app:{id:1}},
 {issue_url:'https://api.github.com/repos/andrawing1212/soridraw-music/issues/1539'},
 {updated_at:'2026-12-04T20:01:00Z'},{body:original.body+'\n'},{id:124}]){
 comment={...original,...delta};assert.equal(await verify(ctx),null);
}
comment=structuredClone(original);status=403;assert.equal(await verify(ctx),null);status=200;
const changed=makeOwnerApprovalPort511({...options,approvals:[{phase,commentId,evidenceBytes:Buffer.from('different')}]});
assert.equal(await changed(ctx),null);
assert.throws(()=>makeOwnerApprovalPort511({...options,approvals:[...options.approvals,{phase:'RECOVER',commentId,evidenceBytes}]}),/APPROVAL_RECORD/);
assert.throws(()=>createOwnerApprovedApp511Execution({controls:{verifyApproval(){}}}),/NO_APPROVAL_OVERRIDE/);
assert.throws(()=>createOwnerApprovedApp511Execution({plan:{sourceSha},digest:planDigest,attempt,approvals:options.approvals,githubReadToken:token,controls:{}}),/MISSING_verifyPreconditions/);
console.log('APP511_OWNER_APPROVAL_PORT_DELTA=PASS; SYNTHETIC_HTTP_ONLY; LIVE_AUTHORITY_AND_RELEASE=NOT_PROVEN');
