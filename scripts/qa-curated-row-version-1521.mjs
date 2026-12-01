import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// One-shot SQL fixture on the existing APP768 Cloudflare QA database.
const account = 'b60fcd62c679c64db19f0b0e0c2f3429';
const database = 'soridraw-qa-app768-d1';
const sharedProductionD1 = '217ef5b1-5d80-4f7c-afc7-9e07eb05c06b';
const root = 'https://api.cloudflare.com/client/v4/accounts/' + account + '/d1/database';
const token = process.env.CLOUDFLARE_QA_DATA_TOKEN;
const run = process.env.GITHUB_RUN_ID;
assert(process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REPOSITORY === 'andrawing1212/soridraw-music'
  && process.env.GITHUB_REF === 'refs/heads/qa/curated-row-version-1521'
  && process.env.GITHUB_ACTOR === 'andrawing1212' && process.env.GITHUB_RUN_ATTEMPT === '1'
  && process.env.GITHUB_EVENT_NAME === 'push' && /^\d{8,20}$/.test(run ?? '')
  && (token?.length ?? 0) >= 20, 'QA1521_RUN_SCOPE');

async function request(path, payload) {
  const response = await fetch(path, {
    method: payload ? 'POST' : 'GET', redirect: 'error',
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', 'Content-Type': 'application/json' },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
    signal: AbortSignal.timeout(20000),
  });
  const body = await response.json().catch(() => null);
  return { ok: response.ok && body?.success === true, status: response.status, body };
}
const listed = await request(root + '?per_page=100');
assert(listed.ok, 'QA1521_LIST_HTTP_' + listed.status);
const inventory = listed.body.result?.databases ?? listed.body.result;
assert(Array.isArray(inventory), 'QA1521_DB_INVENTORY');
const named = inventory.filter(db => db.name === database);
assert(named.length === 1 && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(named[0].uuid ?? '')
  && named[0].uuid !== sharedProductionD1, 'QA1521_DB_IDENTITY');
const queryUrl = root + '/' + named[0].uuid + '/query';

