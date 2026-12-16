import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import {
  inspectPinnedContentRecipe102,
  inspectPinned466ContentAnchors102,
  patchPinned466ContentOnly102,
  selectPinnedSharedFeedOptionsPair102,
  selectPinnedFeedDeclarationPair102,
} from './server-102-worker466-pinned-offline.mjs';

test('pinned PREVIEW patch102 is parsed without executing its filesystem writer', () => {
  const receipt = inspectPinnedContentRecipe102();
  assert.equal(receipt.contentPairs, 15);
  assert.equal(receipt.excludedUnrelatedPairs, 2);
  assert.equal(receipt.route, true);
  assert.equal(receipt.readOnly, true);
  assert.equal(receipt.deployable, false);
});
test('unknown, inherited and non-string environments are rejected', () => {
  for (const environment of ['test', 'constructor', '__proto__', null, {}]) {
    assert.throws(() => patchPinned466ContentOnly102(environment, Buffer.alloc(0)), /CONTENT102_ENV_HOLD/);
  }
});
test('text and non-byte inputs cannot reach patch recipe', () => {
  for (const value of ['body', null, {}, [1, 2, 3]]) {
    assert.throws(() => patchPinned466ContentOnly102('production', value), /CONTENT102_BYTES_HOLD/);
  }
});
test('both exact 466 environments reject unpinned bytes before touching recipe', () => {
  for (const environment of ['preview', 'production']) {
    for (const bytes of [Buffer.alloc(0), Buffer.from('handleMusicNotePublicationContent511'), Buffer.from([255])]) {
      assert.throws(() => patchPinned466ContentOnly102(environment, bytes), /CONTENT102_CORE_PIN_HOLD/);
    }
  }
});
test('pinned 466 diagnostic refuses wrong input without reading or revealing private code', () => {
  for (const environment of ['test', 'constructor', '__proto__', null]) {
    assert.throws(
      () => inspectPinned466ContentAnchors102(environment, Buffer.alloc(0)),
      /CONTENT102_ENV_HOLD/,
    );
  }
  for (const environment of ['preview', 'production']) {
    assert.throws(
      () => inspectPinned466ContentAnchors102(environment, 'text'),
      /CONTENT102_BYTES_HOLD/,
    );
    for (const bytes of [Buffer.alloc(0), Buffer.from('sharedFeedNext069'), Buffer.from([255])]) {
      assert.throws(
        () => inspectPinned466ContentAnchors102(environment, bytes),
        /CONTENT102_CORE_PIN_HOLD/,
      );
    }
  }
});
// Successful diagnostics are exercised only by the authorized private runner,
// which owns the exact pinned bytes and must not include them in reports.
// A positive test must run in the authorized private environment with the
// exact 466 archived output and pinned PREVIEW 102 source; no public fixture.



