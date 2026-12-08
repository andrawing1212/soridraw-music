import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const directory = process.env.SORIDRAW_REMOTE_WORKER_DIR;
if (!directory) throw Error('TRACK_CATALOG_WORKER_DIRECTORY_REQUIRED');
const path = join(directory, 'worker.js');
const digest = source => createHash('sha256').update(source).digest('hex');
const before = '8538d7cf237890f5719f2667f0fad4605babd741c8bbe472711aa63409f76be5';
const after = 'a648cabb17da6e8dbe9ce482ad94f8c8fd5a5e152eaba312954592ac013dc482';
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

// The projection recovery delta is scoped to the exact approved publication paths.
const publicationRecoveryEdits103 = [
  {"old":"async function syncExploreCatalogTrack066(env, item, options = {}) {","new":"function publicationRecoveryFor103(env) {\n  if (env?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103 === '1' && !env.__SORIDRAW_PUBLICATION_RECOVERY_103) {\n    throwApi('TRACK_CATALOG_WRITER_CUTOVER_REQUIRED','공개곡 인덱스 갱신을 아직 사용할 수 없습니다.',503);\n  }\n  return env?.__SORIDRAW_PUBLICATION_RECOVERY_103 || null;\n}\n\nfunction publicationTarget103(trackId, ownerUid, sourceId, beforePublic, operation, previous) {\n  return {\n    trackId, ownerUid, sourceId, beforePublic:Number(beforePublic), operation,\n    ...(previous === null ? {create:1} : {}),\n    ...(previous?.id ? {previousVersion:previous.updated_at ?? null,\n      previousPin:Number(previous.profile_pinned || 0)} : {}),\n  };\n}\n\nasync function mutatePublicationObject103(bucket, key, transform, create = false) {\n  if (!bucket) throw Error('PUBLICATION_PROJECTION_BUCKET_UNAVAILABLE');\n  for (let attempt = 0; attempt < 6; attempt++) {\n    const object = await bucket.get(key);\n    if (!object && !create) throw Error('PUBLICATION_PROJECTION_OBJECT_UNAVAILABLE');\n    if (object && !object.etag) throw Error('PUBLICATION_PROJECTION_ETAG_UNAVAILABLE');\n    const previous = object ? JSON.parse(await object.text()) : null;\n    const next = await transform(previous,object);\n    if (next === previous) return previous;\n    const saved = await bucket.put(key,JSON.stringify(next),{\n      onlyIf:object ? {etagMatches:object.etag} : {etagDoesNotMatch:'*'},\n      httpMetadata:{contentType:'application/json; charset=utf-8'},\n      customMetadata:object?.customMetadata,\n    });\n    if (saved) return next;\n  }\n  throw Error('PUBLICATION_PROJECTION_CONTENTION');\n}\n\nasync function reconcilePublicationProjection103(env, scope, claim, row, receipts) {\n  const {trackId,ownerUid,sourceId,operation} = claim;\n  const publicationVersion = Number(row.updated_at);\n  const isPublic = Number(row.is_public) === 1 && row.status === 'published';\n  const contentOnly = operation === 'content' && isPublic;\n  const optionsOnly = operation === 'options' && isPublic;\n  const shared = scope === 'shared';\n  const bucket = shared ? env.PROFILE_MEDIA : env.EXPLORE_CACHE;\n  if (!bucket || !env.PROFILE_MEDIA) throw Error('PUBLICATION_PROJECTION_BUCKET_UNAVAILABLE');\n  const cardKey = exploreSharedTrackCardKey062(trackId);\n  const readCurrentCard = async () => {\n    const object = await env.PROFILE_MEDIA.get(cardKey);\n    const current = object && JSON.parse(await object.text()).card;\n    if (!object?.etag || current?.id !== trackId || current.ownerUid !== ownerUid) {\n      throw Error('PUBLICATION_PROJECTION_CARD_UNAVAILABLE');\n    }\n    return {card:current,etag:object.etag};\n  };\n  if (!shared) {\n    const readProof = async () => {\n      const object = await env.PROFILE_MEDIA.get(publicationStateKey429(trackId));\n      return object && JSON.parse(await object.text());\n    };\n    let proof = await readProof();\n    if (Number(proof?.publicationVersion103 || 0) < publicationVersion && receipts.refreshShared) {\n      await receipts.refreshShared(claim);\n      proof = await readProof();\n    }\n    if (proof?.trackId !== trackId || proof.ownerUid !== ownerUid ||\n        Number(proof.publicationVersion103 || 0) !== publicationVersion) {\n      throw Error('PUBLICATION_SHARED_PROJECTION_PENDING');\n    }\n  }\n  const sharedProfileKey = exploreSharedProfileR2Key060(ownerUid);\n  const profileKey = shared ? sharedProfileKey : exploreProfileR2Key(ownerUid);\n  const profileObject = await env.PROFILE_MEDIA.get(sharedProfileKey);\n  const profileBundle = profileObject ? JSON.parse(await profileObject.text()) : null;\n  const profile = profileBundle?.body?.data?.profile;\n  const item = mapTrackRow({...row,\n    owner_nickname:profile?.nickname || '',\n    owner_avatar_url:profile?.avatarUrl || '',\n  });\n  const contentPatch = Object.fromEntries(\n    ['title','description','lyrics','style','primaryGenre','shareBundle','updatedAt'].map(key => [key,item[key]]));\n  const optionPatch = {\n    allowNextSongApply:item.allowNextSongApply,allowFollowerSave:item.allowFollowerSave,\n    profilePinned:item.profilePinned,\n  };\n  const mergeItem = (old,likes) => contentOnly ? mergeMusicNotePublicContent511(old,contentPatch)\n    : optionsOnly && old ? {...old,...optionPatch} : {\n    ...old,...item,stats:{...old?.stats,...item.stats,likeCount:likes},likeCount:likes,\n  };\n  const likeCountOf = card => Number(card.likeCount ?? card.stats?.likeCount ?? 0);\n  // Resolve the count after loading the destination ETag, including every\n  // CAS retry. Only the shared 448 destination owns its existing count.\n  const localCounts = new Map();\n  let localCardEtag;\n  let localPopularEtag;\n  const projectItem = async (old,destination) => {\n    const snapshot = (!shared || !old) && await readCurrentCard();\n    const source = snapshot ? snapshot.card : old;\n    const likes = likeCountOf(source);\n    if (!shared) {\n      localCounts.set(destination,likes);\n      localCardEtag = snapshot.etag;\n    }\n    const next = mergeItem(old,likes);\n    if (shared || (next.likeCount === likes && next.stats?.likeCount === likes)) return next;\n    return {...next,likeCount:likes,stats:{...next.stats,likeCount:likes}};\n  };\n\n  let ownerBundle;\n  if (shared) {\n    if (!isPublic) {\n      if (await bucket.head(cardKey)) await bucket.delete(cardKey);\n    } else {\n      const cardBundle = await mutatePublicationObject103(bucket,cardKey,previous => {\n        if (previous && (previous.trackId !== trackId || previous.card?.ownerUid !== ownerUid)) {\n          throw Error('PUBLICATION_PROJECTION_CARD_IDENTITY');\n        }\n        if (contentOnly && !previous?.card) throw Error('PUBLICATION_PROJECTION_CARD_UNAVAILABLE');\n        const card = mergeItem(previous?.card,likeCountOf(previous?.card || item));\n        if (previous && JSON.stringify(card) === JSON.stringify(previous.card)) return previous;\n        return {...previous,schemaVersion:EXPLORE_SHARED_TRACK_CARD_SCHEMA_062,trackId,card,updatedAt:Date.now()};\n      },!contentOnly);\n      if (contentOnly) await patchMusicNoteContentCatalog511(env,cardBundle.card,claim.catalogChanged === true);\n    }\n    if (!contentOnly && (operation !== 'options' ||\n        (isPublic && claim.previousPin !== Number(row.profile_pinned || 0)))) {\n      await requestTrackCatalogMutation103(env,trackId,true);\n    }\n    if (!contentOnly) ownerBundle = await mutatePublicationObject103(bucket,musicNotePublicationR2Key(ownerUid),previous =>\n      receipts.applyOwnerPublication103(previous,sourceId,{\n        trackId, status:isPublic ? 'public' : 'private',\n        allowNextSongApply:item.allowNextSongApply,\n        allowFollowerSave:item.allowFollowerSave,\n        profilePinned:item.profilePinned,\n      },publicationVersion));\n  } else if (!contentOnly) {\n    const object = await env.PROFILE_MEDIA.get(musicNotePublicationR2Key(ownerUid));\n    ownerBundle = object && JSON.parse(await object.text());\n    if (Number(ownerBundle?.states?.[sourceId]?.publicationVersion103 || 0) < publicationVersion) {\n      throw Error('PUBLICATION_SHARED_PROJECTION_PENDING');\n    }\n  }\n\n  const operationForFeed = !isPublic ? {kind:'private',trackId}\n    : contentOnly ? {kind:'options',trackId,patch:contentPatch,contentOnly511:true}\n    : optionsOnly ? {kind:'options',trackId,patch:optionPatch}\n    : {kind:'publish',trackId,item:{...item,likeCount:Number(item.stats?.likeCount || 0)}};\n  for (const sort of ['latest','popular']) {\n    const key = shared ? exploreSharedFeedR2Key059(sort) : exploreFeedR2Key(sort);\n    await mutatePublicationObject103(bucket,key,async (previous,object) => {\n      const fallback = !previous && !shared && await env.PROFILE_MEDIA.get(exploreSharedFeedR2Key059(sort));\n      const current = previous || (fallback && JSON.parse(await fallback.text()));\n      if (!Array.isArray(current?.payload?.data?.items)) throw Error('PUBLICATION_FEED_INVALID');\n      if (operationForFeed.kind === 'publish') {\n        const existing = current.payload.data.items.find(card => sharedFeedId069(card) === trackId);\n        if (!shared && sort === 'popular') {\n          // 448 owns the exact shared top page, including the displaced last item.\n          const authority = previous ? await env.PROFILE_MEDIA.get(exploreSharedFeedR2Key059(sort)) : fallback;\n          const ranked = previous ? authority && JSON.parse(await authority.text()) : current;\n          if (!authority?.etag || !Array.isArray(ranked?.payload?.data?.items)) throw Error('PUBLICATION_FEED_INVALID');\n          // Card is written before popular by 448: a stable card alone is\n          // insufficient to prove that the shared rank page has settled.\n          const snapshot = await readCurrentCard();\n          const likes = likeCountOf(snapshot.card);\n          const rankedItem = ranked.payload.data.items.find(card => sharedFeedId069(card) === trackId);\n          if (rankedItem && likeCountOf(rankedItem) !== likes) {\n            throw Error('PUBLICATION_LOCAL_LIKE_SNAPSHOT_CHANGED');\n          }\n          if (!rankedItem && ranked.payload.data.items.length >= EXPLORE_R2_FEED_LIMIT) {\n            const member = await env.DB.prepare(`\n              SELECT 1 AS present FROM (\n                SELECT d.id FROM explore_derived_tracks AS d INDEXED BY idx_explore_rank_popular\n                JOIN tracks AS c ON c.id=d.id WHERE c.is_public=1 AND c.status='published'\n                ORDER BY d.likes DESC,d.published_at DESC,d.id DESC LIMIT 40\n              ) WHERE id=?\n            `).bind(trackId).first();\n            if (member) throw Error('PUBLICATION_LOCAL_LIKE_SNAPSHOT_CHANGED');\n          }\n          localCounts.set(key,likes);\n          localCardEtag = snapshot.etag;\n          localPopularEtag = authority.etag;\n          return JSON.stringify(current.payload.data) === JSON.stringify(ranked.payload.data)\n            ? current : {...current,payload:{...current.payload,data:ranked.payload.data},updatedAt:Date.now()};\n        }\n        const feedItem = await projectItem(existing,key);\n        if (!existing) {\n          feedItem.commentCount ??= feedItem.stats?.commentCount ?? 0;\n          feedItem.playCount ??= feedItem.stats?.playCount ?? 0;\n        }\n        const next = sharedFeedNext069(current,sort,{...operationForFeed,item:feedItem});\n        if (next && sort === 'popular' && !existing && (current.payload.data.items.length >= EXPLORE_R2_FEED_LIMIT ||\n            object?.customMetadata?.stage416Public === '1')) {\n          // Reuse 448's indexed ordering when a publication would displace a\n          // member of a full page. The surrounding ETag fences a later release.\n          const ranked = await env.DB.prepare(`\n            SELECT 1 AS present FROM (\n              SELECT d.id FROM explore_derived_tracks AS d INDEXED BY idx_explore_rank_popular\n              JOIN tracks AS c ON c.id=d.id WHERE c.is_public=1 AND c.status='published'\n              ORDER BY d.likes DESC,d.published_at DESC,d.id DESC LIMIT 40\n            ) WHERE id=?\n          `).bind(trackId).first();\n          if (!ranked) return current;\n        }\n        return next || current;\n      }\n      if (!shared && operationForFeed.kind === 'options') {\n        const existing = current.payload.data.items.find(card => sharedFeedId069(card) === trackId);\n        if (!existing) return current;\n        return sharedFeedNext069(current,sort,{kind:'options',trackId,patch:await projectItem(existing,key)}) || current;\n      }\n      return sharedFeedNext069(current,sort,operationForFeed) || current;\n    },!shared);\n  }\n\n  await mutatePublicationObject103(bucket,profileKey,async previous => {\n    if (!previous && !shared) previous = profileBundle;\n    if (!validExploreProfileR2Bundle020(previous)) throw Error('PUBLICATION_PROFILE_INVALID');\n    const data = previous.body.data;\n    const existing = data.items.find(card => getProfileTrackId019(card) === trackId);\n    let items = data.items.filter(card => getProfileTrackId019(card) !== trackId);\n    if (isPublic && (existing || (!contentOnly && !optionsOnly))) {\n      items.push(await projectItem(existing,profileKey));\n    }\n    items = sortProfileTracks019(items).slice(0,PUBLIC_PROFILE_FIRST_VIEW_LIMIT);\n    let receipt = contentOnly ? null : receipts.readOwnerPublicationReceipt103(ownerBundle);\n    if (receipt && previous.publicationProjection103 && !receipts.hasPublicationProfileReceipt103(previous,receipt)) {\n      // A legacy writer can replace the owner snapshot between profile CAS attempts.\n      const object = await env.PROFILE_MEDIA.get(musicNotePublicationR2Key(ownerUid));\n      const current = object && JSON.parse(await object.text());\n      if (!current?.publicationProjection103?.generation) throw Error('PUBLICATION_OWNER_RECEIPT_PENDING');\n      receipt = receipts.readOwnerPublicationReceipt103(current);\n    }\n    const needBaseline = receipt?.revision > 0 && !receipts.hasPublicationProfileReceipt103(previous,receipt);\n    const otherTracks = needBaseline ? await env.DB.prepare(\n      \"SELECT COUNT(*) AS count FROM tracks WHERE owner_uid=? AND is_public=1 AND status='published' AND source_type IS NOT 'music_note'\"\n    ).bind(ownerUid).first() : null;\n    const count = receipt ? receipts.projectPublicationProfileCount103(previous,receipt,otherTracks?.count) : null;\n    const finalizeFirstPublisher = Boolean(previous.firstPublisherBootstrap066 && claim.create && isPublic);\n    if (!count && !finalizeFirstPublisher && JSON.stringify(items) === JSON.stringify(data.items)) return previous;\n    const revision = Math.max(Number(previous.revision || 0),Number(data.revision || 0)) + 1;\n    const updatedAt = Date.now();\n    const next = {\n      ...previous,\n      ...(count ? {publicationProjection103:count.publicationProjection103} : {}),\n      revision,updatedAt,\n      body:{...previous.body,data:{\n        ...data,items,revision,updatedAt,\n        profile:count ? {...data.profile,trackCount:count.trackCount} : data.profile,\n      }},\n    };\n    if (finalizeFirstPublisher) delete next.firstPublisherBootstrap066;\n    return next;\n  },!shared);\n\n  if (!shared) {\n    // A release can also finish between two different destination writes.\n    // Keep the durable obligation until all emitted counts agree.\n    if (new Set(localCounts.values()).size > 1 ||\n        (localPopularEtag && (await env.PROFILE_MEDIA.head(exploreSharedFeedR2Key059('popular')))?.etag !== localPopularEtag) ||\n        (localCardEtag && (await env.PROFILE_MEDIA.head(cardKey))?.etag !== localCardEtag)) {\n      throw Error('PUBLICATION_LOCAL_LIKE_SNAPSHOT_CHANGED');\n    }\n    return null;\n  }\n  // The state object and card have different ETags. Validate the exact card\n  // after committing its snapshot; a concurrent 448 write retries only state.\n  for (let retry = 0; retry < 6; retry++) {\n    let snapshot;\n    const state = await mutatePublicationObject103(bucket,publicationStateKey429(trackId),async previous => {\n      if (previous && (previous.trackId !== trackId || previous.ownerUid !== ownerUid)) {\n        throw Error('PUBLICATION_PROJECTION_STATE_IDENTITY');\n      }\n      const version = Number(previous?.publicationVersion103 || 0);\n      if (version > publicationVersion) return previous;\n      snapshot = isPublic ? await readCurrentCard() : null;\n      if (version === publicationVersion && (!isPublic ||\n          JSON.stringify(previous.card) === JSON.stringify(snapshot.card))) return previous;\n      return {\n        schemaVersion:1,trackId,ownerUid,status:isPublic ? 'public' : 'private',publicationVersion103:publicationVersion,\n        updatedAt:Math.max(Date.now(),Number(previous?.updatedAt || 0)+1),\n        ...(snapshot ? {card:snapshot.card} : {}),\n      };\n    },!contentOnly);\n    if (!snapshot || (await bucket.head(cardKey))?.etag === snapshot.etag) {\n      return {trackId,ownerUid,status:state.status,updatedAt:state.updatedAt};\n    }\n  }\n  throw Error('PUBLICATION_PROJECTION_CONTENTION');\n}\n\nasync function publicationRun103(env, recovery, claims, statement) {\n  if (!recovery) return statement.run();\n  const [result] = await recovery.execute(env.DB,claims,[statement]);\n  return result;\n}\n\nasync function reserveSinglePublication103(recovery, target) {\n  if (!recovery) return null;\n  try { return (await recovery.reserve([target]))[0]; }\n  catch {\n    throwApi('TRACK_CATALOG_WRITER_CUTOVER_REQUIRED','공개곡 복구 접수를 확인하지 못했습니다.',503);\n  }\n}\n\nasync function settlePublication103(recovery, claims) {\n  try {\n    await recovery.settle(claims);\n  } catch (error) {\n    throwApi('PUBLICATION_CONTENT_PROJECTION_PENDING', '공개곡 갱신을 확인하지 못했습니다.', 503);\n  }\n}\n\nasync function syncExploreCatalogTrack066(env, item, options = {}) {"},
  {"old": "var preview_entry_default2 = {\n  createTrackCatalogDriver103,", "new": "var preview_entry_default2 = {\n  reconcilePublicationProjection103,\n  publishPublicationInvalidation431,\n  createTrackCatalogDriver103,"},
  {"start": "async function handleMusicNotePublicationOptions017(", "end": "__name(handleMusicNotePublicationOptions017", "edits": [["  const now = Date.now();\n  const catalogPinChanged103", "  const recovery = publicationRecoveryFor103(env);\n  const claim = await reserveSinglePublication103(recovery,publicationTarget103(\n    row.id,authContext.uid,row.source_id,Number(row.is_public) === 1 && row.status === 'published','options',row));\n  const now = claim?.version ?? Date.now();\n  const catalogPinChanged103"], ["  const pinnedRow103 = catalogPinChanged103 ? await writeOptions.first() : null;", "  if (recovery) {\n    await publicationRun103(env,recovery,[claim],writeOptions);\n    await settlePublication103(recovery,[claim]);\n    const handle = await publicationResolveProfileHandle023(env,authContext.uid,'');\n    await invalidatePublicationProfileCaches017(request,env,authContext.uid,handle);\n    return json({ok:true,data:{\n      trackId:row.id,allowNextSongApply:next.allowNextSongApply === 1,\n      allowFollowerSave:next.allowFollowerSave === 1,profilePinned:next.profilePinned === 1,\n      mutation:'written',\n    }},200,cors);\n  }\n  const pinnedRow103 = catalogPinChanged103 ? await writeOptions.first() : null;"]]},
  {"start": "async function applyPublicationVisibilityTransition021(", "end": "__name(applyPublicationVisibilityTransition021", "edits": [["now, currentStatus) {", "now, currentStatus, recovery, claim) {"], ["await env.DB.prepare(`\n        UPDATE tracks", "await publicationRun103(env,recovery,[claim],env.DB.prepare(`\n        UPDATE tracks"], ["await env.DB.prepare(`\n      UPDATE tracks", "await publicationRun103(env,recovery,[claim],env.DB.prepare(`\n      UPDATE tracks"], ["await env.DB.prepare(`\n    UPDATE tracks", "await publicationRun103(env,recovery,[claim],env.DB.prepare(`\n    UPDATE tracks"], [".bind(now, trackId, uid).run();\n      return;", ".bind(now, trackId, uid));\n      return;"], [".bind(publishedAt, now, trackId, uid).run();", ".bind(publishedAt, now, trackId, uid));"], [".bind(now, trackId, uid).run();\n}", ".bind(now, trackId, uid));\n}"]]},
  {"start": "async function handleMusicNotePrivate017Core045(", "end": "async function handleMusicNotePrivate017(...args)", "edits": [["  const now = Date.now();\n  await applyPublicationVisibilityTransition021(env, authContext.uid, row.id, false, null, now, row.status);", "  const recovery = publicationRecoveryFor103(env);\n  const claim = await reserveSinglePublication103(recovery,publicationTarget103(\n    row.id,authContext.uid,row.source_id,row.status === 'published','private',row));\n  const now = claim?.version ?? Date.now();\n  await applyPublicationVisibilityTransition021(env, authContext.uid, row.id, false, null, now, row.status,recovery,claim);\n  if (recovery) {\n    await settlePublication103(recovery,[claim]);\n    const handle = await publicationResolveProfileHandle023(env,authContext.uid,'');\n    await invalidatePublicationProfileCaches017(request,env,authContext.uid,handle);\n    return json({ok:true,data:{trackId:row.id,isPublic:false,mutation:'written'}},200,cors);\n  }"]]},
  {"start": "async function handleMusicNotePublicationContent511(", "end": "async function handleMusicNotePublicationSingleWrite016(", "edits": [["  if (changed.length) {\n    const now = Math.max(Date.now(), Number(before.updated_at || 0) + 1);", "  if (changed.length) {\n    const recovery = env?.__SORIDRAW_PUBLICATION_RECOVERY_103;\n    const claim = recovery ? await reserveSinglePublication103(recovery,{\n      ...publicationTarget103(trackId,uid,sourceId,true,'content',before),\n      catalogChanged:catalogOwnerFieldsChanged103(mapTrackRow(before),mapTrackRow({...before,...Object.fromEntries(changed)})),\n    }) : null;\n    const now = claim?.version ?? Math.max(Date.now(), Number(before.updated_at || 0) + 1);"], ["    const row = await env.DB.prepare(", "    const statement = env.DB.prepare("], ["before.updated_at ?? null).first();\n    if (!row)", "before.updated_at ?? null);\n    let row;\n    if (recovery) {\n      try {\n        row = (await recovery.execute(env.DB,[claim],[statement]))[0]?.results?.[0];\n      } catch {\n        const current = await read();\n        if (!isPublic(current)) return reply('not-public');\n        if (current.updated_at !== before.updated_at && current.updated_at !== claim.version) {\n          throwApi('PUBLICATION_CONTENT_CONFLICT','공개곡이 변경되었습니다. 다시 확인해주세요.',409);\n        }\n        throwApi('PUBLICATION_CONTENT_PROJECTION_PENDING','공개곡 갱신을 확인하지 못했습니다.',503);\n      }\n    } else {\n      row = await statement.first();\n    }\n    if (!row)"], ["      throwApi('PUBLICATION_CONTENT_CONFLICT', '공개곡이 변경되었습니다. 다시 확인해주세요.', 409);\n    }\n  }", "      throwApi('PUBLICATION_CONTENT_CONFLICT', '공개곡이 변경되었습니다. 다시 확인해주세요.', 409);\n    }\n    if (recovery) {\n      await settlePublication103(recovery,[claim]);\n      await invalidatePublicationProfileCaches017(request,env,uid,'');\n      const card = await readSharedTrackCard062(env,trackId);\n      if (!card) {\n        if (!isPublic(await read())) return reply('not-public');\n        throwApi('PUBLICATION_CONTENT_PROJECTION_PENDING','공개곡 갱신을 확인하지 못했습니다.',503);\n      }\n      return reply('updated',card);\n    }\n  }"]]},
  {"start": "async function handleMusicNotePublicationSingleWrite016(", "end": "__name(handleMusicNotePublicationSingleWrite016", "edits": [["  let publicationR2ProvedNew361 = false;", "  let publicationR2ProvedNew361 = false;\n  let publicationBundlePresent103 = false;"], ["    const states = publicationPayload?.states && typeof publicationPayload.states === 'object'", "    publicationBundlePresent103 = Boolean(publicationPayload);\n    const states = publicationPayload?.states && typeof publicationPayload.states === 'object'"], ["  const now = Date.now();", "  let now = Date.now();"], ["  if (visibilityTransitionOnly022) {", "  const recovery = publicationRecoveryFor103(env);\n  if (recovery && !previous?.id && !publicationBundlePresent103) {\n    const other = await env.DB.prepare(\n      \"SELECT 1 FROM tracks WHERE owner_uid=? AND source_type='music_note' LIMIT 1\"\n    ).bind(authContext.uid).first();\n    if (other) throwApi('TRACK_CATALOG_WRITER_CUTOVER_REQUIRED','공개곡 목록의 기존 스냅샷을 확인하지 못했습니다.',503);\n    await mutatePublicationObject103(env.PROFILE_MEDIA,musicNotePublicationR2Key(authContext.uid),\n      existing => existing || {schemaVersion:MUSIC_NOTE_PUBLICATION_R2_SCHEMA_VERSION,states:{},itemCount:0,updatedAt:now},true);\n  }\n  const claim = await reserveSinglePublication103(recovery,publicationTarget103(\n    source.id,authContext.uid,source.sourceId,wasPublic,'publish',previous?.id ? previous : null));\n  now = claim?.version ?? now;\n  if (visibilityTransitionOnly022) {"], ["      previous?.status\n    );", "      previous?.status,recovery,claim\n    );"], ["      await env.DB.prepare(`\n        UPDATE tracks", "      await publicationRun103(env,recovery,[claim],env.DB.prepare(`\n        UPDATE tracks"], [".bind(now, source.id, authContext.uid).run();", ".bind(now, source.id, authContext.uid));"], ["      await env.DB.prepare(`\n        INSERT INTO tracks", "      await publicationRun103(env,recovery,[claim],env.DB.prepare(`\n        INSERT INTO tracks"], ["        now\n      ).run();", "        now\n      ));"], ["  try {\n    await syncExploreFeedR2Publication043(env, feedItem,", "  if (recovery) {\n    await settlePublication103(recovery,[claim]);\n    await invalidatePublicationProfileCaches017(request,env,authContext.uid,profile?.handle || '');\n    return json({ok:true,data:{\n      trackId:source.id,published:true,sourceType:source.sourceType,sourceId:source.sourceId,\n      sourceSubTrackKey:source.sourceSubTrackKey,sunoUrlPrimary:source.sunoUrlPrimary,\n      snapshotItem:feedItem,allowNextSongApply:resolvedOptions.allowNextSongApply === 1,\n      allowFollowerSave:resolvedOptions.allowFollowerSave === 1,profilePinned:resolvedOptions.profilePinned === 1,\n      mutation:visibilityTransitionOnly022 ? 'visibility-transition' : 'written',\n    }},200,cors);\n  }\n  try {\n    await syncExploreFeedR2Publication043(env, feedItem,"]]},
  {"start": "async function handleMusicNoteVisibility047(", "end": "async function handleVisibilityR2Core(", "edits": [["  const now = Date.now();\n\n  if (changed) {\n    await env.DB.prepare(`UPDATE tracks", "  const recovery = publicationRecoveryFor103(env);\n  const claim = changed ? await reserveSinglePublication103(recovery,publicationTarget103(\n    row.id,authContext.uid,row.source_id,wasPublic,'visibility',row)) : null;\n  const now = claim?.version ?? Date.now();\n\n  if (changed) {\n    await publicationRun103(env,recovery,[claim],env.DB.prepare(`UPDATE tracks"], ["      authContext.uid,\n    ).run();", "      authContext.uid,\n    ));\n    if (recovery) await settlePublication103(recovery,[claim]);"], ["  if (nextPublic) {\n    await syncExploreFeedR2Publication043", "  if (!recovery) {\n  if (nextPublic) {\n    await syncExploreFeedR2Publication043"], ["  await invalidatePublicationProfileCaches017(request, env, authContext.uid, String(profile?.handle || ''));", "  }\n  await invalidatePublicationProfileCaches017(request, env, authContext.uid, String(profile?.handle || ''));"]]},
  {"start": "async function handleVisibilityR2CoreLegacy017(", "end": "__name(handleVisibilityR2CoreLegacy017", "edits": [["    SELECT source_type, source_id, is_public, status, allow_next_song_apply, allow_follower_save, profile_pinned FROM tracks", "    SELECT id, source_type, source_id, is_public, status, updated_at, allow_next_song_apply, allow_follower_save, profile_pinned FROM tracks"], ["  const now = Date.now();", "  const recovery = previousFirstViewTrack?.source_type === 'music_note' ? publicationRecoveryFor103(env) : null;\n  const beforePublic = Number(previousFirstViewTrack?.is_public) === 1 && previousFirstViewTrack?.status === 'published';\n  if (recovery && Boolean(Number(previousFirstViewTrack.is_public)) === body.isPublic) {\n    return json({ok:true,data:{trackId,isPublic:body.isPublic}},200,cors);\n  }\n  const claim = await reserveSinglePublication103(recovery,publicationTarget103(\n    trackId,authContext.uid,previousFirstViewTrack?.source_id,beforePublic,'legacy-visibility',previousFirstViewTrack));\n  const now = claim?.version ?? Date.now();"], ["  await env.DB.batch(statements);\n  await refreshTrackSearchIndex(env, trackId);", "  if (recovery) {\n    // This Music Note fallback runs only for an unpublished row. The existing\n    // FTS removal now commits beside visibility, so it cannot be lost on exit.\n    statements.push(env.DB.prepare('DELETE FROM track_search_fts WHERE track_id = ?').bind(trackId));\n    await recovery.execute(env.DB,[claim],statements);\n    await settlePublication103(recovery,[claim]);\n    return json({ok:true,data:{trackId,isPublic:body.isPublic}},200,cors);\n  }\n  await env.DB.batch(statements);\n  await refreshTrackSearchIndex(env, trackId);"]]},
  {"start": "async function handleMusicNotePublicationBatch048(", "end": "// SORIDRAW_EXPLORE_LIKE_EDGE_RATE_LIMIT_054_20260915", "edits": [["  const registeredMutations = ordered.filter((mutation) => mutation.registered);", "  const recovery = publicationRecoveryFor103(env);\n  const committedClaims = new Map();\n  const registeredMutations = ordered.filter((mutation) => mutation.registered);"], ["        const updateStatements = [];\n        const updateMutations = [];", "        const updateStatements = [];\n        const updateMutations = [];\n        const warmTargets = [];"], ["          values.push(mutationNow);\n          const requirePublished = mutation.status === 'public' ? 1 : 0;\n          updateStatements.push(env.DB.prepare(`UPDATE tracks", "          const requirePublished = mutation.status === 'public' ? 1 : 0;\n          warmTargets.push({...publicationTarget103(mutation.trackId,authContext.uid,mutation.sourceId,\n            previousState?.status === 'public','batch',undefined),warm:previousValues});\n          const prepareWarm103 = version => env.DB.prepare(`UPDATE tracks"], ["            ...values,\n            mutation.trackId,\n            authContext.uid,\n            requirePublished,", "            ...values,version,\n            mutation.trackId,\n            authContext.uid,\n            requirePublished,"], ["            ...guardValues,\n          ));\n          updateMutations.push(mutation);", "            ...guardValues,\n          );\n          updateStatements.push(recovery ? prepareWarm103 : prepareWarm103(mutationNow));\n          updateMutations.push(mutation);"], ["          const updateResults = await env.DB.batch(updateStatements);", "          const claims = recovery ? await recovery.reserve(warmTargets) : null;\n          const updateResults = recovery ? await recovery.execute(env.DB,claims,\n            updateStatements.map((make,index) => make(claims[index].version)))\n            : await env.DB.batch(updateStatements);\n          if (claims) for(let i=0;i<claims.length;i++) {\n            if (updateResults?.[i]?.results?.length) committedClaims.set(claims[i].trackId,claims[i]);\n          }"], ["          const statements = [];\n          for (const item of direct) {", "          const statements = [];\n          const coldTargets = [];\n          for (const item of direct) {"], ["            values.push(now);\n            statements.push(env.DB.prepare(`UPDATE tracks SET ", "            coldTargets.push(publicationTarget103(item.row.id,authContext.uid,item.row.source_id,\n              item.wasPublic,'batch',item.row));\n            const prepareCold103 = version => env.DB.prepare(`UPDATE tracks SET "], ["              ...values,\n              item.row.id,", "              ...values,version,\n              item.row.id,"], ["              authContext.uid,\n            ));\n          }\n\n          let batchCommitted", "              authContext.uid,\n            );\n            statements.push(recovery ? prepareCold103 : prepareCold103(now));\n          }\n\n          let batchCommitted"], ["              await env.DB.batch(statements);", "              const claims = recovery ? await recovery.reserve(coldTargets) : null;\n              if (claims) {\n                await recovery.execute(env.DB,claims,statements.map((make,index) => make(claims[index].version)));\n                for(const claim of claims) committedClaims.set(claim.trackId,claim);\n              } else {\n                await env.DB.batch(statements);\n              }"], ["          const publicationTransitions = [];\n          for (const item of successfulDirect) {", "          if (recovery && committedClaims.size) await settlePublication103(recovery,[...committedClaims.values()]);\n          const publicationTransitions = [];\n          for (const item of successfulDirect) {"], ["              updated_at: changed ? now : Number(row.updated_at || now),", "              updated_at: changed ? committedClaims.get(row.id)?.version ?? now : Number(row.updated_at || now),"], ["            try {\n              if (next.isPublic) {", "            if (!recovery) {\n            try {\n              if (next.isPublic) {"], ["            resultsBySource.set(mutation.sourceId, {\n              ok: true,\n              sourceId: mutation.sourceId,\n              trackId: row.id,\n              status: next.isPublic ? 'public' : 'private',", "            }\n            resultsBySource.set(mutation.sourceId, {\n              ok: true,\n              sourceId: mutation.sourceId,\n              trackId: row.id,\n              status: next.isPublic ? 'public' : 'private',"]]},
  {"start": "async function handleMusicNotePublicationR2Bundle(", "end": "__name(handleMusicNotePublicationR2Bundle", "edits": [["    await writeMusicNotePublicationR2Payload(env, authContext.uid, cached);", "    if (env?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103 === '1') {\n      cached = await mutatePublicationObject103(env.PROFILE_MEDIA,musicNotePublicationR2Key(authContext.uid),\n        previous => previous || cached,true);\n    } else {\n      await writeMusicNotePublicationR2Payload(env, authContext.uid, cached);\n    }"]]},
  {"start": "async function writeExploreSharedProfile060(", "end": "async function mirrorExploreLocalProfile060(", "edits": [["    if (oldObject412) {\n      const stored412 = JSON.parse(await oldObject412.text());", "    if (oldObject412) {\n      const stored412 = JSON.parse(await oldObject412.text());"], ["      }\n    }\n    const saved412 = await bucket.put", "      }\n      if (env?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103 === '1' &&\n          validExploreProfileR2Bundle020(stored412) && stored412.publicationProjection103 &&\n          (stored412.publicationProjection103.generation !== candidate412.publicationProjection103?.generation ||\n           Number(stored412.publicationProjection103.revision) > Number(candidate412.publicationProjection103?.revision || 0))) {\n        const source = candidate412.body.data;\n        const settled = stored412.body.data;\n        candidate412 = {\n          ...candidate412,publicationProjection103:stored412.publicationProjection103,\n          revision:Math.max(Number(candidate412.revision || 0),Number(stored412.revision || 0)),\n          body:{...candidate412.body,data:{...source,items:settled.items,\n            revision:Math.max(Number(source.revision || 0),Number(settled.revision || 0)),\n            profile:{...source.profile,trackCount:settled.profile.trackCount},\n          }},\n        };\n      }\n    }\n    const saved412 = await bucket.put"]]}
];
for (const edit of publicationRecoveryEdits103) {
  if (edit.start === undefined) {
    replace(edit.old, edit.new);
    continue;
  }
  const start = source.indexOf(edit.start);
  const end = source.indexOf(edit.end, start + edit.start.length);
  if (start < 0 || end < start) throw Error('PUBLICATION_RECOVERY_SCOPE_HOLD');
  const original = source.slice(start,end);
  let next = original;
  for (const [from,to] of edit.edits) {
    if (next.split(from).length !== 2) throw Error('PUBLICATION_RECOVERY_ANCHOR_HOLD');
    next = next.replace(from, () => to);
  }
  replace(original,next);
}
if (digest(source) !== after) throw Error('TRACK_CATALOG_RESULT_SHA_HOLD');
writeFileSync(path, source);
console.log('TRACK_CATALOG_EXACT_DELTA=PASS');
