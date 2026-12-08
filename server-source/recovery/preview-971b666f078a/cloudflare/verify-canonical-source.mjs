// SORIDRAW Explore Worker canonical source fingerprint verifier.
// Read-only local source check. No network, Cloudflare API, secret or deploy access.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
const gitBlobSha = text => createHash('sha1')
  .update('blob '+Buffer.byteLength(text)+'\\0').update(text).digest('hex');
const sha256 = text => createHash('sha256').update(text,'utf8').digest('hex');

const main = {
 entry: read('./main-canonical/preview-entry.js'),
 worker: read('./main-canonical/preview-worker.js'),
 base: read('./main-canonical/source-base.json'),
 shaFile: read('./main-canonical/source-sha256.txt'),
 wrangler: read('./main-canonical/wrangler.preview.jsonc'),
};
const preview = {
 entry: read('./explore-worker/canonical/preview-entry.js'),
 worker: read('./explore-worker/canonical/preview-worker.js'),
 base: read('./explore-worker/canonical/source-base.json'),
 shaFile: read('./explore-worker/canonical/source-sha256.txt'),
 wrangler: read('./explore-worker/canonical/wrangler.preview.jsonc'),
};
main.sha=main.shaFile.trim();
preview.sha=preview.shaFile.trim();
const pins = [
 [main.entry,'ca1c975bd13aa22f245fc67009527e1c230873c1'],
 [main.worker,'8f800e685b30a035dfc50dabe11db131bf638a22'],
 [main.base,'9b12dd1a4d0d711f0cefdabdd6896c6717d82da8'],
 [main.shaFile,'e681fb70898184ce9985e7057e923c24efb87777'],
 [main.wrangler,'a89d93622208a6feff794da59cf06daeffdf4507'],
 [preview.entry,'23b38dc0222ba3d6433e40d64450e90576f98127'],
 [preview.worker,'229140eb8bb4149d696180f2c08fcc31fd22c4e7'],
 [preview.base,'9b12dd1a4d0d711f0cefdabdd6896c6717d82da8'],
 [preview.shaFile,'90f2924b5f8ae1fbecc67ee7006ee243b1456931'],
 [preview.wrangler,'2d0dc01a782c2daf4110d2a053588165f790bd2f'],
];
for (const [content,expected] of pins)
 assert.equal(gitBlobSha(content),expected,'CANONICAL_SOURCE_BLOB_PIN_MISMATCH');
assert.equal(sha256(main.worker),main.sha,'MAIN_CANONICAL_SHA256_MISMATCH');
assert.equal(sha256(preview.worker),preview.sha,'PREVIEW_CANONICAL_SHA256_MISMATCH');
assert.notEqual(main.sha,preview.sha,'MAIN_AND_PREVIEW_CANONICAL_MUST_NOT_BE_ASSUMED_EQUAL');
assert.equal(main.base,preview.base,'SOURCE_BASE_METADATA_DIVERGED');

const patch = name => read('./explore-worker/patches/'+name);
const patchPins = [
 ['034-explore-like-user-batch.mjs','dffe9853b1ebb4d53d8d99e6726c2aef450464aa'],
 ['035-explore-like-deferred-aggregate-runtime.mjs','e1ad834ecde9d0008cab4a144cd348f625040d57'],
 ['035-explore-like-deferred-aggregate.mjs','d8c3163f1b17be2b722090a8bcd9946f6e2c9126'],
 ['097-follow-abuse-guard.mjs','31342564b00e6d1c7d0aeda568bd3ea387244bae'],
 ['099-stage416-public-window-defer.mjs','935d7a22f1b8cb91705bf097fe6bbebc0fdfeafd'],
 ['100-music-note-next-song-legacy-parity.mjs','81ca10f31ac724104ae062160086920460685e26'],
 ['101-publication-live-convergence.mjs','de7bad7b01f81af57d6bffafbd93381d7c9652d6'],
 ['102-music-note-content-only-511.mjs','23f915030102d8377cbba4c6ad7d59aebec780ba'],
 ['103-track-catalog-writer.mjs','20b1ec5ebe21bf0714581389132659dd2cc664fe'],
];
for (const [name,expected] of patchPins)
 assert.equal(gitBlobSha(patch(name)),expected,'PATCH_SOURCE_BLOB_PIN_MISMATCH_'+name);

const workerMarkers = [
 ['034-explore-like-user-batch.mjs','SORIDRAW_EXPLORE_LIKE_USER_BATCH_034_20260911'],
 ['035-explore-like-deferred-aggregate.mjs','SORIDRAW_EXPLORE_LIKE_DEFERRED_AGGREGATE_035_20260911'],
 ['097-follow-abuse-guard.mjs','SORIDRAW_FOLLOW_ABUSE_GUARD_380_20261007'],
 ['099-stage416-public-window-defer.mjs','SORIDRAW_STAGE416_EXACT_PUBLIC_CHANGED_IDS_440_20261014'],
 ['100-music-note-next-song-legacy-parity.mjs','SORIDRAW_MUSIC_NOTE_LEGACY_NEXT_SONG_PARITY_427_20261018'],
 ['101-publication-live-convergence.mjs','SORIDRAW_PUBLICATION_LIVE_CONVERGENCE_432_20261019'],
];
for (const [file,marker] of workerMarkers)
 assert.ok(preview.worker.includes(marker),'PREVIEW_PATCH_MARKER_MISSING_'+file);

const p102=patch('102-music-note-content-only-511.mjs');
const p103=patch('103-track-catalog-writer.mjs');
const m102=p102.match(/const before='([a-f0-9]{64})',after='([a-f0-9]{64})'/);
const before103=p103.match(/const before = '([a-f0-9]{64})'/);
const after103=p103.match(/const after = '([a-f0-9]{64})'/);
assert.ok(m102 && before103 && after103,'PATCH_102_103_DIGEST_CHAIN_MISSING');
assert.equal(m102[1],'916550ff8534e5c0e0fb2378c1648e736b184854258b626113c7ad8f2f041f88');
assert.equal(m102[2],'8538d7cf237890f5719f2667f0fad4605babd741c8bbe472711aa63409f76be5');
assert.equal(before103[1],m102[2],'PATCH_102_TO_103_HANDOFF_MISMATCH');
assert.equal(after103[1],preview.sha,'PATCH_103_FINAL_CANONICAL_MISMATCH');
assert.ok(main.wrangler.includes('"name": "soridraw-explore-preview"'));
assert.ok(preview.wrangler.includes('"name": "soridraw-explore-preview"'));

console.log('MAIN_CANONICAL_BLOB_AND_SHA256=PASS');
console.log('PREVIEW_CANONICAL_BLOB_AND_SHA256=PASS');
console.log('PATCH_SOURCE_BLOB_PINS=PASS');
console.log('PATCH_034_035_097_099_100_101_MARKERS=PASS');
console.log('PATCH_102_103_DIGEST_HANDOFF=PASS');
console.log('MAIN_AND_PREVIEW_ARE_DISTINCT_CANONICALS=PASS');
console.log('NO_CLOUDFLARE_API_OR_DEPLOY=PASS');