// The historical compiled core kept the options branch semantics but changed
// quote style/comments/local identifier suffixes. Only the old merge expression
// may be adapted. These are synthetic strings, never historical private bytes.
test('content102 index2 port limits source-drift to one guarded options expression', () => {
  const recipe = readFileSync(new URL('../../preview-971b666f078a/cloudflare/explore-worker/patches/102-music-note-content-only-511.mjs', import.meta.url), 'utf8');
  const bytes = Buffer.from(recipe, 'utf8');
  assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),
    '23f915030102d8377cbba4c6ad7d59aebec780ba');
  const expression = recipe.slice(recipe.indexOf('const changes=['), recipe.indexOf('\nfor(const [a,b] of changes){'));
  const pairs = runInNewContext(`${expression}\nchanges;`, Object.create(null), { timeout: 1500 });
  const [before, after] = pairs[2];
  const oldMerge = 'sharedFeedId069(item) === trackId ? { ...item, ...patch } : item';
  const newMerge = 'sharedFeedId069(item) === trackId ? (operation.contentOnly511 ? mergeMusicNotePublicContent511(item, patch) : { ...item, ...patch }) : item';
  const synthetic = `function sharedFeedNext069(bundle, sort, operation) {
  const data = bundle.payload.data;
  const existing = data.items.find(item => sharedFeedId069(item) === trackId);
  if (operation.kind === "options") {
    if (!existing) return null;
    const patch = operation.patch && typeof operation.patch === "object" ? operation.patch : {};
    const items069 = data.items.map((item) => ${oldMerge});
    if (JSON.stringify(items069) === JSON.stringify(data.items)) return null;
    return { items069 };
  }
  return null;
}`;
  assert.equal(synthetic.includes(before), false);
  const [selectedBefore, selectedAfter] = selectPinnedSharedFeedOptionsPair102(synthetic, before, after);
  assert.equal(selectedBefore, oldMerge);
  assert.equal(selectedAfter, newMerge);
  assert.equal(synthetic.replace(selectedBefore, selectedAfter)
    .replace(selectedAfter, selectedBefore), synthetic);
  // Regression #6372685921: the raw declaration marker can occur only inside
  // an already-open comment of an unrelated function. Whole-source parsing
  // must reject it before the local options-block checks.
  const declaration = 'function sharedFeedNext069(bundle, sort, operation) {';
  const unrelated = 'function unrelated(bundle, sort, operation) {';
  const commentOnly = synthetic.replace(declaration, unrelated + ' /* ' + declaration + ' */');
  assert.throws(() => selectPinnedSharedFeedOptionsPair102(commentOnly, before, after),
    /CONTENT102_INDEX2_FUNCTION_SCOPE_HOLD/);
  const stringOnly = synthetic.replace(declaration, unrelated + ' const fake = "' + declaration + '";');
  assert.throws(() => selectPinnedSharedFeedOptionsPair102(stringOnly, before, after),
    /CONTENT102_INDEX2_FUNCTION_SCOPE_HOLD/);
  const outsideFunction = 'function sharedFeedNext069() {}\n' + synthetic.replace(declaration, unrelated);
  assert.throws(() => selectPinnedSharedFeedOptionsPair102(outsideFunction, before, after),
    /CONTENT102_INDEX2_FUNCTION_SCOPE_HOLD/);
  // Earlier valid regex/template syntax must not confuse the declaration check.
  assert.deepEqual(selectPinnedSharedFeedOptionsPair102(
    'const sample = `prefix ${1}`; const re = /[{}]/;\n' + synthetic, before, after,
  ), [oldMerge, newMerge]);
  // Regression for independent review #6372300782: the sole merge can
  // occur after the options branch while every earlier marker stays nearby.
  const insideLine = '    const items069 = data.items.map((item) => ' + oldMerge + ');\n';
  const outsideOptions = synthetic.replace(insideLine, '').replace(
    '  return null;\n}',
    '  const items069 = data.items.map((item) => ' + oldMerge + ');\n  return null;\n}',
  );
  assert.throws(
    () => selectPinnedSharedFeedOptionsPair102(outsideOptions, before, after),
    /CONTENT102_INDEX2_OPTIONS_SCOPE_HOLD/,
  );
  // Comments and quoted text cannot replace a real no-upsert guard or merge.
  assert.throws(
    () => selectPinnedSharedFeedOptionsPair102(
      synthetic.replace('if (!existing) return null;', '/* if (!existing) return null; */'),
      before, after,
    ),
    /CONTENT102_INDEX2_NO_UPSERT_HOLD/,
  );
  assert.throws(
    () => selectPinnedSharedFeedOptionsPair102(
      synthetic.replace(oldMerge, '"' + oldMerge + '"'),
      before, after,
    ),
    /CONTENT102_INDEX2_(MERGE_CODE|UNCLOSED_LITERAL)_HOLD/,
  );
  // Guards hidden in nested blocks do not authorize a public content write.
  assert.throws(
    () => selectPinnedSharedFeedOptionsPair102(
      synthetic.replace('if (!existing) return null;', 'if (false) { if (!existing) return null; }'),
      before, after,
    ),
    /CONTENT102_INDEX2_NO_UPSERT_HOLD/,
  );
  assert.throws(
    () => selectPinnedSharedFeedOptionsPair102(
      synthetic.replace(
        'const patch = operation.patch && typeof operation.patch === "object" ? operation.patch : {};',
        'if (false) { const patch = operation.patch && typeof operation.patch === "object" ? operation.patch : {}; }',
      ),
      before, after,
    ),
    /CONTENT102_INDEX2_PATCH_SCOPE_HOLD/,
  );
  for (const [source, code] of [
    [synthetic.replace('if (!existing) return null;', 'if (existing) return null;'), 'INDEX2_NO_UPSERT'],
    [synthetic.replace('operation.kind === "options"', 'operation.kind === "publish"'), 'INDEX2_OPTIONS_KIND'],
    [synthetic + '\n' + oldMerge, 'INDEX2_MERGE'],
    [synthetic.replace(oldMerge, newMerge), 'INDEX2_MERGE'],
    [synthetic.replace('function sharedFeedNext069(', 'function other('), 'INDEX2_FUNCTION'],
  ]) {
    assert.throws(() => selectPinnedSharedFeedOptionsPair102(source, before, after),
      new RegExp(`CONTENT102_${code}_HOLD`));
  }
  assert.throws(() => selectPinnedSharedFeedOptionsPair102(synthetic, before.slice(1), after),
    /CONTENT102_INDEX2_RECIPE_DELTA_HOLD/);
});

