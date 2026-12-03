import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const directory = process.env.SORIDRAW_REMOTE_WORKER_DIR;
if (!directory) throw Error('TRACK_CATALOG_WORKER_DIRECTORY_REQUIRED');
const path = join(directory, 'worker.js');
const digest = source => createHash('sha256').update(source).digest('hex');
const before = '8538d7cf237890f5719f2667f0fad4605babd741c8bbe472711aa63409f76be5';
const after = '3d5bb77d8133f252c5c996c6396a2ce7fd4fec84437de46af5958f3114c5a36e';
let source = readFileSync(path, 'utf8');
if (digest(source) === after) process.exit(0);
if (digest(source) !== before) throw Error('TRACK_CATALOG_BASE_SHA_HOLD');

function replace(original, replacement) {
  if (source.split(original).length !== 2) throw Error('TRACK_CATALOG_ANCHOR_HOLD: ' + original.slice(0, 140));
  source = source.replace(original, () => replacement);
}

const driver = String.raw`
// The release gate covers every writer sharing PROFILE_MEDIA. The runtime
// binding must point to the same existing scheduler namespace in every environment.
function sharedTrackCatalogWriter103(env) {
  return env?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103 === '1';
}

function requestTrackCatalogMutation103(env, trackId, requireSettlement = false, likeChange) {
  const namespace = env.EXPLORE_CATALOG_WRITER_103;
  if (!namespace) throw Error('TRACK_CATALOG_AUTHORITY_UNAVAILABLE');
  const stub = namespace.get(namespace.idFromName('track-catalog-103:' + trackId));
  return stub.fetch('https://soridraw.internal/track-catalog-103', {
    method: 'POST',
    ...(likeChange ? {headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({trackId, likeChange})} : {body: trackId}),
  }).then(response => {
    if (!response.ok || (requireSettlement && response.status !== 204)) throw Error('TRACK_CATALOG_MUTATION_PENDING');
  });
}

// A 448 count can move from an exact, matching baseline under this owner.
// A divergent version or damaged index is reconciled from the current row.
function createTrackCatalogDriver103(env) {
  const bucket = catalogBucket066(env);
  return {
    async read(trackId, likeChange) {
      const metaKey = catalogMetaKey066(trackId);
      const object = await bucket.get(metaKey);
      const previous = object ? JSON.parse(await object.text()) : null;
      if (object && (!object.etag || previous?.trackId !== trackId ||
          !Array.isArray(previous.markerKeys))) throw Error('TRACK_CATALOG_BAD_META');
      const currentCount = previous?.track?.likeCount;
      const currentVersion = previous?.likeUpdatedAt;
      const useLikeChange = previous?.public === true &&
        Number.isSafeInteger(currentVersion) && currentVersion >= 0 &&
        Number.isSafeInteger(likeChange?.updatedAt) && likeChange.updatedAt > 0 &&
        Number.isSafeInteger(likeChange?.count) && likeChange.count >= 0 &&
        ((currentVersion === likeChange.updatedAt && currentCount === likeChange.count) ||
          (currentVersion < likeChange.updatedAt && currentCount === likeChange.before));
      let track, isPublic, likeUpdatedAt;
      if (useLikeChange) {
        track = {...previous.track, likeCount: likeChange.count};
        isPublic = true;
        likeUpdatedAt = likeChange.updatedAt;
      } else {
        const row = await env.DB.prepare(
          "SELECT t.id,t.owner_uid,t.title,t.primary_genre,t.share_schema_version," +
          "t.share_payload_json,t.allow_next_song_apply,t.allow_follower_save," +
          "t.published_at,t.profile_pinned,t.is_public,t.status," +
          "COALESCE(s.like_count,0) AS like_count,COALESCE(s.updated_at,0) AS like_updated_at " +
          "FROM tracks t LEFT JOIN track_stats s ON s.track_id=t.id WHERE t.id=?"
        ).bind(trackId).first();
        isPublic = Number(row?.is_public || 0) === 1 && row?.status === 'published';
        likeUpdatedAt = Number(row?.like_updated_at || 0);
        track = row ? normalizeCatalogTrack066({
          ...row, shareBundle: readPublicShareBundle015(row),
        }) : (previous?.track || {id: trackId});
      }
      const markerKeys = isPublic ? catalogMarkerKeys066(track) : [];
      const signature = isPublic ? catalogTrackSignature066(track, true, markerKeys) : 'private';
      return {previous, next: {
        schemaVersion: EXPLORE_R2_CATALOG_SCHEMA_066, trackId,
        public: isPublic, track, markerKeys, signature, likeUpdatedAt, updatedAt: Date.now(),
        previousEtag: object?.etag,
      }};
    },
    keys(trackId, keys) {
      if (keys.length > 2 * (EXPLORE_R2_CATALOG_TITLE_TOKEN_LIMIT_066 + 4) ||
          keys.some(key => !/^internal\/explore\/catalog-v1\/(latest|popular|profile|genre|title)\//.test(key) ||
            catalogTrackIdFromKey066(key) !== trackId)) throw Error('TRACK_CATALOG_BAD_MARKERS');
      return [...new Set(keys)];
    },
    async add(key, {track}) {
      await writeCatalogJson066(env, key, {
        schemaVersion: EXPLORE_R2_CATALOG_SCHEMA_066, trackId: track.id,
        ownerUid: track.ownerUid, publishedAt: track.publishedAt, likeCount: track.likeCount,
      }, {trackId: track.id, ownerUid: track.ownerUid});
    },
    remove(keys) {
      return deleteCatalogKeys066(env, keys);
    },
    async commit({previousEtag, ...meta}) {
      const saved = await bucket.put(catalogMetaKey066(meta.trackId), JSON.stringify(meta), {
        onlyIf: previousEtag ? {etagMatches: previousEtag} : {etagDoesNotMatch: '*'},
        httpMetadata: {contentType: 'application/json; charset=utf-8'},
        customMetadata: {soridrawCatalog: '066', trackId: meta.trackId, kind: 'meta', updatedAt: String(meta.updatedAt)},
      });
      if (!saved) throw Error('TRACK_CATALOG_UNEXPECTED_WRITER');
    },
  };
}

function catalogOwnerFieldsChanged103(before, after) {
  return String(before?.title || '').trim() !== String(after.title || '').trim() ||
    catalogGenreFromCard066(before) !== catalogGenreFromCard066(after) ||
    Boolean(before?.profilePinned) !== Boolean(after.profilePinned);
}
`;

