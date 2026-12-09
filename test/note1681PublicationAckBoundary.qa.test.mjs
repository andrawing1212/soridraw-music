import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

// Temporary QA only: exercise the exact NOTE service, not a reimplementation.
// All responses are synthetic; this never calls production or user data.
const service = readFileSync(new URL('../src/services/explorePublicationService.ts', import.meta.url), 'utf8');
const marker = 'export const refreshExploreMusicNotePublicationContent428 = async (';
const start = service.indexOf(marker);
const helperAt = service.indexOf('const isDefinitiveMusicNotePublicationRejection = (');
const end = service.indexOf('\nexport const publishExploreMusicNoteTitleAndOptions428', start);
assert.ok(helperAt >= 0 && helperAt < start && end > start, 'exact content-only handler and its rejection helper must exist');
const handler = service.slice(helperAt, end);
const javascript = ts.transpileModule(handler, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

class ExploreApiError extends Error {
  constructor(code, message, status) { super(message); this.code=code; this.status=status; }
}

function scenario({ error, response, state } = {}) {
  const calls = [];
  const user = { uid: 'owner' };
  const sourceId = 'owned-note';
  const trackId = 'music-note:owner:owned-note';
  const verified = {status:'public',registered:true,trackId};
  const hooks = {
    beforeSend: async () => { calls.push('started'); },
    confirmed: async () => { calls.push('confirmed'); },
    rejected: async () => { calls.push('rejected'); },
  };
  const exports = {};
  runInNewContext(javascript, {
    exports, ExploreApiError, 
    getMusicNoteTrackId: (uid,id) => 'music-note:'+uid+':'+id,
    requestExplore: async (_user,path,request,beforeSend) => {
      calls.push({path,method:request.method,body:JSON.parse(request.body)});
      if (error?.before) throw error.value;
      await beforeSend();
      if (error?.value) throw error.value;
      return response ?? {
        ok:true,data:{
          contentOnly:true,trackId,sourceType:'music_note',sourceId,
          outcome:'updated',
          snapshotItem:{id:trackId,ownerUid:user.uid,sourceId,sourceType:'music_note',title:'new',lyrics:'text',updatedAt:101},
        },
      };
    },
    readPublicationStateCache: () => ({[sourceId]: state ?? verified}),
    patchExploreFeedSessionCachesRow: (_id,patch) => calls.push(['feed',patch.title]),
    patchExplorePublicProfileFirstViewTrack: (_uid,_id,patch) => calls.push(['profile',patch.title]),
    patchSoridrawCuratedPublicationTitle20261128: () => calls.push('curated'),
  });
  return { calls, hooks, user, sourceId, trackId, execute: () =>
    exports.refreshExploreMusicNotePublicationContent428(user,sourceId,verified,hooks) };
}

test('503 writer cutover rejects exact started receipt without fallback publication', async () => {
  const h=scenario({error:{value:new ExploreApiError('TRACK_CATALOG_WRITER_CUTOVER_REQUIRED','writer not active',503)}});
  await assert.rejects(h.execute(), /writer not active/);
  assert.deepEqual(h.calls.slice(0,3).map(x => typeof x==='string'?x:x.path),
    ['/v1/music-note-publication-content','started','rejected']);
  assert.equal(h.calls[0].method,'POST');
  assert.deepEqual(h.calls[0].body,{sourceType:'music_note',sourceId:h.sourceId});
  assert.equal(h.calls.filter(x=>typeof x==='object'&&x.path).length,1, 'no general publication fallback');
  assert.ok(!h.calls.includes('confirmed'));
});

test('unknown network failure preserves uncertain receipt (no false rejection/ACK)', async () => {
  const h=scenario({error:{value:new Error('network dropped')}});
  await assert.rejects(h.execute(),/network dropped/);
  assert.deepEqual(h.calls.slice(1),['started']);
});

test('authentication preflight failure cannot claim a started publication request', async () => {
  const h=scenario({error:{before:true,value:new Error('token unavailable')}});
  await assert.rejects(h.execute(),/token unavailable/);
  assert.equal(h.calls.length,1);
});

test('malformed or foreign track ACK does not confirm receipt or patch caches', async () => {
  for(const data of [
    {contentOnly:false,trackId:'music-note:owner:owned-note',sourceType:'music_note',sourceId:'owned-note',outcome:'updated'},
    {contentOnly:true,trackId:'music-note:someone-else:owned-note',sourceType:'music_note',sourceId:'owned-note',outcome:'updated'},
    {contentOnly:true,trackId:'music-note:owner:owned-note',sourceType:'music_note',sourceId:'other-song',outcome:'updated'},
    {contentOnly:true,trackId:'music-note:owner:owned-note',sourceType:'music_note',sourceId:'owned-note',outcome:'published'},
  ]){
    const h=scenario({response:{ok:true,data}});
    await assert.rejects(h.execute(),/공개곡 갱신 결과/);
    assert.deepEqual(h.calls.slice(1),['started']);
  }
});

test('exact owned content ACK settles only content receipt and authorized cached row', async () => {
  const h=scenario();
  await h.execute();
  assert.equal(h.calls[0].path,'/v1/music-note-publication-content');
  assert.deepEqual(h.calls.slice(1),['started','confirmed',['feed','new'],['profile','new'],'curated']);
});

test('public-state cache absent/private cannot be revived by delayed content ACK', async () => {
  const h=scenario({state:{status:'private',registered:true,trackId:'music-note:owner:owned-note'}});
  await h.execute();
  assert.deepEqual(h.calls.slice(1),['started','confirmed']);
});

test('not-public response acknowledges content receipt without creating public cards', async () => {
  const h=scenario({response:{ok:true,data:{
    contentOnly:true,trackId:'music-note:owner:owned-note',sourceType:'music_note',
    sourceId:'owned-note',outcome:'not-public',
  }}});
  await h.execute();
  assert.deepEqual(h.calls.slice(1),['started','confirmed']);
});

test('unknown 503 remains uncertain, not a definitive rejection', async () => {
  const h=scenario({error:{value:new ExploreApiError('HTTP_503','ambiguous failure',503)}});
  await assert.rejects(h.execute(),/ambiguous failure/);
  assert.deepEqual(h.calls.slice(1),['started']);
});
