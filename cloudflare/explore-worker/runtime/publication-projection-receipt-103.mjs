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
  if (Number(previous?.publicationVersion103 || 0) >= version) return bundle;

  const receipt = readReceipt(bundle[receiptKey]);
  const delta = Number(state.status === 'public') - Number(previous?.status === 'public');
  const publicNotes = receipt.publicNotes ?? Object.values(bundle.states)
    .reduce((total,entry) => total + Number(entry?.status === 'public'),0);
  return {
    ...bundle,
    states:{...bundle.states,[sourceId]:{...state,publicationVersion103:version}},
    itemCount:Number(bundle.itemCount ?? Object.keys(bundle.states).length) + Number(!previous),
    updatedAt:Math.max(Number(bundle.updatedAt || 0),version),
    [receiptKey]:{
      revision:receipt.revision + 1,visibilityDelta:receipt.visibilityDelta + delta,
      publicNotes:publicNotes + delta,
    },
  };
}

export function readOwnerPublicationReceipt103(bundle) {
  return readReceipt(bundle?.[receiptKey]);
}

// Profile count and the watermark are committed by the caller's single ETag
// PUT. A successful but unacknowledged PUT cannot reapply its count.
export function hasPublicationProfileReceipt103(bundle) {
  return bundle?.[receiptKey] != null;
}

export function projectPublicationProfileCount103(bundle, incoming, otherPublicTracks) {
  const previous = readReceipt(bundle?.[receiptKey]);
  const next = readReceipt(incoming);
  if (previous.revision >= next.revision) return null;
  const profile = bundle?.body?.data?.profile;
  if (!profile) throw Error('PUBLICATION_PROFILE_MISSING');
  const count = Number(profile.trackCount ?? profile.track_count);
  if (!Number.isSafeInteger(count) || count < 0) throw Error('PUBLICATION_PROFILE_COUNT_INVALID');
  // A rebuilt legacy profile may already contain the current canonical count.
  // Initialize from exact owner data instead of replaying the entire delta.
  if (!hasPublicationProfileReceipt103(bundle) && !Number.isSafeInteger(otherPublicTracks)) {
    throw Error('PUBLICATION_PROFILE_BASELINE_REQUIRED');
  }
  const trackCount = hasPublicationProfileReceipt103(bundle)
    ? count + next.visibilityDelta - previous.visibilityDelta : otherPublicTracks + next.publicNotes;
  if (trackCount < 0) throw Error('PUBLICATION_PROFILE_BASELINE_MISMATCH');
  return {trackCount,[receiptKey]:next};
}