// The original Worker is self-contained. Keep the release patch and all
// historic artifact checks usable without importing a Cloudflare-only module.
replace('async function syncExploreCatalogTrack066(env, item, options = {}) {',
  driver + 'async function syncExploreCatalogTrack066(env, item, options = {}) {');
replace('  if (!track) return { ok: false, reason: \'track\' };\n  const metaKey = catalogMetaKey066(track.id);',
  `  if (!track) return { ok: false, reason: 'track' };
  if (sharedTrackCatalogWriter103(env)) {
    if (options.catalogChanged103 !== false) await requestTrackCatalogMutation103(env, track.id);
    return {ok: true};
  }
  const metaKey = catalogMetaKey066(track.id);`);
replace("async function removeExploreCatalogTrack066(env, trackId) {\n  const normalizedId = String(trackId || '').trim();\n  if (!normalizedId) return { ok: false, reason: 'trackId' };",
  `async function removeExploreCatalogTrack066(env, trackId, catalogChanged103) {
  const normalizedId = String(trackId || '').trim();
  if (!normalizedId) return { ok: false, reason: 'trackId' };
  if (sharedTrackCatalogWriter103(env)) {
    if (catalogChanged103) await requestTrackCatalogMutation103(env, normalizedId);
    return {ok: true};
  }`);
replace("  if (!previous?.public || !previous?.track) return { ok: false, reason: 'meta' };\n  return syncExploreCatalogTrack066(env, {",
  `  if (!previous?.public || !previous?.track) return { ok: false, reason: 'meta' };
  if (sharedTrackCatalogWriter103(env)) {
    if (Number(previous.track.likeCount || 0) !== likeCount) await requestTrackCatalogMutation103(env, normalizedId);
    return {ok: true};
  }
  return syncExploreCatalogTrack066(env, {`);
replace('async function patchExploreCatalogLike066(env, trackId, likeCount) {',
  'async function patchExploreCatalogLike066(env, trackId, likeCount, countChanged103) {');
replace('  const previous = await readCatalogJson066(env, catalogMetaKey066(normalizedId));\n  if (!previous?.public',
  `  if (sharedTrackCatalogWriter103(env) && countChanged103) {
    await requestTrackCatalogMutation103(env, normalizedId);
    return {ok: true};
  }
  const previous = await readCatalogJson066(env, catalogMetaKey066(normalizedId));
  if (!previous?.public`);
replace('          likeCount: publicLikeCount056(item),\n        });',
  '          likeCount: publicLikeCount056(item),\n          ...(env?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103 === \'1\' && previous ? {countChanged103: true} : {}),\n        });');