test('content102 index3 changes only the exact guarded feed function declaration', () => {
  const recipe = readFileSync(new URL('../../preview-971b666f078a/cloudflare/explore-worker/patches/102-music-note-content-only-511.mjs', import.meta.url), 'utf8');
  const bytes = Buffer.from(recipe, 'utf8');
  assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),
    '23f915030102d8377cbba4c6ad7d59aebec780ba');
  const expression = recipe.slice(recipe.indexOf('const changes=['), recipe.indexOf('\nfor(const [a,b] of changes){'));
  const pairs = runInNewContext(`${expression}\nchanges;`, Object.create(null), { timeout: 1500 });
  const [before, after] = pairs[3];
  const oldHeader = 'async function syncExploreFeedR2OptionPatch043Core044(env, trackId, patch) {';
  const newHeader = 'async function syncExploreFeedR2OptionPatch043Core044(env, trackId, patch, contentOnly511 = false) {';
  const historical = 'function prior() { return result; }\n__name(prior, "prior");\n' + oldHeader + `
  const normalizedTrackId = String(trackId || "").trim();
  if (!normalizedTrackId) return {ok:false, skipped:true};
  const results = await Promise.all(["latest", "popular"].map(async (sort) => (null)));
  return results;
}`;
  assert.equal(historical.includes(before), false);
  const [a, b] = selectPinnedFeedDeclarationPair102(historical, before, after);
  assert.equal(a, oldHeader);
  assert.equal(b, newHeader);
  assert.equal(historical.replace(a, b).replace(b, a), historical);
  for (const [source, reason] of [
    [historical.replace(oldHeader, 'async function other(env, trackId, patch) { /* ' + oldHeader + ' */'), 'FUNCTION_SCOPE'],
    [historical.replace(oldHeader, oldHeader.replace('trackId, patch', 'patch, trackId')), 'DECLARATION'],
    [historical.replace('if (!normalizedTrackId)', 'if (normalizedTrackId)'), 'DIRECT_PREFIX'],
    [historical.replace('"popular"', '"recent"'), 'DIRECT_PREFIX'],
    [historical.replace('if (!normalizedTrackId) return {ok:false, skipped:true};', 'if (false) { if (!normalizedTrackId) return {ok:false, skipped:true}; }'), 'DIRECT_PREFIX'],
    [historical.replace(oldHeader, newHeader), 'DECLARATION'],
    [historical + '\n' + historical, 'DECLARATION'],
    [historical.replace('async (sort)', 'async (kind)'), 'DIRECT_PREFIX'],
    [historical.replace('.map(async (sort) => (null))', '.map(handler)'), 'SORT_CALLBACK'],
  ]) assert.throws(() => selectPinnedFeedDeclarationPair102(source, before, after),
    new RegExp('CONTENT102_INDEX3_' + reason + '_HOLD'));
  assert.throws(() => selectPinnedFeedDeclarationPair102(historical, before, after + ' '), /INDEX3_RECIPE_DELTA/);
});

// Contract tests use the exact SHA-pinned PREVIEW helper, but fake all D1/R2/auth.
// These never exercise the private Worker466 core or live backend.
function preservedFunction511(name, isAsync = true) {
  const filename = new URL('../../preview-971b666f078a/cloudflare/explore-worker/patches/102-music-note-content-only-511.mjs', import.meta.url);
  const recipe = readFileSync(filename, 'utf8');
  const bytes = Buffer.from(recipe, 'utf8');
  const blob = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
  assert.equal(blob, '23f915030102d8377cbba4c6ad7d59aebec780ba');
  const begin = 'const changes=[', end = '\nfor(const [a,b] of changes){';
  assert.equal(recipe.split(begin).length - 1, 1);
  assert.equal(recipe.split(end).length - 1, 1);
  const expression = recipe.slice(recipe.indexOf(begin), recipe.indexOf(end));
  const pairs = runInNewContext(expression + '\nchanges;', Object.create(null), { timeout: 1500 });
  assert.equal(pairs.length, 17);
  const full = pairs[7][1], header = (isAsync ? 'async ' : '') + 'function ' + name + '(';
  const at = full.indexOf(header), until = full.indexOf('\n}\n', at);
  assert.ok(at >= 0 && until > at, 'exact PREVIEW 102 function missing: ' + name);
  return full.slice(at, until + 2);
}

