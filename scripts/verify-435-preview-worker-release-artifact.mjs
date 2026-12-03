import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const AUDITED_SHA='8b793206c67277dbe78b97426a340bcb2a613cdb';
const workerPath='cloudflare/explore-worker/canonical/preview-worker.js';
const hashPath='cloudflare/explore-worker/canonical/source-sha256.txt';
const patch100='cloudflare/explore-worker/patches/100-music-note-next-song-legacy-parity.mjs';
const patch101='cloudflare/explore-worker/patches/101-publication-live-convergence.mjs';
const patch102='cloudflare/explore-worker/patches/102-music-note-content-only-511.mjs';
const patch103='cloudflare/explore-worker/patches/103-track-catalog-writer.mjs';

const git=(args,{trim=true,...options}={})=>{
  const r=spawnSync('git',args,{
    encoding:'utf8',
    maxBuffer:32*1024*1024,
    ...options,
  });
  if(r.status!==0) throw new Error(r.stderr||r.error?.message||('git '+args.join(' ')+' failed'));
  return trim?r.stdout.trim():r.stdout;
};

if(spawnSync('git',['cat-file','-e',AUDITED_SHA+'^{commit}']).status!==0){
  git(['fetch','--no-tags','--depth=1','origin',AUDITED_SHA]);
}

for(const path of [patch100,patch101]){
  const audited=git(['rev-parse',AUDITED_SHA+':'+path]);
  const current=git(['hash-object',path]);
  assert.equal(current,audited,path+' must remain byte-identical to the audited source');
}

const temp=mkdtempSync(join(tmpdir(),'soridraw-app434-release-'));
try{
  const base=git(['show',AUDITED_SHA+':'+workerPath],{trim:false});
  writeFileSync(join(temp,'worker.js'),base,'utf8');
  for(const patch of [patch100,patch101]){
    const r=spawnSync(process.execPath,[resolve(patch)],{
      encoding:'utf8',
      env:{...process.env,SORIDRAW_REMOTE_WORKER_DIR:temp},
    });
    assert.equal(r.status,0,r.stderr||r.stdout);
  }
  // Prove the historic audited reconstruction BEFORE applying the new exact delta.
  const generated=readFileSync(join(temp,'worker.js'),'utf8');
  assert.equal(createHash('sha256').update(generated,'utf8').digest('hex'),'916550ff8534e5c0e0fb2378c1648e736b184854258b626113c7ad8f2f041f88',
    'audited APP434 base + patch100 + patch101 must remain byte-exact');
  const delta=spawnSync(process.execPath,[resolve(patch102)],{
    encoding:'utf8',env:{...process.env,SORIDRAW_REMOTE_WORKER_DIR:temp},
  });
  assert.equal(delta.status,0,delta.stderr||delta.stdout);
  const app511 = readFileSync(join(temp,'worker.js'),'utf8');
  assert.equal(createHash('sha256').update(app511,'utf8').digest('hex'),
    '8538d7cf237890f5719f2667f0fad4605babd741c8bbe472711aa63409f76be5');
  console.log('APP511_WORKER_EXACT_DELTA_RECONSTRUCTION=PASS');

  const catalogDelta = spawnSync(process.execPath,[resolve(patch103)],{
    encoding:'utf8',env:{...process.env,SORIDRAW_REMOTE_WORKER_DIR:temp},
  });
  assert.equal(catalogDelta.status,0,catalogDelta.stderr||catalogDelta.stdout);
  const canonical=readFileSync(workerPath,'utf8');
  assert.equal(canonical,readFileSync(join(temp,'worker.js'),'utf8'),
    'canonical PREVIEW Worker must equal the audited materialization plus the shared catalog delta');
  assert.equal(createHash('sha256').update(canonical,'utf8').digest('hex'),'aaa60bab481a607adda998bc9e2f4effe2d75fa719a280f0241b90d1928ec4e4');
  console.log('SHARED_TRACK_CATALOG_EXACT_DELTA_RECONSTRUCTION=PASS');

  for(const marker of [
    'SORIDRAW_MUSIC_NOTE_LEGACY_NEXT_SONG_PARITY_427_20261018',
    'SORIDRAW_PUBLICATION_LIVE_CONVERGENCE_432_20261019',
    'handlePublicationLiveCard432',
    'writeAndPublishPublicationState431',
    'PUBLICATION_LIVE_CARD_ROUTE_432',
  ]) assert.ok(canonical.includes(marker),'missing materialized marker '+marker);

  const digest=createHash('sha256').update(canonical,'utf8').digest('hex');
  assert.equal(readFileSync(hashPath,'utf8').trim(),digest,
    'canonical/source-sha256.txt must lock the materialized Worker bytes');

  const wrangler=readFileSync('cloudflare/explore-worker/canonical/wrangler.preview.jsonc','utf8');
  assert.match(wrangler,/SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT/);
  assert.match(wrangler,/publicationRelease431Candidate/);

  const appVersion=JSON.parse(readFileSync('public/app-version.json','utf8'));
  assert.ok([434, 435, 436, 437, 438, 439, 440, 441, 442, 443, 444, 445, 446, 447, 448, 449, 450, 451, 452, 453, 454, 455, 456, 457, 458, 459, 460, 461, 462, 463, 464, 465, 466, 467, 468, 500, 501, 502, 503, 504, 505, 506, 507, 508, 509, 510, 511].includes(Number(appVersion.version)),
    'frozen app434 Worker contract remains exact while Hosting advances through app511');
} finally {
  rmSync(temp,{recursive:true,force:true});
}

console.log('APP434_WORKER_PATCH100_101_EXACT_MATERIALIZATION=PASS');
console.log('APP434_WORKER_CANONICAL_SHA256=PASS');
console.log('APP434_PUBLICATION_FUNCTION_ENDPOINT_BINDING=PASS');
console.log('APP434_WORKER_APP448_HOSTING_VERSION_COMPATIBLE=PASS');
