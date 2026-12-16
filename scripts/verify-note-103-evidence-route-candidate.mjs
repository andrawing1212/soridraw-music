import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {
  RECOVERY_ARCHIVE_103,buildNote103DoCandidate,
} from './build-note-103-do-candidate.mjs';
import {
  RECOVERY_EVIDENCE_CANDIDATE_103,buildNote103EvidenceRouteCandidate,
} from './build-note-103-evidence-route-candidate.mjs';

const original=readFileSync(RECOVERY_ARCHIVE_103,'utf8');
const existing=buildNote103DoCandidate(original);
const candidate=buildNote103EvidenceRouteCandidate(original);
const count=(s,sub)=>s.split(sub).length-1;

test('real existing 103 source baseline reused byte-for-byte by the additive builder',()=>{
  assert.equal(count(existing,'APP103_NOTE_ISSUER_TRANSPORT_COMPILED_OPEN=false;'),1);
  assert.equal(count(candidate,'APP103_NOTE_ISSUER_TRANSPORT_COMPILED_OPEN=false;'),1);
  assert.ok(candidate.length>existing.length);
  assert.equal(count(candidate,'isPublicationRecoveryDoTarget103('),count(existing,'isPublicationRecoveryDoTarget103('));
  assert.equal(count(candidate,'deliverFenceReceiptP0:'),count(existing,'deliverFenceReceiptP0:'));
});
test('both evidence routes use one immutable OFF compile gate',()=>{
  assert.equal(count(candidate,'const APP103_NOTE_EVIDENCE_ROUTING_COMPILED_OPEN=false;'),1);
  assert.equal(count(candidate,'APP103_NOTE_EVIDENCE_ROUTING_COMPILED_OPEN=true;'),0);
  assert.equal(count(candidate,"if (url.pathname === '/internal/note-103/evidence')"),1);
  assert.equal(count(candidate,"if (url.pathname === '/internal/note-103/journal')"),1);
  assert.match(candidate,/enabled:APP103_NOTE_EVIDENCE_ROUTING_COMPILED_OPEN/);
  assert.match(candidate,/if \(!APP103_NOTE_EVIDENCE_ROUTING_COMPILED_OPEN \|\| request.method !== 'POST' \|\| url.search\)/);
  assert.match(candidate,/const trackId=request\.headers\.get\('x-soridraw-note-track-id'\);/);
  assert.doesNotMatch(candidate,/const journal=await readPublicationRecovery103\(this\.ctx\.storage\);/);
});
test('DO route is before legacy DO mutation, Worker route is before old Worker paths',()=>{
 const newDo=candidate.indexOf("if (url.pathname === '/internal/note-103/journal')");
 const oldDo=candidate.indexOf("if (request.method === 'POST' && url.pathname.startsWith('/music-note-publication-103/'))");
 assert.ok(newDo>0&&oldDo>newDo);
 const newWorker=candidate.indexOf("if (url.pathname === '/internal/note-103/evidence')");
 const oldWorker=candidate.indexOf("if(APP544_OWNER_EPOCH_BIND_COMPILED_OPEN");
 assert.ok(newWorker>0&&oldWorker>newWorker);
});
test('real source imports only the existing isolated experiment; no active file overwrite path',()=>{
 assert.equal(count(candidate,"from '../experiments/music-note-103-evidence-responder-p0.mjs';"),1);
 assert.match(RECOVERY_EVIDENCE_CANDIDATE_103,/^cloudflare\/explore-worker\/canonical\/preview-entry\.103-evidence-candidate\.js$/);
 assert.doesNotMatch(candidate,/SORIDRAW_NOTE_EVIDENCE_READ_P0_CONNECTED='1'/);
 assert.ok(!candidate.includes('APP103_NOTE_EVIDENCE_ROUTING_COMPILED_OPEN=true'));
});
test('invalid original anchor fails instead of emitting an unsafe or duplicate route',()=>{
  assert.throws(()=>buildNote103EvidenceRouteCandidate('broken'),/103_CANDIDATE_ANCHOR_DRIFT/);
  assert.throws(()=>buildNote103EvidenceRouteCandidate(original.replace(
    '  async fetch(request, env, ctx) {','  async fetch(request, env, unexpectedCtx) {')),
    /103_EVIDENCE_ANCHOR_DRIFT_worker-fetch/);
  assert.throws(()=>buildNote103EvidenceRouteCandidate(original.replace(
    '  async fetch(request) {','  async fetch(request, special) {')),
    /103_EVIDENCE_ANCHOR_DRIFT_shared-do-fetch/);
});
test('full generated candidate is JavaScript syntax-valid without loading Cloudflare bindings',()=>{
  const p=spawnSync(process.execPath,['--check','--input-type=module'],{input:candidate,encoding:'utf8'});
  assert.equal(p.status,0,p.stderr||p.stdout);
});
