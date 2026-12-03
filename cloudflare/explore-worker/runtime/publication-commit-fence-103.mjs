// The deadline is evaluated on D1, inside the same transaction as the
// existing writes. A reservation may only be retired after a primary read
// observes its commit version or proves that its deadline has passed.
const databaseNowMs = "CAST(unixepoch('subsec') * 1000 AS INTEGER)";

export function publicationFenceStatement103(db, claims) {
  if (!claims.length || claims.some(claim => !Number.isSafeInteger(claim.version) ||
      !Number.isSafeInteger(claim.deadline) || claim.version >= claim.deadline)) {
    throw Error('PUBLICATION_RESERVATION_INVALID');
  }
  const deadline = Math.min(...claims.map(claim => claim.deadline));
  return db.prepare(`
    SELECT CASE WHEN ${databaseNowMs} < ? AND NOT EXISTS (
      SELECT 1
      FROM json_each(?) AS reservation
      LEFT JOIN tracks AS t ON t.id=json_extract(reservation.value,'$.trackId')
      WHERE CASE WHEN t.id IS NULL THEN
        json_extract(reservation.value,'$.create') IS NOT 1
      ELSE
        t.owner_uid IS NOT json_extract(reservation.value,'$.ownerUid')
        OR t.source_type IS NOT 'music_note'
        OR t.source_id IS NOT json_extract(reservation.value,'$.sourceId')
        OR COALESCE(t.updated_at,0) >= json_extract(reservation.value,'$.version')
        OR (json_type(reservation.value,'$.previousVersion') IS NOT NULL
            AND t.updated_at IS NOT json_extract(reservation.value,'$.previousVersion'))
        OR (json_type(reservation.value,'$.warm') IS NOT NULL AND (
            COALESCE(t.allow_next_song_apply,0) IS NOT json_extract(reservation.value,'$.warm.allow_next_song_apply')
            OR COALESCE(t.allow_follower_save,0) IS NOT json_extract(reservation.value,'$.warm.allow_follower_save')
            OR COALESCE(t.profile_pinned,0) IS NOT json_extract(reservation.value,'$.warm.profile_pinned')))
        OR (CASE WHEN t.is_public=1 AND t.status='published' THEN 1 ELSE 0 END)
          IS NOT json_extract(reservation.value,'$.beforePublic')
      END
    ) THEN 1 ELSE json('publication commit fence rejected') END AS publication_fence
  `).bind(deadline, JSON.stringify(claims));
}

export async function executePublicationBatch103(db, claims, statements) {
  if (!statements.length) return [];
  if (!claims) return db.batch(statements);
  return (await db.batch([publicationFenceStatement103(db, claims), ...statements])).slice(1);
}

export async function observePublicationCommit103(db, claim) {
  const result = await db.prepare(`
    SELECT (${databaseNowMs} >= ?) AS publication_fence_closed, t.*,
      COALESCE(s.like_count,0) AS like_count,COALESCE(s.comment_count,0) AS comment_count,
      COALESCE(s.play_count,0) AS play_count
    FROM (SELECT 1) AS proof
    LEFT JOIN tracks AS t ON t.id=? AND t.owner_uid=?
      AND t.source_type='music_note' AND t.source_id=?
    LEFT JOIN track_stats AS s ON s.track_id=t.id
  `).bind(claim.deadline, claim.trackId, claim.ownerUid, claim.sourceId).first();
  if (!result) throw Error('PUBLICATION_PRIMARY_PROOF_UNAVAILABLE');
  if (result.id && Number(result.updated_at) === claim.version) {
    return {status:'committed', row:result};
  }
  if (!result.publication_fence_closed) return {status:'pending'};
  if (!result.id || Number(result.updated_at || 0) < claim.version) return {status:'not-committed'};
  // An observed newer row is not evidence that this ticket failed to commit.
  // Keep its projection obligation and reconcile from the new canonical row.
  return {status:'superseded', row:result};
}
