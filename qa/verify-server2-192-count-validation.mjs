import assert from 'node:assert/strict';
import {patchHistoricalReader192,patchReaderBody192} from './server2-192-count-validation.mjs';
// Exact historical handler extracted from blob23b38dc0, synthetic R2 only.
const historical=`async function handlePublicLikeCards192(request, env) {
  const url = new URL(request.url);
  const raw = String(url.searchParams.get('trackIds') || '');
  const rawIds = raw.split(',').map((value) => value.trim()).filter(Boolean);
  const ids = [...new Set(rawIds)];
  if (!ids.length || ids.length > PUBLIC_LIKE_CARD_MAX_192 ||
      ids.some((id) => id.length > 512)) {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid changed-track request' }), {
      status: 400,
      headers: publicLikeCardHeaders192(request, 0),
    });
  }
  const bucket = env?.PROFILE_MEDIA || null;
  if (!bucket) {
    return new Response(JSON.stringify({ ok: false, error: 'Shared public cache unavailable' }), {
      status: 503,
      headers: publicLikeCardHeaders192(request, 0),
    });
  }

  const items = [];
  await Promise.all(ids.map(async (trackId) => {
    let object = null;
    try { object = await bucket.get(publicLikeCardKey192(trackId)); } catch {}
    if (!object) return;
    let bundle = null;
    try { bundle = JSON.parse(await object.text()); } catch {}
    const card = bundle?.card;
    const id = String(card?.id || card?.trackId || '').trim();
    if (Number(bundle?.schemaVersion || 0) !== 1 || id !== trackId) return;
    const count = Number(card?.likeCount ?? card?.stats?.likeCount ?? 0);
    if (!Number.isFinite(count) || count < 0) return;
    items.push({
      trackId: id,
      ownerUid: String(card?.ownerUid || card?.owner_uid || '').trim(),
      likeCount: Math.floor(count),
      updatedAt: Math.max(0, Math.floor(Number(bundle?.updatedAt || object?.customMetadata?.updatedAt || 0))),
    });
  }));

  return new Response(JSON.stringify({ ok: true, data: { items } }), {
    status: 200,
    headers: publicLikeCardHeaders192(request, ids.length),
  });
}
`;
const patched=patchReaderBody192(historical);
const makeReader=source=>new Function('PUBLIC_LIKE_CARD_MAX_192','publicLikeCardHeaders192','publicLikeCardKey192',`${source}\nreturn handlePublicLikeCards192;`)(50,(_r,n)=>({'x-fixture-read-count':String(n)}),id=>id);
const oldReader=makeReader(historical),reader=makeReader(patched);
const cards={top0:{likeCount:0},nested0:{stats:{likeCount:0}},equal:{likeCount:3,stats:{likeCount:3}},nested3:{stats:{likeCount:3}},nullTopNested:{likeCount:null,stats:{likeCount:3}},topNullNested:{likeCount:3,stats:{likeCount:null}},max:{likeCount:Number.MAX_SAFE_INTEGER},missing:{},nullBoth:{likeCount:null,stats:{likeCount:null}},fraction:{likeCount:2.9},boolean:{likeCount:true},empty:{likeCount:''},string:{likeCount:'3'},negative:{likeCount:-1},unsafe:{likeCount:Number.MAX_SAFE_INTEGER+1},conflict:{likeCount:2,stats:{likeCount:3}},invalidTop:{likeCount:false,stats:{likeCount:3}},invalidNested:{likeCount:3,stats:{likeCount:-1}},wrongId:{id:'other',likeCount:3}};
let gets=0,texts=0;
const env={PROFILE_MEDIA:{async get(id){gets++; if(!cards[id])return null;return {async text(){texts++;return JSON.stringify({schemaVersion:1,updatedAt:123,card:{id,ownerUid:'owner',...cards[id]}})}}}}};
const req=new Request('https://fixture.invalid/?trackIds='+Object.keys(cards).join(',')+',cold,top0');
const result=await reader(req,env);const body=await result.json();
assert.equal(result.status,200);assert.equal(gets,Object.keys(cards).length+1);assert.equal(texts,Object.keys(cards).length);
assert.equal(result.headers.get('x-fixture-read-count'),String(gets));
const actual=Object.fromEntries(body.data.items.map(row=>[row.trackId,row.likeCount]));
assert.deepEqual(actual,{top0:0,nested0:0,equal:3,nested3:3,nullTopNested:3,topNullNested:3,max:Number.MAX_SAFE_INTEGER});
assert.ok(body.data.items.every(row=>row.ownerUid==='owner'&&row.updatedAt===123));
console.log('STRICT_COUNT_VALIDATION_AND_LEGACY_NULL_FALLBACK_PASS',JSON.stringify({valid:body.data.items.length,gets,texts}));
const previous=await (await oldReader(req,env)).json();assert.equal(previous.data.items.find(row=>row.trackId==='missing').likeCount,0);assert.equal(previous.data.items.find(row=>row.trackId==='conflict').likeCount,2);
console.log('HISTORICAL_FABRICATED_ZERO_AND_CONFLICT_REPRODUCED');
gets=0;assert.equal((await reader(new Request('https://fixture.invalid/'),env)).status,400);assert.equal(gets,0);assert.equal((await reader(req,{})).status,503);assert.equal(gets,0);
assert.throws(()=>patchHistoricalReader192(historical),/BLOB_MISMATCH/);assert.throws(()=>patchReaderBody192(historical.replace('Math.floor(count)','count')),/COUNT_ANCHOR_HOLD/);
console.log('REQUEST_AND_SOURCE_GATES_PASS');
