// Shared owner-follow candidate contract; source-only and OFF.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

assert.deepEqual(process.argv.slice(2), ['--source-only'],
  'APP585_EXPLICIT_SOURCE_ONLY_REQUIRED');
const read=p=>readFileSync(p,'utf8');
const original=JSON.parse(read('database.rules.json')).rules;
const proposed=JSON.parse(read('scripts/emulator/app550.additive.database.rules.json')).rules;
const isolated=JSON.parse(read('scripts/emulator/app533.database.rules.json')).rules;
// Historical APP550 snapshot predates the separately scoped curated signal.
// Verify the precise additive sibling and then compare every old rule unchanged.
if(Object.hasOwn(original.publicSync,'soridrawCuratedRevision')){
  assert.deepEqual(original.publicSync.soridrawCuratedRevision,{'.read':'auth != null','.write':false},
    'APP1526_EXACT_CURATED_RULE');
  assert.equal(Object.hasOwn(proposed.publicSync,'soridrawCuratedRevision'),false,
    'APP585_HISTORICAL_OWNER_SNAPSHOT_MUST_NOT_INSTALL_CURATED_RULE');
  delete original.publicSync.soridrawCuratedRevision;
}
assert.equal(JSON.parse(read('firebase.json')).database.rules,'database.rules.json');
assert.equal(original['.read'],false);
assert.equal(original['.write'],false);
assert.equal(Object.hasOwn(original,'ownerFollowerSync532'),false);
assert.deepEqual(Object.keys(proposed).sort(),
  [...Object.keys(original),'ownerFollowerSync532'].sort());
for(const [k,v] of Object.entries(original))
  assert.deepEqual(proposed[k],v,'APP585_ORIGINAL_RULE_CHANGED_'+k);
assert.deepEqual(proposed.ownerFollowerSync532,isolated.ownerFollowerSync532);
const owner=proposed.ownerFollowerSync532?.$uid;
assert.equal(owner?.['.write'],false);
for(const guard of ['auth.uid === $uid','soridrawFollowEpoch532',
  "data.child('authEpoch')",'!data.exists()'])
  assert.ok(owner['.read'].includes(guard),'OWNER_GUARD_MISSING_'+guard);
console.log('APP585_ONLY_OWNER_PRIVATE_RULE_ADDED=PASS');

const sql=read('cloudflare/explore-worker/candidates/570-owner-follow-do-epoch-minimal-off.sql')
  .replace(/--.*$/gm,'').trim();
const ddl=sql.split(';').map(x=>x.trim()).filter(Boolean);
assert.equal(ddl.length,2);
assert.match(ddl[0],/^ALTER TABLE profile_stats ADD COLUMN owner_follow_auth_epoch_532\s+TEXT NOT NULL DEFAULT ''$/i);
assert.match(ddl[1],/^ALTER TABLE profile_stats ADD COLUMN owner_follow_auth_created_at_ms_544\s+INTEGER NOT NULL DEFAULT 0$/i);
assert.doesNotMatch(sql,/\b(CHECK|TRIGGER|INDEX|UPDATE|INSERT|DELETE|CREATE|DROP)\b/i);
console.log('APP585_TWO_DORMANT_D1_COLUMNS_NO_BACKFILL=PASS');

const config=JSON.parse(read('cloudflare/explore-worker/canonical/wrangler.preview.jsonc'));
assert.equal(config.name,'soridraw-explore-preview');
assert.deepEqual(config.triggers?.crons,['37 * * * *']);
assert.deepEqual(config.durable_objects?.bindings,[
  {name:'EXPLORE_LIKE_BATCH_SCHEDULER',class_name:'ExploreLikeBatchScheduler103'},
  {name:'OWNER_FOLLOW_RECOVERY_557',class_name:'OwnerFollowerRecovery557'}
]);
assert.deepEqual(config.migrations,[
  {tag:'v1',new_sqlite_classes:['ExploreLikeBatchScheduler103']},
  {tag:'v2',new_sqlite_classes:['OwnerFollowerRecovery557']}
]);
for(const key of [
 'SORIDRAW_OWNER_FOLLOW_W2_PUSH_555','SORIDRAW_OWNER_FOLLOW_BIND_544',
 'SORIDRAW_OWNER_FOLLOW_AUTH_PROOF_547','SORIDRAW_OWNER_FOLLOW_PUSH_532',
 'SORIDRAW_OWNER_FOLLOW_CANARY_UID_574','SORIDRAW_OWNER_FOLLOW_ENDPOINT_539'
])assert.equal(config.vars?.[key],undefined,'APP585_LIVE_VARIABLE_'+key);
const entry=read('cloudflare/explore-worker/canonical/preview-entry.js');
assert.ok(entry.includes("export {OwnerFollowerRecovery557} from '../runtime/owner-follow-do-557.mjs';"));
assert.ok(entry.includes('APP557_OWNER_PRECOMMIT_COMPILED_OPEN &&'));
assert.ok(entry.includes('APP555_OWNER_POSTCOMMIT_W2_COMPILED_OPEN &&'));
const off=(path,name)=>assert.match(read(path),
 new RegExp('export const '+name+'\\s*=\\s*false\\s*;'),
 'APP585_COMPILED_GATE_OPEN_'+name);