replace('      try { await patchExploreCatalogLike066(env, trackId, Math.max(0, Number(row?.likeCount || 0))); }',
  '      try { await patchExploreCatalogLike066(env, trackId, Math.max(0, Number(row?.likeCount || 0)), row.countChanged103); }');
replace('    for (const row of result.changedItems || []) changedByTrack.set(row.trackId, row);',
  `    for (const row of result.changedItems || []) {
      const prior = changedByTrack.get(row.trackId);
      changedByTrack.set(row.trackId, prior?.countChanged103 ? {...row, countChanged103: true} : row);
    }`);

const contentStart = source.indexOf('// Only an existing public catalog meta may receive metadata.');
const contentEnd = source.indexOf('async function patchMusicNotePublicProjections511(', contentStart);
replace(source.slice(contentStart, contentEnd), `// Content-only settlement may request repair of an existing public index.
// While any legacy writer is live, no content request writes catalog markers.
async function patchMusicNoteContentCatalog511(env, card, catalogChanged103) {
  if (!isExploreR2CatalogEnabled066(env)) return;
  if (sharedTrackCatalogWriter103(env) && catalogChanged103) {
    await requestTrackCatalogMutation103(env, card.id, true);
    return;
  }
  const object = await catalogBucket066(env).get(catalogMetaKey066(card.id));
  if (!object) return;
  const previous = JSON.parse(await object.text());
  if (previous?.trackId !== card.id || previous.public !== true ||
      previous.track?.ownerUid !== card.ownerUid) return;
  const next = {...previous.track, title: String(card.title || '').trim(),
    primaryGenre: catalogGenreFromCard066(card)};
  const signature = catalogTrackSignature066(next, true, catalogMarkerKeys066(next));
  if (signature === previous.signature) return;
  if (!sharedTrackCatalogWriter103(env)) throw Error('TRACK_CATALOG_WRITER_CUTOVER_REQUIRED');
  await requestTrackCatalogMutation103(env, card.id, true);
}

`);
replace('async function patchMusicNotePublicProjections511(request, env, row) {',
  'async function patchMusicNotePublicProjections511(request, env, row, catalogChanged103) {');
replace('  await patchMusicNoteContentCatalog511(env, card);',
  '  await patchMusicNoteContentCatalog511(env, card, catalogChanged103);');
replace('  const changed = fields.filter(([name, value]) => (before[name] ?? null) !== (value ?? null));',
  `  const changed = fields.filter(([name, value]) => (before[name] ?? null) !== (value ?? null));
  if (env?.SORIDRAW_R2_CATALOG_V1 === '1' && env?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103 !== '1' &&
      changed.some(([name]) => name === 'title' || name === 'primary_genre' ||
        name === 'share_schema_version' || name === 'share_payload_json') &&
      catalogOwnerFieldsChanged103(mapTrackRow(before), mapTrackRow({...before, ...Object.fromEntries(changed)}))) {
    throwApi('TRACK_CATALOG_WRITER_CUTOVER_REQUIRED', '공개곡 인덱스 갱신을 아직 사용할 수 없습니다.', 503);
  }`);
replace('  const projection = await patchMusicNotePublicProjections511(request, env, current);',
  `  const catalogChanged103 = env?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103 === '1' && changed.length > 0 &&
    catalogOwnerFieldsChanged103(mapTrackRow(before), mapTrackRow(current));
  const projection = await patchMusicNotePublicProjections511(request, env, current, catalogChanged103);`);

replace('async function syncExploreFeedR2Publication043Core069(env, incomingItem) {',
  'async function syncExploreFeedR2Publication043Core069(env, incomingItem, catalogChanged103) {');
replace('await syncExploreCatalogTrack066(env, incomingItem, { isPublic: true });',
  'await syncExploreCatalogTrack066(env, incomingItem, {isPublic: true, catalogChanged103});');
replace('async function syncExploreFeedR2Publication043(env, incomingItem) {',
  'async function syncExploreFeedR2Publication043(env, incomingItem, catalogChanged103) {');
replace('await syncExploreFeedR2Publication043Core069(env, canonicalItem);',
  'await syncExploreFeedR2Publication043Core069(env, canonicalItem, catalogChanged103);');
replace('async function syncExploreFeedR2Private043Core069(env, trackId) {',
  'async function syncExploreFeedR2Private043Core069(env, trackId, catalogChanged103) {');
replace('await removeExploreCatalogTrack066(env, trackId);',
  'await removeExploreCatalogTrack066(env, trackId, catalogChanged103);');
replace('async function syncExploreFeedR2Private043(env, trackId) {',
  'async function syncExploreFeedR2Private043(env, trackId, catalogChanged103) {');
