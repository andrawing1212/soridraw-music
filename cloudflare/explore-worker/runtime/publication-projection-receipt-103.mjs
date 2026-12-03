const receiptKey = 'publicationProjection103';

function readReceipt(value) {
  if (value == null) return {revision:0, visibilityDelta:0};
  if (!Number.isSafeInteger(value.revision) || value.revision < 0 ||
      !Number.isSafeInteger(value.visibilityDelta) || !Number.isSafeInteger(value.publicNotes) ||
      value.publicNotes < 0) throw Error('PUBLICATION_PROFILE_RECEIPT_INVALID');
  return value;
}

// Store the owner aggregate and the exact source state in the same existing
// R2 object. One cumulative receipt covers concurrent changes to other tracks.
export function applyOwnerPublication103(bundle, sourceId, state, version) {
  if (!bundle?.states || !Number.isSafeInteger(version) || version <= 0 ||
      !sourceId || !state?.trackId || !['public','private'].includes(state.status)) {
    throw Error('PUBLICATION_OWNER_STATE_INVALID');
  }
  const previous = Object.hasOwn(bundle.states, sourceId) ? bundle.states[sourceId] : null;
  if (previous && previous.trackId !== state.trackId) throw Error('PUBLICATION_OWNER_STATE_IDENTITY');
  const alreadyApplied = Number(previous?.publicationVersion103 || 0) >= version;
  if (alreadyApplied && bundle[receiptKey]?.generation) return bundle;
  if (alreadyApplied) state = previous;

  const receipt = readReceipt(bundle[receiptKey]);
  const delta = Number(state.status === 'public') - Number(previous?.status === 'public');
  const publicNotes = (receipt.generation ? receipt.publicNotes : null) ?? Object.values(bundle.states)
    .reduce((total,entry) => total + Number(entry?.status === 'public'),0);
  return {
    ...bundle,
    states:{...bundle.states,[sourceId]:{...state,publicationVersion103:alreadyApplied ? previous.publicationVersion103 : version}},
    itemCount:Number(bundle.itemCount ?? Object.keys(bundle.states).length) + Number(!previous),
    updatedAt:Math.max(Number(bundle.updatedAt || 0),version),
    [receiptKey]:{
      generation:receipt.generation || crypto.randomUUID(),
      revision:(receipt.generation ? receipt.revision : 0) + 1,
      visibilityDelta:(receipt.generation ? receipt.visibilityDelta : 0) + delta,
      publicNotes:publicNotes + delta,
    },
  };
}

export function readOwnerPublicationReceipt103(bundle) {
  return readReceipt(bundle?.[receiptKey]);
}

// Profile count and the watermark are committed by the caller's single ETag
// PUT. A successful but unacknowledged PUT cannot reapply its count.
export function hasPublicationProfileReceipt103(bundle, incoming) {
  return Boolean(incoming?.generation && bundle?.[receiptKey]?.generation === incoming.generation);
}

export function projectPublicationProfileCount103(bundle, incoming, otherPublicTracks) {
  const previous = readReceipt(bundle?.[receiptKey]);
  const next = readReceipt(incoming);
  const sameGeneration = hasPublicationProfileReceipt103(bundle,next);
  if (sameGeneration && previous.revision >= next.revision) return null;
  const profile = bundle?.body?.data?.profile;
  if (!profile) throw Error('PUBLICATION_PROFILE_MISSING');
  const count = Number(profile.trackCount ?? profile.track_count);
  if (!Number.isSafeInteger(count) || count < 0) throw Error('PUBLICATION_PROFILE_COUNT_INVALID');
  // A rebuilt legacy profile may already contain the current canonical count.
  // Initialize from exact owner data instead of replaying the entire delta.
  if (!sameGeneration && !Number.isSafeInteger(otherPublicTracks)) {
    throw Error('PUBLICATION_PROFILE_BASELINE_REQUIRED');
  }
  const trackCount = sameGeneration
    ? count + next.visibilityDelta - previous.visibilityDelta : otherPublicTracks + next.publicNotes;
  if (trackCount < 0) throw Error('PUBLICATION_PROFILE_BASELINE_MISMATCH');
  return {trackCount,[receiptKey]:next};
}