const prefix = 'qa1521_' + run + '_';
const tracks = prefix + 'tracks', stats = prefix + 'track_stats', picks = prefix + 'curated_picks';
const rev = 'curated_write_version';
const at = 1800000000000;
const fixture = readFileSync('cloudflare/explore-worker/scripts/fixtures/canonical-schema.sql', 'utf8');
const q = (sql, ...params) => ({ sql, params: params.map(String) });
function tableDDL(original, added = '') {
  const line = fixture.split('\n').find(value => value.startsWith('CREATE TABLE ' + original + ' ('));
  assert(line?.endsWith(');'), 'QA1521_SOURCE_SCHEMA_' + original);
  return line.slice(0, -2).replaceAll(/\btracks\b/g, tracks).replaceAll(/\btrack_stats\b/g, stats) + added + ')';
}
const marker = ', ' + rev + ' INTEGER NOT NULL DEFAULT 0 CHECK (typeof(' + rev + ")='integer')";
const indexes = [
  ['tracks_latest_order', tracks, '(published_at DESC,id DESC)'],
  ['tracks_owner_latest', tracks, '(owner_uid,published_at DESC)'],
  ['tracks_owner_source', tracks, '(owner_uid,source_type,source_id,source_subtrack_key)'],
  ['tracks_primary_genre', tracks, '(primary_genre,published_at DESC,id DESC)'],
  ['picks_track', picks, '(track_id)'],
  ['picks_order', picks, '(collection_key,sort_order,updated_at DESC,track_id)'],
];
const create = [
  q(tableDDL('tracks', marker)), q(tableDDL('track_stats')),
  q('CREATE TABLE ' + picks + ' (collection_key TEXT NOT NULL, track_id TEXT NOT NULL, curator_uid TEXT NOT NULL, curator_role TEXT NOT NULL, sort_order INTEGER NOT NULL, starts_at INTEGER, ends_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL' + marker + ', PRIMARY KEY(collection_key,track_id), FOREIGN KEY(track_id) REFERENCES ' + tracks + '(id) ON DELETE CASCADE)'),
  ...indexes.map(([name, table, shape], i) => q('CREATE ' + (i === 2 ? 'UNIQUE ' : '') + 'INDEX ' + prefix + name + ' ON ' + table + ' ' + shape
    + (i < 4 ? " WHERE source_type <> 'music_note' OR created_at < 1791309600000" : ''))),
];
const triggerNames = ['pick_insert', 'pick_update', 'pick_delete', 'pick_atomic_delete', 'track_update', 'fixture_failure', 'fixture_ignore'].map(name => prefix + name);
const [pickInsert, pickUpdate, pickDelete, atomicDelete, trackUpdate, failDelete, ignoreDelete] = triggerNames;
const guard = [
  q("CREATE TRIGGER " + pickInsert + " BEFORE INSERT ON " + picks + " WHEN NEW.collection_key='soridraw' AND NEW." + rev + " <> 1 BEGIN SELECT RAISE(ABORT,'QA1521_STALE_PICK_INSERT'); END"),
  q("CREATE TRIGGER " + pickUpdate + " BEFORE UPDATE ON " + picks + " WHEN (OLD.collection_key='soridraw' OR NEW.collection_key='soridraw') AND (NEW.collection_key IS NOT OLD.collection_key OR NEW.track_id IS NOT OLD.track_id OR NEW." + rev + " NOT IN (OLD." + rev + " + 1,-OLD." + rev + " - 1)) BEGIN SELECT RAISE(ABORT,'QA1521_STALE_PICK_UPDATE'); END"),
  q("CREATE TRIGGER " + pickDelete + " BEFORE DELETE ON " + picks + " WHEN OLD.collection_key='soridraw' AND OLD." + rev + " >= 0 BEGIN SELECT RAISE(ABORT,'QA1521_STALE_PICK_DELETE'); END"),
  q("CREATE TRIGGER " + atomicDelete + " AFTER UPDATE OF " + rev + " ON " + picks + " WHEN NEW.collection_key='soridraw' AND NEW." + rev + " < 0 BEGIN DELETE FROM " + picks + " WHERE collection_key=NEW.collection_key AND track_id=NEW.track_id AND " + rev + "=NEW." + rev + "; SELECT CASE WHEN EXISTS (SELECT 1 FROM " + picks + " WHERE collection_key=NEW.collection_key AND track_id=NEW.track_id) THEN RAISE(ABORT,'QA1521_DELETE_DID_NOT_SETTLE') END; END"),
  q('CREATE TRIGGER ' + trackUpdate + ' BEFORE UPDATE OF title,is_public,status ON ' + tracks
    + " WHEN (NEW.title IS NOT OLD.title OR NEW.is_public IS NOT OLD.is_public OR NEW.status IS NOT OLD.status) AND NEW." + rev + " <> OLD." + rev + " + 1 AND EXISTS (SELECT 1 FROM " + picks + " WHERE collection_key='soridraw' AND track_id=OLD.id) BEGIN SELECT RAISE(ABORT,'QA1521_STALE_TRACK_UPDATE'); END"),
  q("CREATE TRIGGER " + failDelete + " BEFORE DELETE ON " + picks + " WHEN OLD.track_id IN ('fail_admin','fail_batch') AND OLD.collection_key='soridraw' AND OLD." + rev + " < 0 BEGIN SELECT RAISE(ABORT,'QA1521_FIXTURE_DELETE_FAILURE'); END"),
  q("CREATE TRIGGER " + ignoreDelete + " BEFORE DELETE ON " + picks + " WHEN OLD.track_id='fail_ignored' AND OLD.collection_key='soridraw' AND OLD." + rev + " < 0 BEGIN SELECT RAISE(IGNORE); END"),
];
const names = [tracks, stats, picks, ...indexes.map(([name]) => prefix + name), ...triggerNames];
const exists = q('SELECT name FROM sqlite_schema WHERE name IN (' + names.map(() => '?').join(',') + ')', ...names);
async function query(statements, label, rejected) {
  const response = await request(queryUrl, statements.length === 1 ? statements[0] : { batch: statements });
  const errors = response.body?.errors ?? [];
  if (rejected) {
    const results = Array.isArray(response.body?.result) ? response.body.result : [];
    const messages = [...errors, ...results].map(value => value.message ?? value.error ?? '').join(' ');
    assert(!response.ok && messages.includes(rejected), 'QA1521_EXPECTED_' + rejected + '_FOR_' + label + '_HTTP_' + response.status);
    return [];
  }
  const detail = errors.map(e => String(e.message ?? '').replaceAll(/\s+/g, ' ').slice(0, 140)).join(' ');
  assert(response.ok, 'QA1521_' + label + '_HTTP_' + response.status + ' ' + detail);
  const batch = response.body.result;
  assert(Array.isArray(batch) && batch.length === statements.length && batch.every(row => row.success === true), 'QA1521_RESULT_' + label);
  return batch;
}
const rejects = (label, reason, ...statements) => query(statements, label, reason);