for(const [path,flag] of [
 ['owner-follow-precommit-557.mjs','APP557_OWNER_PRECOMMIT_COMPILED_OPEN'],
 ['owner-follow-postcommit-555.mjs','APP555_OWNER_POSTCOMMIT_W2_COMPILED_OPEN'],
 ['owner-follow-recovery-556.mjs','OWNER_FOLLOW_RECOVERY_556_COMPILED_OPEN'],
 ['owner-follow-do-557.mjs','APP564_OWNER_FOLLOW_DO_BRIDGE_COMPILED_OPEN'],
 ['owner-follow-http-539.mjs','APP539_WORKER_HTTP_BRIDGE_COMPILED_OPEN'],
 ['owner-follow-enrollment-544.mjs','APP544_OWNER_EPOCH_BIND_COMPILED_OPEN'],
 ['owner-follow-current-auth-547.mjs','OWNER_FOLLOW_AUTH_PROOF_547_COMPILED_OPEN']
])off('cloudflare/explore-worker/runtime/'+path,flag);
// APP633: browser compiles ON only for the approved UID and explicit
// PREVIEW QA URL. Canonical/Functions source stays unchanged and still OFF.
for(const flag of ['EXPLORE_OWNER_FOLLOW_REALTIME_542_ENABLED',
 'APP575_OWNER_CANARY_BOOTSTRAP_ENABLED'])
 assert.match(read('src/services/exploreOwnerFollowerSync542.ts'),
  new RegExp('export const '+flag+'\\s*=\\s*true\\s*;'),
  'APP633_EXPECT_CANARY_CLIENT_ON_'+flag);
for(const [path,flag] of [
 ['exploreOwnerFollowerWebhook542.ts','APP542_OWNER_HTTP_COMPILED_OPEN'],
 ['ownerFollowEnrollment544.ts','APP544_ENROLLMENT_COMPILED_OPEN'],
 ['ownerFollowAuthProof547.ts','APP547_AUTH_PROOF_COMPILED_OPEN']
])off('functions/src/'+path,flag);
const clientCanary=read('src/services/exploreOwnerFollowerSync542.ts');
assert.ok(clientCanary.includes('!isApp608OwnerCanaryVisible(uid)'),
 'APP633_PINNED_OWNER_PREVIEW_CANARY_GATE_MISSING');
assert.ok(clientCanary.indexOf('!isApp608OwnerCanaryVisible(uid)')<
 clientCanary.indexOf('const principal=auth.currentUser'),
 'APP591_CANARY_GATE_MUST_PRECEDE_AUTH_READ');
// APP658/659: exact PREVIEW host and explicit canary enrollment are in
// the tested tab helper; passive listening on ordinary PREVIEW is intentional.
const tabHelper=read('src/lib/ownerFollowCanaryTab634.ts');
assert.ok(tabHelper.includes("const PREVIEW_HOST_634='preview.soridraw.com'"),
 'APP591_PREVIEW_HOST_REQUIRED');
assert.ok(tabHelper.includes("new URLSearchParams(search).get('ownerFollowCanary')==='1'"),
 'APP591_EXPLICIT_URL_REQUIRED');
assert.ok(clientCanary.includes('hasExplicitOwnerFollowTabOptIn634()'),
 'APP591_CANARY_ENROLLMENT_EXPLICIT_ONLY');
assert.ok(clientCanary.includes('APP659_GENERAL_PREVIEW_OWNERS_ENABLED=true'),
 'APP660_GENERAL_PREVIEW_OWNER_CLIENT_RELEASE');
console.log('APP660_PREVIEW_GENERAL_CLIENT_SCOPE=PASS');
const index=read('functions/src/index.ts');
assert.ok(index.includes('databaseURL: "https://soridraw-app-866a5-default-rtdb.firebaseio.com"'));
for(const fn of ['publishExploreOwnerFollower542',
 'enrollOwnerFollow544Candidate','verifyOwnerFollowEpoch547Candidate'])
 assert.ok(index.includes('export {'+fn+'} from '),'APP585_FUNCTION_EXPORT_MISSING_'+fn);
const qa=read('functions/qa577/src/index.ts');
assert.ok(qa.includes("initializeApp({projectId:'soridraw-app',databaseURL:plan.databaseURL}"));
assert.doesNotMatch(qa,/from ['"].*\.\.\/\.\.\/src\/index/);
const sender=read('cloudflare/explore-worker/runtime/owner-follow-http-539.mjs');
assert.ok(sender.includes(
 'https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/publishExploreOwnerFollower542'));
console.log('APP633_OWNER_ONLY_CLIENT_ON_FUNCTIONS_SOURCE_OFF=PASS');
console.log('APP585_QA_AND_SHARED_PROJECTS_SEPARATE=PASS');
console.log('APP585_SOURCE_CANDIDATE_VALID=PASS');
console.log('APP585_SHARED_RELEASE=NO_GO_REQUIRES_LIVE_VERIFICATION_APPROVAL');