replace('await syncExploreFeedR2Private043Core069(env, trackId);',
  'await syncExploreFeedR2Private043Core069(env, trackId, catalogChanged103);');
replace('    syncExploreFeedR2Private043(env, row.id),',
  '    syncExploreFeedR2Private043(env, row.id, true),');
replace('async function syncExploreFeedR2OptionPatch043Core069(env, trackId, patch) {',
  'async function syncExploreFeedR2OptionPatch043Core069(env, trackId, patch, catalogChanged103) {');
replace('  if (isExploreR2CatalogEnabled066(env)) {\n    try {\n      const card = await readSharedTrackCard062(env, trackId);',
  `  if (isExploreR2CatalogEnabled066(env)) {
    try {
      if (sharedTrackCatalogWriter103(env)) {
        if (catalogChanged103) await requestTrackCatalogMutation103(env, trackId);
        return result;
      }
      const card = await readSharedTrackCard062(env, trackId);`);
replace('async function syncExploreFeedR2OptionPatch043(env, trackId, patch) {',
  'async function syncExploreFeedR2OptionPatch043(env, trackId, patch, catalogChanged103) {');
replace('await syncExploreFeedR2OptionPatch043Core069(env, trackId, patch);',
  'await syncExploreFeedR2OptionPatch043Core069(env, trackId, patch, catalogChanged103);');
replace(`  await env.DB.prepare(\`
    UPDATE tracks
    SET allow_next_song_apply = ?, allow_follower_save = ?, profile_pinned = ?, updated_at = ?
    WHERE id = ? AND owner_uid = ?
  \`).bind(next.allowNextSongApply, next.allowFollowerSave, next.profilePinned, now, row.id, authContext.uid).run();`,
  `  const catalogPinChanged103 = sharedTrackCatalogWriter103(env) && Number(row.profile_pinned || 0) !== next.profilePinned;
  const writeOptions = env.DB.prepare(\`
    UPDATE tracks
    SET allow_next_song_apply = ?, allow_follower_save = ?, profile_pinned = ?, updated_at = ?
    WHERE id = ? AND owner_uid = ?
  \` + (catalogPinChanged103 ? ' RETURNING is_public, status' : ''))
    .bind(next.allowNextSongApply, next.allowFollowerSave, next.profilePinned, now, row.id, authContext.uid);
  const pinnedRow103 = catalogPinChanged103 ? await writeOptions.first() : null;
  if (!catalogPinChanged103) await writeOptions.run();`);
replace('    }),\n    patchExploreProfileR2Publication043(env, authContext.uid, {\n      trackId: row.id,\n      remove: false,',
  '    }, Number(pinnedRow103?.is_public || 0) === 1 && pinnedRow103?.status === \'published\'),\n    patchExploreProfileR2Publication043(env, authContext.uid, {\n      trackId: row.id,\n      remove: false,');
replace('    await syncExploreFeedR2Publication043(env, feedItem);',
  `    await syncExploreFeedR2Publication043(env, feedItem,
      !wasPublic || (sharedTrackCatalogWriter103(env) && catalogOwnerFieldsChanged103(mapTrackRow(previous), feedItem)));`);
replace('    await syncExploreFeedR2Publication043(env, snapshotItem);\n    await patchExploreProfileR2Publication043',
  `    await syncExploreFeedR2Publication043(env, snapshotItem,
      !wasPublic || Number(row.profile_pinned || 0) !== next.profilePinned);
    await patchExploreProfileR2Publication043`);
replace('    await syncExploreFeedR2Private043(env, row.id);\n    await patchExploreProfileR2Publication043',
  '    await syncExploreFeedR2Private043(env, row.id, wasPublic);\n    await patchExploreProfileR2Publication043');
replace('                await syncExploreFeedR2Publication043(env, snapshotItem);',
  `                await syncExploreFeedR2Publication043(env, snapshotItem,
                  !wasPublic || Boolean(Number(row.profile_pinned || 0)) !== next.profilePinned);`);
replace('                await syncExploreFeedR2Private043(env, row.id);',
  '                await syncExploreFeedR2Private043(env, row.id, wasPublic);');

replace('var preview_entry_default2 = {\n  async scheduled',
  'var preview_entry_default2 = {\n  createTrackCatalogDriver103,\n  requestTrackCatalogMutation103,\n  async scheduled');

if (digest(source) !== after) throw Error('TRACK_CATALOG_RESULT_SHA_HOLD');
writeFileSync(path, source);
console.log('TRACK_CATALOG_EXACT_DELTA=PASS');
