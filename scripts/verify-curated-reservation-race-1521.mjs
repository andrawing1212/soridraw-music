// Run against the candidate text generated from an exact active module.
// Exercises its real transition SQL and receipt helpers against an isolated DB.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { sqlStages1521 } from './lib/curated-cutover-plan-1521.mjs';

export async function verifyReservationRace1521(source) {
  const fn = (name) => {
    const start = source.indexOf('function ' + name + '(');
    assert(start >= 0 && source.indexOf('function ' + name + '(', start + 1) < 0, name);
    const end = source.indexOf('\n}', start);
    assert(end > start, name);
    return source.slice(start, end + 2);
  };
  const load = new Function('const curatedReservationKey1521 = Symbol();\n' + fn('reservedCuratedEnv1521')
    + '\n' + fn('curatedTrackStep1521') + '\nasync ' + fn('applyPublicationVisibilityTransition021')
    + '\nreturn [reservedCuratedEnv1521,applyPublicationVisibilityTransition021,curatedTrackStep1521]');
  const [scope, transition, step] = load();
  assert.match(source, /env = reservedCuratedEnv1521\(env, payload468.data, affected468\);\s*curatedRepairTicket468 =/);
  const db = new DatabaseSync(':memory:');
  const env = { DB: { prepare: (sql) => ({ bind: (...args) => ({ run: () => db.prepare(sql).run(...args) }) }) } };
  const visibility = (context, id) => transition(context, 'owner', id, false, 0, 1, 'published');
  try {
    db.exec("CREATE TABLE tracks(id TEXT PRIMARY KEY, owner_uid TEXT, title TEXT, is_public INTEGER, status TEXT, updated_at INTEGER, source_type TEXT DEFAULT 'music_note'); CREATE TABLE curated_picks(collection_key TEXT,track_id TEXT,PRIMARY KEY(collection_key,track_id));");
    for (const ddl of [...sqlStages1521.prepare, ...sqlStages1521.enforce]) db.exec(ddl);
    for (const id of ['added', 'reserved', 'ordinary'])
      db.prepare("INSERT INTO tracks(id,owner_uid,title,is_public,status,updated_at) VALUES(?,'owner','title',1,'published',0)").run(id);
    const preflight = env; // No membership, no reservation, still in flight.
    for (const id of ['added', 'reserved'])
      db.prepare("INSERT INTO curated_picks VALUES('soridraw',?,1)").run(id);
    const receipt = { reserved: true, generation: 5, trackIds: ['reserved'] };
    assert.throws(() => scope(env, receipt, ['added']), /RECEIPT_MISMATCH/);
    assert.throws(() => scope(env, { ...receipt, generation: 0 }, ['reserved']), /RECEIPT_MISMATCH/);
    const reserved = scope(env, receipt, ['reserved']);
    await assert.rejects(visibility(preflight, 'added'), /STALE_TRACK_UPDATE/);
    await assert.rejects(visibility(reserved, 'added'), /STALE_TRACK_UPDATE/);
    await visibility(reserved, 'reserved');
    await visibility(preflight, 'ordinary');
    assert.deepEqual(db.prepare('SELECT id,is_public,curated_write_version FROM tracks ORDER BY id')
      .all().map((r) => Object.values(r)), [['added',1,0], ['ordinary',0,0], ['reserved',0,1]]);

    // The two existing batch paths bind different IDs. Exercise their actual
    // templates and the atomic rejection of a mixed ticket in each path.
    const batch = fn('handleMusicNotePublicationBatch048');
    const templates = [...batch.matchAll(/env\.DB\.prepare\((`UPDATE tracks SET curated_write_version=[^`]*`)\)\.bind/g)];
    assert.equal(templates.length, 2);
    for (const [i, [, template]] of templates.entries()) {
      const makeSql = new Function('env', 'mutation', 'item', 'sets', 'guards', 'step',
        'const curatedTrackStep1521 = step; return ' + template);
      const apply = (id) => {
        const sql = makeSql(reserved, i === 0 ? { trackId: id } : undefined,
          i === 1 ? { row: { id } } : undefined, ['title=?'], ['title<>?'], step);
        const args = ['batch title', id, 'owner'];
        if (i === 0) args.push(0, 'batch title');
        db.prepare(sql).run(...args);
      };
      db.exec('BEGIN');
      try {
        apply('reserved');
        assert.throws(() => apply('added'), /STALE_TRACK_UPDATE/);
      } finally { db.exec('ROLLBACK'); }
      assert.equal(db.prepare("SELECT count(*) AS n FROM tracks WHERE title='batch title'").get().n, 0);
      assert.equal(db.prepare("SELECT curated_write_version AS v FROM tracks WHERE id='reserved'").get().v, 1);
    }
  } finally { db.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert(process.argv[2], 'Pass the generated Worker module path');
  await verifyReservationRace1521(readFileSync(process.argv[2], 'utf8'));
  console.log('CURATED_1521_RESERVATION_RACE_AND_BATCH_ROLLBACK=PASS');
}
