// These two functions are copied verbatim into the pinned Worker module.
export function reservedCuratedEnv1521(env, receipt, requested) {
  if (!Number.isSafeInteger(receipt?.generation) || receipt.generation <= 0 ||
      receipt.reserved !== true || !Array.isArray(receipt.trackIds) ||
      receipt.trackIds.length !== requested.length ||
      !requested.every((id, i) => id === receipt.trackIds[i])) {
    throw Error('CURATED_REPAIR_RECEIPT_MISMATCH_1521');
  }
  const ids = new Set(receipt.trackIds);
  return new Proxy(env, { get(target, key, receiver) {
    return key === curatedReservationKey1521 ? ids : Reflect.get(target, key, receiver);
  } });
}

const curatedReservationKey1521 = Symbol('APP468 reserved tracks');

export function curatedTrackStep1521(env, id) {
  return env[curatedReservationKey1521]?.has(id) ? 1 : 0;
}

function exactly(source, from, to) {
  if (source.split(from).length !== 2) throw Error('Missing or ambiguous reservation anchor: ' + from);
  return source.replace(from, () => to);
}

// Apply only after the eight 29e5e44 function edits. Keep SQL parameters and
// match the track ID bound to each statement, including mixed batch requests.
export function bindCuratedWritesToReceipts1521(patched) {
  const ids = {
    applyPublicationVisibilityTransition021: ['trackId', 'trackId', 'trackId'],
    handleMusicNotePublicationSingleWrite016: ['source.id', 'source.id'],
    handlePublicationR2CoreLegacy016: ['source.id'],
    handleMusicNoteVisibility047: ['row.id'],
    handleVisibilityR2CoreLegacy017: ['trackId'],
    handleMusicNotePublicationBatch048: ['mutation.trackId', 'item.row.id'],
  };
  let output = patched.entry;
  for (const { name, old, next } of patched.changed) {
    let guarded = next;
    if (ids[name]) {
      const targets = ids[name];
      let index = 0;
      guarded = guarded.replace(/(curated_write_version=(?:tracks\.)?curated_write_version\+)1,/g, (_, prefix) =>
        prefix + '${curatedTrackStep1521(env, ' + targets[index++] + ')},');
      if (index !== targets.length) throw Error('Track marker count: ' + name);
      if (name === 'handleVisibilityR2CoreLegacy017') {
        const marker = /env\.DB\.prepare\(("UPDATE curated_picks SET curated_write_version=[^"]*")\)\.bind\(trackId\)/.exec(guarded);
        if (!marker) throw Error('Library removal marker missing');
        guarded = exactly(guarded, marker[0], 'env.DB.prepare(curatedTrackStep1521(env, trackId) ? ' + marker[1]
          + ' : "DELETE FROM curated_picks WHERE track_id = ? AND collection_key=\'soridraw\'").bind(trackId)');
      }
    } else if (name === 'handleCurationMutation307') {
      // A shadow-off request can outlive its version. Leave that request's
      // original SQL intact so that the D1 enforcement triggers reject it.
      const sql = (s) => [...s.matchAll(/env\.DB\.prepare\(\s*((?:`\s*(?:INSERT INTO|DELETE FROM|UPDATE) curated_picks[^`]*`|"(?:DELETE FROM|UPDATE) curated_picks[^"]*"))/g)].map((m) => m[1]);
      const original = sql(old), marked = sql(next);
      if (original.length !== 2 || marked.length !== 2) throw Error('Direct curation SQL anchors');
      marked.forEach((statement, i) => { guarded = exactly(guarded, statement,
        '(directCuratedTicket469 ? ' + statement + ' : ' + original[i] + ')'); });
    } else if (name === 'handleCurationWrite') {
      const condition = "collection === 'soridraw'";
      if (guarded.split(condition).length !== 5) throw Error('Base collection marker anchors');
      guarded = guarded.replaceAll(condition, condition + ' && curatedTrackStep1521(env, trackId)');
    } else throw Error('Unknown curated writer ' + name);
    output = exactly(output, next, guarded);
  }
  // Only the acknowledged, internal DO reply can attach this request's IDs.
  // Preserve binding proxies and keep concurrent requests' envs independent.
  output = exactly(output, 'curatedRepairTicket468 = {',
    'env = reservedCuratedEnv1521(env, payload468.data, affected468);\n          curatedRepairTicket468 = {');
  // The direct curator uses a single-track ticket and its existing try/catch.
  const direct = /return\s*\{\s*stub,\s*generation:\s*Number\(data\.data\.generation\s*\|\|\s*0\)\s*\};/.exec(output);
  if (!direct) throw Error('Direct reservation response anchor');
  output = exactly(output, direct[0], 'reservedCuratedEnv1521(env, data.data, [trackId]);\n  ' + direct[0]);
  return 'const curatedReservationKey1521 = Symbol("APP468 reserved tracks");\n'
    + reservedCuratedEnv1521.toString() + '\n' + curatedTrackStep1521.toString() + '\n' + output;
}
