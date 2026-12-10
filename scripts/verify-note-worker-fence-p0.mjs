import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {webcrypto} from 'node:crypto';
import {runInNewContext} from 'node:vm';
const read=n=>readFileSync(new URL('../cloudflare/explore-worker/patches/'+n,import.meta.url),'utf8');
const p=read('016-publication-single-write-hotpath.mjs');
const q=read('021-publication-state-transition-engine.mjs');
const later=read('047-publication-state-transition.mjs');
const code=p.slice(p.indexOf('async function runMusicNotePublicationFenceP0('),p.indexOf('function handlePublicationR2Core016('));
const load=enabled=>runInNewContext(code.replace('const enabled = false;', 'const enabled = '+enabled+';')+';runMusicNotePublicationFenceP0',{crypto:webcrypto});
test('OFF preserves existing writer once and never contacts fence',async()=>{
 let count=0;const env={get MUSIC_NOTE_PUBLICATION_FENCE_P0(){throw Error('unexpected port')}};
 assert.equal(await load(false)(env,'u','s','public',async()=>{count++;return 200}),200);assert.equal(count,1);
});
function setup(proofValid=true){
 const calls=[];let ticket;
 const port={readPublicationEpoch:async x=>({...x,epoch:3}),beginPublication:async x=>{calls.push('begin');ticket={...x,epoch:4};return ticket},readVerifiedProjectionReceipt:async()=>{calls.push('proof');return proofValid?{...ticket,outcome:'committed'}:null},settlePublication:async(t,p)=>{calls.push('settle');return p}};
 return {calls,env:{MUSIC_NOTE_PUBLICATION_FENCE_P0:port}};
}
test('verified receipt only, writer once after begin',async()=>{const {calls,env}=setup();assert.equal(await load(true)(env,'u','s','private',async()=>{calls.push('write');return 200}),200);assert.deepEqual(calls,['begin','write','proof','settle'])});
test('HTTP 200 without verified receipt never settles',async()=>{const {calls,env}=setup(false);await assert.rejects(load(true)(env,'u','s','public',async()=>{calls.push('write');return 200}),/FENCE_ACK_UNKNOWN/);assert.deepEqual(calls,['begin','write','proof'])});
test('writer exception never settles',async()=>{const {calls,env}=setup();await assert.rejects(load(true)(env,'u','s','public',async()=>{calls.push('write');throw Error('uncertain')}),/uncertain/);assert.deepEqual(calls,['begin','write'])});
test('actual historical wrapper anchors retained',()=>{assert(p.includes("body.sourceId, 'public', perform"));assert(q.includes('row.source_id, "private"'));assert(later.includes("body.isPublic === true ? 'public' : 'private'"));assert.equal((code.match(/env\.DB/g)||[]).length,0)});