const bump = (enabled) => enabled ? ', ' + rev + '=' + rev + '+1' : '';
function curate(id, enabled) {
  return q('INSERT INTO ' + picks + '(collection_key,track_id,curator_uid,curator_role,sort_order,starts_at,ends_at,created_at,updated_at'
    + (enabled ? ',' + rev : '') + ") VALUES ('soridraw',?,'qa-owner','master',3,NULL,NULL,?,?" + (enabled ? ',1' : '')
    + ') ON CONFLICT(collection_key,track_id) DO UPDATE SET sort_order=excluded.sort_order,updated_at=excluded.updated_at' + bump(enabled), id, at, at);
}
const deletePick = (id) => q('DELETE FROM ' + picks + " WHERE collection_key='soridraw' AND track_id=?", id);
const removePick = (id) => q('UPDATE ' + picks + ' SET ' + rev + '=-' + rev + "-1 WHERE collection_key='soridraw' AND track_id=? AND " + rev + '>=0', id);
const title = (id, enabled) => q('UPDATE ' + tracks + " SET title=?,updated_at=?" + bump(enabled) + " WHERE id=? AND owner_uid='qa-owner' AND title IS NOT ?", 'new QA title', at + 1, id, 'new QA title');
const visibility = (id, enabled, isPublic, withStatus, batch) => q('UPDATE ' + tracks + ' SET is_public=?,updated_at=?'
  + (withStatus ? ", status='published', published_at=" + (at+1) : '') + bump(enabled)
  + " WHERE id=? AND owner_uid='qa-owner'" + (batch ? " AND source_type='music_note' RETURNING id" : ''), isPublic, at + 1, id);
const hideLibrary = (id, enabled) => [
  visibility(id, enabled, 0, false, false),
  ...(enabled ? [removePick(id), q('DELETE FROM ' + picks + " WHERE track_id=? AND collection_key<>'soridraw'", id)]
    : [q('DELETE FROM ' + picks + ' WHERE track_id=?', id)]),
];
function publish(id, enabled, sourceType) {
  return q('INSERT INTO ' + tracks + "(id,owner_uid,source_type,source_id,title,cover_url,suno_url_primary,suno_url_secondary,duration_seconds,lyrics,style,prompt,is_public,status,published_at,created_at,updated_at"
    + (enabled ? ',' + rev : '') + ") VALUES (?,'qa-owner',?,?,'new QA title','qa-cover','qa-audio','qa-alt',123,'qa-lyrics','qa-style','qa-prompt',1,'published',?,?,?" + (enabled ? ',1' : '')
    + ') ON CONFLICT(id) DO UPDATE SET title=excluded.title,cover_url=excluded.cover_url,suno_url_primary=excluded.suno_url_primary,suno_url_secondary=excluded.suno_url_secondary,duration_seconds=excluded.duration_seconds,lyrics=excluded.lyrics,style=excluded.style,prompt=excluded.prompt,is_public=1,status=excluded.status,updated_at=excluded.updated_at' + bump(enabled), id, sourceType, id, at, at, at + 1);
}
const cases = [
  ['admin_curate_insert', {}, (id, e) => [curate(id, e)], 'QA1521_STALE_PICK_INSERT', 0],
  ['admin_curate_upsert', { picked: true }, (id, e) => [curate(id, e)], 'QA1521_STALE_PICK_INSERT', 0],
  ['admin_remove', { picked: true }, (id, e) => [e ? removePick(id) : deletePick(id)], 'QA1521_STALE_PICK_DELETE', 1],
  ['legacy_alias_remove', { picked: true }, (id, e) => [e ? removePick(id) : deletePick(id)], 'QA1521_STALE_PICK_DELETE', 1],
  ['music_note_private', { picked: true }, (id, e) => [visibility(id, e, 0, false, false)], 'QA1521_STALE_TRACK_UPDATE', 0],
  ['music_note_public', { picked: true, private: true, draft: true }, (id, e) => [visibility(id, e, 1, true, false)], 'QA1521_STALE_TRACK_UPDATE', 0],
  ['library_private_and_remove', { picked: true, library: true, featured: true }, hideLibrary, 'QA1521_STALE_TRACK_UPDATE', 1],
  ['library_public', { picked: true, library: true, private: true }, (id, e) => [visibility(id, e, 1, false, false)], 'QA1521_STALE_TRACK_UPDATE', 0],
  ['music_note_batch_private', { picked: true }, (id, e) => [visibility(id, e, 0, false, true)], 'QA1521_STALE_TRACK_UPDATE', 0],
  ['music_note_batch_public', { picked: true, private: true }, (id, e) => [visibility(id, e, 1, false, true)], 'QA1521_STALE_TRACK_UPDATE', 0],
  ['music_note_title', { picked: true }, (id, e) => [title(id, e)], 'QA1521_STALE_TRACK_UPDATE', 0],
  ['music_note_batch_republish', { picked: true, private: true }, (id, e) => [publish(id, e, 'music_note')], 'QA1521_STALE_TRACK_UPDATE', 0],
  ['library_title_republish', { picked: true, library: true }, (id, e) => [publish(id, e, 'suno_library')], 'QA1521_STALE_TRACK_UPDATE', 0],
];

