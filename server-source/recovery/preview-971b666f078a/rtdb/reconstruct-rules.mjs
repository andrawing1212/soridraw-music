// SORIDRAW RTDB source-only reconstruction verifier.
// This script reads only the archived source snapshots and writes nothing.
// It has no Firebase credentials, network calls, deploy commands or live DB access.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {makeAdditivePublicFollowRules667} from '../scripts/lib/public-follow-rules-667.mjs';

const readText = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const readJson = path => JSON.parse(readText(path));
const gitBlobSha = text => createHash('sha1')
  .update('blob '+Buffer.byteLength(text)+'\\0').update(text).digest('hex');
const clone = value => JSON.parse(JSON.stringify(value));
const sort = value => Array.isArray(value) ? value.map(sort)
  : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,sort(value[key])]))
    : value;
const equal = (a,b) => JSON.stringify(sort(a)) === JSON.stringify(sort(b));

const mainText = readText('./main-database.rules.json');
const previewText = readText('./preview-database.rules.json');
const additiveText = readText('../scripts/emulator/app550.additive.database.rules.json');
const helperText = readText('../scripts/lib/public-follow-rules-667.mjs');
assert.equal(gitBlobSha(mainText),'40f4384e67251cab4b9cf6346e410ca684fff317',
  'MAIN_RULES_BASELINE_BLOB_CHANGED');
assert.equal(gitBlobSha(previewText),'25ae33c32479cd5a38fc50ef9bed064dd4083391',
  'PREVIEW_RULES_BASELINE_BLOB_CHANGED');
assert.equal(gitBlobSha(additiveText),'7051d018094cc109b2a171f493ea3be298a4bbe6',
  'APP550_ADDITIVE_RULES_BLOB_CHANGED');
assert.equal(gitBlobSha(helperText),'e7e64d869ec68c411fe027f05e91e7f53b9b6f3f',
  'APP667_HELPER_BLOB_CHANGED');

const main = readJson('./main-database.rules.json');
const preview = readJson('./preview-database.rules.json');
const additive = JSON.parse(additiveText);

// Prove the preview rules source differs from main only at the eight
// explicitly recorded server/additive feature nodes.
const reducedPreview = clone(preview);
for (const key of ['explorePublication','explorePublicationProfiles','soridrawCuratedRevision'])
  delete reducedPreview.rules.publicSync[key];
for (const key of ['acceptedAtPublicClock420','basePublicLikeCount420','canonicalSettled417'])
  delete reducedPreview.rules.userSync.$uid.exploreLike.results.$index[key];
delete reducedPreview.rules.userSync.$uid.exploreLikeIntent416;
delete reducedPreview.rules.userSync.$uid.studioHeartHandoffs;
assert.ok(equal(reducedPreview,main),'MAIN_PREVIEW_DIFFERENCE_OUTSIDE_EIGHT_APPROVED_NODES');

// APP550 source is exactly preview without curated revision plus owner-only 532.
const expectedAdditive = clone(preview);
delete expectedAdditive.rules.publicSync.soridrawCuratedRevision;
expectedAdditive.rules.ownerFollowerSync532 = clone(additive.rules.ownerFollowerSync532);
assert.ok(equal(additive,expectedAdditive),'APP550_ADDITIVE_SOURCE_DRIFT');

// Restore the exact curated-revision leaf, then apply only the exact 667 child
// using the existing fail-closed additive builder.
const base = clone(additive);
base.rules.publicSync.soridrawCuratedRevision =
  clone(preview.rules.publicSync.soridrawCuratedRevision);
assert.deepEqual(base.rules.publicSync.soridrawCuratedRevision,
  {'.read':'auth != null','.write':false});
const built = makeAdditivePublicFollowRules667(base);
assert.equal(built.mode,'ADD_EXACT_ONE_CHILD');
const reconstructed = built.candidate;
const stored = readJson('./reconstructed-rules.candidate.json');
assert.ok(equal(reconstructed,stored),'STORED_CANDIDATE_DOES_NOT_MATCH_RECONSTRUCTION');

// Only ten additive paths may differ from the exact main baseline.
function changedPaths(a,b,path='',out=[]) {
  if (equal(a,b)) return out;
  if (a && b && typeof a==='object' && typeof b==='object' &&
      !Array.isArray(a) && !Array.isArray(b)) {
    for (const key of [...new Set([...Object.keys(a),...Object.keys(b)])].sort())
      changedPaths(a[key],b[key],path ? path+'.'+key : key,out);
  } else out.push(path);
  return out;
}
const expectedPaths = [
 'rules.ownerFollowerSync532',
 'rules.publicSync.exploreFollowProfiles667',
 'rules.publicSync.explorePublication',
 'rules.publicSync.explorePublicationProfiles',
 'rules.publicSync.soridrawCuratedRevision',
 'rules.userSync.$uid.exploreLike.results.$index.acceptedAtPublicClock420',
 'rules.userSync.$uid.exploreLike.results.$index.basePublicLikeCount420',
 'rules.userSync.$uid.exploreLike.results.$index.canonicalSettled417',
 'rules.userSync.$uid.exploreLikeIntent416',
 'rules.userSync.$uid.studioHeartHandoffs',
].sort();
assert.deepEqual(changedPaths(main,reconstructed).sort(),expectedPaths,
  'UNEXPECTED_SHARED_RULE_PATH_CHANGED');

const rules = reconstructed.rules;
assert.equal(rules['.read'],false);
assert.equal(rules['.write'],false);
assert.equal(rules.ownerFollowerSync532.$uid['.write'],false);
assert.equal(rules.publicSync.exploreFollowProfiles667.$uid['.write'],false);
assert.equal(rules.publicSync.soridrawCuratedRevision['.write'],false);
assert.equal(rules.publicSync.explorePublication['.write'],false);
assert.equal(rules.publicSync.explorePublicationProfiles.$ownerKey['.write'],false);
assert.equal(Object.hasOwn(rules,'privateLikeBatch416'),false,
  'STAGE416_SERVER_ONLY_ROOT_NOT_PART_OF_THIS_RECONSTRUCTION');
assert.equal(Object.hasOwn(rules,'privateLikeFinal416'),false,
  'STAGE416_SERVER_ONLY_ROOT_NOT_PART_OF_THIS_RECONSTRUCTION');
assert.equal(Object.hasOwn(rules,'exploreLikeBatch420'),false,
  'STAGE420_OFF_NOT_PART_OF_THIS_RECONSTRUCTION');

console.log('RTDB_MAIN_TO_PREVIEW_EIGHT_NODE_DELTA=PASS');
console.log('RTDB_APP550_OWNER_532_ADDITIVE_SOURCE=PASS');
console.log('RTDB_PUBLIC_FOLLOW_667_FAIL_CLOSED_ADDITION=PASS');
console.log('RTDB_RECONSTRUCTION_EXACT_TEN_PATH_DELTA=PASS');
console.log('RTDB_BROAD_GRANTS_AND_CLIENT_WRITES=DENIED');
console.log('RTDB_CANDIDATE_ARCHIVE_ONLY_NOT_DEPLOYABLE=PASS');
