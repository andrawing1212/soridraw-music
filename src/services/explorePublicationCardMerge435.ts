// app435: Publication live-cards describe title/visibility/metadata, NOT an
// authoritative public like-count change. Like counts have their own 192
// changed-card settlement channel, and a same-UID private optimistic overlay.
// A delayed publication snapshot must never roll back either one.
export const mergeExplorePublicationCardPreservingLikeCount435 = <T extends { likeCount?: unknown }>(
  existing: T,
  publication: Partial<T>,
  settledCount: number | null = null,
): T => {
  const merged = { ...existing, ...publication };
  // APP524's independently settled public R2 card outranks cached rows.
  if (typeof settledCount === 'number' && Number.isSafeInteger(settledCount) && settledCount >= 0) {
    merged.likeCount = settledCount;
  } else if (typeof existing.likeCount === 'number'
      && Number.isSafeInteger(existing.likeCount) && existing.likeCount >= 0) {
    merged.likeCount = existing.likeCount;
  }
  return merged;
};