function seed(id, state) {
  const makePick = (collection, sort) => q('INSERT INTO ' + picks + "(collection_key,track_id,curator_uid,curator_role,sort_order,created_at,updated_at) VALUES (?,?,'qa-owner','master',?,?,?)", collection, id, sort, at, at);
  return [
    q('INSERT INTO ' + tracks + "(id,owner_uid,source_type,source_id,title,cover_url,suno_url_primary,suno_url_secondary,duration_seconds,lyrics,style,prompt,is_public,status,published_at,created_at,updated_at) VALUES (?,'qa-owner',?,?,'old QA title','qa-cover','qa-audio','qa-alt',123,'qa-lyrics','qa-style','qa-prompt',?,?,?,?,?)", id, state.library ? 'suno_library' : 'music_note', id, state.private ? 0 : 1, state.draft ? 'draft' : 'published', at, at, at),
    q('INSERT INTO ' + stats + '(track_id,like_count,comment_count,play_count,updated_at) VALUES (?,7,2,3,?)', id, at),
    ...(state.picked ? [makePick('soridraw',0)] : []),
    ...(state.featured ? [makePick('featured',1)] : []),
  ];
}
function state(id) {
  return [
    q('SELECT title,is_public,status,cover_url,suno_url_primary,suno_url_secondary,duration_seconds,lyrics,style,prompt,' + rev + ' FROM ' + tracks + ' WHERE id=?', id),
    q('SELECT collection_key,sort_order,' + rev + ' FROM ' + picks + ' WHERE track_id=? ORDER BY collection_key', id),
    q('SELECT like_count,comment_count,play_count FROM ' + stats + ' WHERE track_id=?', id),
  ];
}
const withoutVersion = (results) => results.map(result => result.results.map(({ [rev]: _version, ...row }) => row));
const media = ({ cover_url, suno_url_primary, suno_url_secondary, duration_seconds, lyrics, style, prompt }) =>
  [cover_url, suno_url_primary, suno_url_secondary, duration_seconds, lyrics, style, prompt];
function measured(results, label) {
  const perStatement = results.map(result => result.meta?.rows_written);
  assert(perStatement.every(n => Number.isInteger(n) && n >= 0), 'QA1521_ROWS_WRITTEN_' + label);
  return { perStatement, total: perStatement.reduce((a, b) => a + b, 0) };
}