test('original PREVIEW 102 R2 ETag CAS never resurrects deleted or unchanged public cards', async () => {
  const source = preservedFunction511('patchExistingPublicObject511');
  const patch = runInNewContext('(' + source + ')', Object.create(null), { timeout: 1500 });
  const bucket = (initial, deletedDuringPut = false) => {
    let current = initial, writes = 0, version = 1;
    return {
      get: async () => current === null ? null : {
        etag: 'etag' + version, customMetadata: {},
        text: async () => JSON.stringify(current),
      },
      put: async (_key, value, options) => {
        writes++;
        if (deletedDuringPut && writes === 1) { current = null; return null; }
        if (current === null || options.onlyIf?.etagMatches !== 'etag' + version) return null;
        current = JSON.parse(value);
        version++;
        return { etag: 'etag' + version };
      },
      stats: () => ({ current, writes }),
    };
  };
  const update = card => ({ ...card, title: 'new' });
  const missing = bucket(null);
  assert.equal(await patch(missing, 'card', update), null);
  assert.equal(missing.stats().writes, 0);
  const updated = bucket({ title: 'old' });
  assert.equal((await patch(updated, 'card', update)).changed, true);
  assert.equal(updated.stats().writes, 1);
  const unchanged = bucket({ title: 'new' });
  assert.equal((await patch(unchanged, 'card', update)).changed, false);
  assert.equal(unchanged.stats().writes, 0);
  const deleted = bucket({ title: 'old' }, true);
  assert.equal(await patch(deleted, 'card', update), null);
  assert.equal(deleted.stats().current, null);
});

test('original PREVIEW 102 D1 content-only route cannot change privacy during source race', async () => {
  const getHandler = (privateBefore, privateDuringSource) => {
    let row = {
      id: 'music_note_mock_user_song', owner_uid: 'mock_user',
      source_type: 'music_note', source_id: 'song', is_public: privateBefore ? 0 : 1,
      status: privateBefore ? 'private' : 'published', updated_at: 100,
      title: 'old', lyrics: 'old', description: '', style: '', prompt: '',
      search_text: '', share_schema_version: 0, share_payload_json: null, primary_genre: null,
    };
    const calls = { source: 0, sql: 0, projections: 0, sqlGuard: false };
    const deps = Object.assign(Object.create(null), {
      requireExploreAuth: async () => ({ uid: 'mock_user' }),
      readJsonBody: async () => ({ sourceType: 'music_note', sourceId: 'song' }),
      publicationReadState016: async () => ({ ...row }),
      resolvePublicationSource: async () => {
        calls.source++;
        if (privateDuringSource) row = { ...row, is_public: 0, status: 'private', updated_at: 101 };
        return { id: row.id, sourceId: 'song', sourceType: 'music_note',
          title: 'new', lyrics: 'new', description: '', style: '', prompt: '',
          searchText: '', shareSchemaVersion: 0, sharePayloadJson: null };
      },
      publicationPrimaryGenre016: () => null,
      patchMusicNotePublicProjections511: async () => {
        calls.projections++;
        return { card: { id: row.id }, state: { changed: false } };
      },
      json: response => response.data,
      throwApi: code => { throw Error(code); },
      readPublicationState429: async () => null,
      publishPublicationInvalidation431: async () => {},
    });
    const code = preservedFunction511('isPublicMusicNoteContentRow511', false) +
      '\n(' + preservedFunction511('handleMusicNotePublicationContent511') + ')';
    const handler = runInNewContext(code, deps, { timeout: 1500 });
    const env = { DB: { prepare(sql) {
      calls.sqlGuard = sql.includes("AND is_public=1 AND status='published' AND updated_at IS ? RETURNING *");
      return { bind() { return { async first() {
        calls.sql++;
        if (row.is_public !== 1 || row.updated_at !== 100) return null;
        row = { ...row, title: 'new', lyrics: 'new', updated_at: 101 };
        return { ...row };
      } }; } };
    } } };
    return { handler, env, calls };
  };
  const initiallyPrivate = getHandler(true, false);
  assert.equal((await initiallyPrivate.handler({}, initiallyPrivate.env, {})).outcome, 'not-public');
  assert.equal(initiallyPrivate.calls.source, 0);
  assert.equal(initiallyPrivate.calls.sql, 0);
  const privateRace = getHandler(false, true);
  assert.equal((await privateRace.handler({}, privateRace.env, {})).outcome, 'not-public');
  assert.equal(privateRace.calls.sql, 1);
  assert.equal(privateRace.calls.projections, 0);
  assert.equal(privateRace.calls.sqlGuard, true);
  const publicUpdate = getHandler(false, false);
  assert.equal((await publicUpdate.handler({}, publicUpdate.env, {})).outcome, 'updated');
  assert.equal(publicUpdate.calls.projections, 1);
  assert.equal(publicUpdate.calls.sqlGuard, true);
});