let opened = false;
try {
  assert.deepEqual((await query([exists], 'SCRATCH_NAMES_AVAILABLE'))[0].results, []);
  opened = true;
  await query(create, 'CREATE_SCRATCH');
  const fixtures = cases.flatMap(([label, row]) => [...seed('base_' + label, row), ...seed('new_' + label, row)]);
  for (const id of ['fail_admin', 'fail_batch', 'fail_ignored', 'cascade', 'ordinary']) {
    fixtures.push(...seed(id, { picked: id !== 'ordinary', library: id === 'fail_batch' }));
  }
  for (let start = 0; start < fixtures.length; start += 20) await query(fixtures.slice(start, start + 20), 'SEED');
  const control = new Map();
  for (const [label, , operation] of cases) {
    control.set(label, measured(await query(operation('base_' + label, false), 'CONTROL_' + label), label));
  }
  await query(guard, 'INSTALL_QA_GUARDS');
  for (const [label, , operation, rejected, expectedExtra] of cases) {
    const id = 'new_' + label;
    await rejects(label, rejected, ...operation(id, false));
    const written = measured(await query(operation(id, true), 'COMPATIBLE_' + label), label);
    const states = await query([...state('base_' + label), ...state(id)], 'COMPARE_' + label);
    assert.deepEqual(withoutVersion(states.slice(0, 3)), withoutVersion(states.slice(3)), 'QA1521_STATE_' + label);
    assert.deepEqual(media(states[3].results[0]), ['qa-cover', 'qa-audio', 'qa-alt', 123, 'qa-lyrics', 'qa-style', 'qa-prompt']);
    assert.deepEqual(states[5].results, [{ like_count: 7, comment_count: 2, play_count: 3 }]);
    assert(states[4].results.every(row => row[rev] >= 0), 'QA1521_STRANDED_MARKER_' + label);
    const baseline = control.get(label);
    console.log(JSON.stringify({ path: label, legacyBlocked: true, stateAndMediaAndLikes: 'PASS',
      baseline: baseline.total, fenced: written.total, delta: written.total - baseline.total,
      expectedDelta: expectedExtra, statementRows: written.perStatement }));
  }

  await rejects('old_sort_update', 'QA1521_STALE_PICK_UPDATE',
    q('UPDATE ' + picks + " SET sort_order=42 WHERE collection_key='soridraw' AND track_id='fail_admin'"));
  for (const [id, reason, statements] of [
    ['fail_admin', 'QA1521_FIXTURE_DELETE_FAILURE', [removePick('fail_admin')]],
    ['fail_batch', 'QA1521_FIXTURE_DELETE_FAILURE', hideLibrary('fail_batch', true)],
    ['fail_ignored', 'QA1521_DELETE_DID_NOT_SETTLE', [removePick('fail_ignored')]],
  ]) {
    const before = (await query(state(id), 'ROLLBACK_BEFORE_' + id)).map(result => result.results);
    await rejects(id, reason, ...statements);
    const after = (await query(state(id), 'ROLLBACK_AFTER_' + id)).map(result => result.results);
    assert.deepEqual(after, before, 'QA1521_ATOMIC_ROLLBACK_' + id);
    await rejects(id, 'QA1521_STALE_PICK_DELETE', deletePick(id));
    console.log(JSON.stringify({ atomicDelete: id, rollback: 'PASS', laterLegacyDeleteBlocked: true, billingForRejectedBatch: 'not reported' }));
  }

  const cascadeBefore = (await query(state('cascade'), 'CASCADE_BEFORE')).map(result => result.results);
  await rejects('cascade', 'QA1521_STALE_PICK_DELETE', q('DELETE FROM ' + tracks + " WHERE id='cascade'"));
  const cascadeAfter = (await query(state('cascade'), 'CASCADE_AFTER')).map(result => result.results);
  assert.deepEqual(cascadeAfter, cascadeBefore, 'QA1521_CASCADE_ROLLBACK');
  const unrelated = await query([title('ordinary', false),
    q('UPDATE ' + stats + " SET like_count=8 WHERE track_id='cascade'")], 'UNRELATED_AND_LIKE');
  const extra = await query([...state('ordinary'), ...state('cascade')], 'UNRELATED_STATE');
  assert(extra[0].results[0].title === 'new QA title' && extra[0].results[0][rev] === 0);
  assert(extra[5].results[0].like_count === 8 && extra[3].results[0][rev] === 0);
  console.log(JSON.stringify({ nonCuratedTitleAndLike: 'PASS', protectedTrackCascade: 'PASS', rowsWritten: measured(unrelated, 'UNRELATED').perStatement }));
  console.log('QA1521_D1_COMPATIBILITY_AND_ATOMICITY=PASS');
} finally {
  if (opened) {
    await query([...triggerNames.map(name => q('DROP TRIGGER IF EXISTS ' + name)),
      ...[picks, stats, tracks].map(name => q('DROP TABLE IF EXISTS ' + name))], 'CLEANUP_EXACT_SCRATCH');
    assert.deepEqual((await query([exists], 'EXACT_CLEANUP_VERIFIED'))[0].results, []);
    console.log('QA1521_SCRATCH_CLEANUP=PASS');
  }
}
