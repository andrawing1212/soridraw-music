import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { verifyCommitFenceCatalog477 } from './verify-477-curated-active-writer-gate.mjs';
import { activeWriters1521, preparedModuleHashes1521, patchCuratedCrossCacheAck1521 } from './lib/curated-active-writers-1521.mjs';
import { assertCuratedStage1521 as stage, sqlStages1521 as sql } from './lib/curated-cutover-plan-1521.mjs';

// Reproduce the APP477 commit-boundary argument against the observed catalog.
// Auxiliary tables come from the existing migration; no real rows are used.
function verifyProductionCatalog(path) {
  const catalog = readFileSync(path);
  assert.equal(createHash('sha256').update(catalog).digest('hex'),
    '7b3f779af0fe97dc96e1ae09bb775832dbcd97c3e74d38bf405d748277b9881d',
    'Catalog differs from the read-only production observation in run 46720514332');
  const rows = JSON.parse(catalog);
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('PRAGMA foreign_keys=ON; PRAGMA recursive_triggers=OFF;');
    const migration = readFileSync(new URL(
      '../cloudflare/explore-worker/migrations/20260910_01_explore_derived_state.sql', import.meta.url), 'utf8');
    db.exec(migration.slice(0, migration.indexOf('CREATE TRIGGER')));
    db.exec("CREATE TABLE explore_shared_revision(scope TEXT PRIMARY KEY,revision INTEGER,updated_at INTEGER); INSERT INTO explore_shared_revision VALUES('global', 0, 0);");
    for (const name of ['tracks', 'track_stats', 'curated_picks'])
      db.exec(rows.find((row) => row.type === 'table' && row.name === name).sql);
    for (const row of rows.filter((row) => (row.type === 'index' || row.type === 'trigger') && row.sql
        && !['likes', 'public_folder_tracks'].includes(row.tbl_name))) db.exec(row.sql);

    assert.deepEqual(db.prepare("PRAGMA foreign_key_list('curated_picks')").all()
      .map((r) => [r.table, r.from, r.to, r.on_delete]), [['tracks', 'track_id', 'id', 'CASCADE']]);
    const at = 1800000000000;
    const insertTrack = db.prepare("INSERT INTO tracks(id,owner_uid,source_type,source_id,title,suno_url_primary,published_at,created_at,updated_at) VALUES(?,'owner','music_note',?,'title','fixture',?,?,?)");
    for (const id of ['old', 'new', 'ordinary']) insertTrack.run(id, id, at, at, at);
    db.exec("INSERT INTO track_stats(track_id,like_count,updated_at) VALUES('new',7,0);");
    const add = db.prepare("INSERT INTO curated_picks(collection_key,track_id,curator_uid,curator_role,created_at,updated_at) VALUES('soridraw',?,'owner','admin',1,1)");
    add.run('old');
    add.run('new');
    const totalChanges = () => db.prepare('SELECT total_changes() AS n').get().n;
    const revision = () => db.prepare("SELECT revision AS n FROM explore_shared_revision WHERE scope='global'").get().n;
    const legacyDelete = db.prepare("DELETE FROM curated_picks WHERE collection_key='soridraw' AND track_id=?");
    const before = [totalChanges(), revision()];
    legacyDelete.run('old');
    assert.deepEqual([totalChanges() - before[0], revision() - before[1]], [2, 1]);
    add.run('old');

    // A legacy request can construct its statement before the guards are
    // installed. Executing it afterwards must use the live SQLite schema.
    const stale = [
      [add, 'ordinary', /STALE_PICK_INSERT/],
      [db.prepare("UPDATE curated_picks SET sort_order=5 WHERE track_id='new'"), null, /STALE_PICK_UPDATE/],
      [legacyDelete, 'new', /STALE_PICK_DELETE/],
      [db.prepare("UPDATE tracks SET title='stale',is_public=0 WHERE id='new'"), null, /STALE_TRACK_UPDATE/],
      [db.prepare("DELETE FROM tracks WHERE id='new'"), null, /STALE_PICK_DELETE/],
      [db.prepare("INSERT OR REPLACE INTO tracks(id,owner_uid,source_type,source_id,suno_url_primary,published_at,created_at,updated_at) VALUES('new','owner','music_note','new','fixture',0,0,0)"), null, /STALE_PICK_DELETE/],
    ];
    const install = (statements) => db.exec('BEGIN;\n' + statements.join(';\n') + ';\nCOMMIT;');
    install(sql.prepare);
    install(sql.enforce);
    // The exact SQLite-generated ALTER/trigger definitions are the same
    // catalog format returned by the fixed D1 metadata SELECT.
    const installed = db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name LIKE 'curated1521_%'").all();
    const observed = rows.map(row => {
      if (row.type !== 'table' || !['tracks', 'curated_picks'].includes(row.name)) return row;
      return { ...row, sql: db.prepare('SELECT sql FROM sqlite_schema WHERE name=?').get(row.name).sql };
    }).concat(installed);
    // SQLite's ORDER BY uses binary order for these schema names.
    observed.sort((a,b) => {
      const left = a.type + ':' + a.name, right = b.type + ':' + b.name;
      return left < right ? -1 : Number(left > right);
    });
    verifyCommitFenceCatalog477(observed, sql);
    assert.throws(() => verifyCommitFenceCatalog477(observed.filter(r => r.name !== 'curated1521_pick_delete'), sql),
      /LIVE_COMMIT_FENCE_INCOMPLETE/);
    assert.throws(() => verifyCommitFenceCatalog477(observed.map(r => r.name === 'curated1521_pick_delete'
      ? { ...r, sql: r.sql.replace('>= 0', '> 0') } : r), sql), /LIVE_COMMIT_TRIGGER_DRIFT/);
    assert.throws(() => verifyCommitFenceCatalog477(observed.filter(r => r.name !== 'idx_tracks_owner_source'), sql),
      /LIVE_ORIGINAL_CATALOG_DRIFT/);
    const beforeStale = revision();
    for (const [statement, param, error] of stale)
      assert.throws(() => param === null ? statement.run() : statement.run(param), error);
    assert.equal(revision(), beforeStale);
    db.exec("UPDATE tracks SET title='ordinary saved' WHERE id='ordinary';");
    db.exec("UPDATE tracks SET title='reserved saved',curated_write_version=curated_write_version+1 WHERE id='new';");
    const beforeNew = [totalChanges(), revision()];
    db.exec("UPDATE curated_picks SET curated_write_version=-curated_write_version-1 WHERE track_id='new' AND collection_key='soridraw';");
    const cost = [totalChanges() - beforeNew[0], revision() - beforeNew[1]];
    assert.deepEqual(cost, [4, 2]);
    assert.equal(db.prepare("SELECT count(*) AS n FROM curated_picks WHERE track_id='new'").get().n, 0);
    assert.deepEqual(Object.values(db.prepare("SELECT title,suno_url_primary FROM tracks WHERE id='new'").get()), ['reserved saved','fixture']);
    assert.equal(db.prepare("SELECT like_count AS n FROM track_stats WHERE track_id='new'").get().n, 7);
    console.log('APP477_COMMIT_FENCE_CATALOG_REPLAY=PASS legacy_remove_changes=2 legacy_revision_steps=1 compatible_remove_changes=4 compatible_revision_steps=2');
  } finally {
    db.close();
  }
}

if (process.argv[2] === '--production-catalog') {
  assert(process.argv[3], 'Pass the catalog JSON from the approved metadata observation');
  verifyProductionCatalog(process.argv[3]);
  process.exit(0);
}

// Run the exact two-anchor ACK edit on a synthetic request path, without D1/R2.
const ackFixture = "async function check(env, shadow, directCuratedTicket469, curatedRepairTicket468) {\n  let direct=0, publication=0;\n  const curatedWriterShadowEnabled471=()=>shadow;\n  const finalizeDirectCuratedRepair469=async()=>{direct++};\n  if (curatedWriterShadowEnabled471(env) && directCuratedTicket469) {\n    await finalizeDirectCuratedRepair469(directCuratedTicket469, 'ack');\n  }\n  if (curatedRepairTicket468) {\n    const ack468 = ++publication;\n  }\n  return [direct,publication];\n}";
const ackPatched = patchCuratedCrossCacheAck1521(ackFixture);
assert.throws(() => patchCuratedCrossCacheAck1521(ackPatched), /exact ACK anchor/);
const checkAck = new Function(ackPatched + '\nreturn check;')();
for (const environment of ['preview','production','test']) {
  for (const shadow of [true,false]) for (const direct of [true,false]) for (const publication of [true,false]) {
    assert.deepEqual(await checkAck({SORIDRAW_ENVIRONMENT:environment}, shadow, direct, publication), [
      Number(shadow && direct && environment === 'test'),
      Number(publication && (!shadow || environment === 'test')),
    ]);
  }
}
console.log('APP1521_CROSS_CACHE_ACK_DELTA_FIXTURE=PASS');

const workers = activeWriters1521.map(({ name }) => ({ name, sharedReader: false, readyFlag: false,
  singleActive: true, activeModuleSha256: preparedModuleHashes1521[name], writerDeliveryVerified: true, writerShadow: true, shadowBindingsVerified: true }));
const [target] = activeWriters1521;
const staged = { name: target.name, rollbackVersion: target.version, moduleSha256: preparedModuleHashes1521[target.name],
  trafficPercent: 0, runtimeAndBindingsExact: true };
const base = { databaseId: '217ef5b1-5d80-4f7c-afc7-9e07eb05c06b', originalSchemaCompatible: true, workers, guards: 'absent', preparedObjectsAbsent: true };
const prepared = { ...base, trackColumnExact: true, pickColumnExact: true, atomicDeleteExact: true, negativeMarkerFound: false, productionCuratedSeedVerified: true };
const enforced = { ...prepared, guards: 'exact', canonicalParityVerified: true };
const initial = { ...base, workers: workers.map((w, i) => ({ ...w, writerShadow: false, version: activeWriters1521[i].version, activeModuleSha256: activeWriters1521[i].sha256 })) };
stage('prepare', initial);
assert.throws(() => stage('prepare', base));
assert.throws(() => stage('prepare', { ...initial, databaseId: 'other' }));
assert.throws(() => stage('prepare', { ...initial, originalSchemaCompatible: false }));
assert.throws(() => stage('switchWriter', base));
assert.throws(() => stage('switchWriter', { ...prepared, atomicDeleteExact: false }));
assert.throws(() => stage('switchWriter', { ...prepared, negativeMarkerFound: true }));
assert.throws(() => stage('switchWriter', { ...prepared, staged: { ...staged, trafficPercent: 10 } }));
stage('switchWriter', { ...prepared, staged });
assert.throws(() => stage('switchWriter', { ...prepared, staged, productionCuratedSeedVerified: false }), /dedicated production projection/);
for (const field of ['activeModuleSha256', 'singleActive', 'writerDeliveryVerified', 'writerShadow']) {
  assert.throws(() => stage('enforce', { ...prepared, workers: [workers[0], workers[1], { ...workers[2], [field]: false }] }));
}
assert.throws(() => stage('enforce', { ...prepared, workers: [workers[0], workers[0], workers[2]] }));
stage('enableShadow', prepared);
assert.throws(() => stage('enableShadow', { ...prepared, productionCuratedSeedVerified: false }));
assert.throws(() => stage('enableShadow', { ...prepared, workers: workers.map((w) => ({ ...w, shadowBindingsVerified: false })) }));
stage('enforce', prepared);
assert.throws(() => stage('repairProjection', prepared));
stage('repairProjection', enforced);
assert.throws(() => stage('activateReader', enforced));
assert.throws(() => stage('activateReader', { ...enforced, canonicalParityVerified: false }));
const records = ['PREVIEW', 'TEST', 'PRODUCTION'].map((name) => ({ name, compatible: true, rateId: name,
  versionId: name, cacheName: 'soridraw-profile-media-' + name.toLowerCase() }));
assert.throws(() => stage('activateReader', { ...enforced, app477Records: records, app477Proof: {
  verifiedByIndependentLiveDrain: true, evidenceId: 'unverified-operator-claim',
  activeVersionIds: Object.fromEntries(records.map(({ name, versionId }) => [name, versionId])),
} }), /LIVE_COMMIT_FENCE_EVIDENCE_UNTRUSTED/);
assert.throws(() => stage('relax', { ...enforced, workers: [{ ...workers[0], sharedReader: true }, ...workers.slice(1)] }));
assert.throws(() => stage('rollbackWriter', enforced));
stage('relax', enforced);
assert.throws(() => stage('rollbackWriter', prepared));
stage('rollbackWriter', { ...prepared, workers: workers.map((w) => ({ ...w, writerShadow: false })) });
assert(!sql.relax.some((statement) => /atomic_delete|ALTER TABLE/.test(statement)));
assert.equal(sql.prepare.length, 3);
assert.equal(sql.enforce.length, 4);

// Exercise the newly introduced expand/enforce/relax ordering. The full route
// and cost matrix is covered by QA D1 run 46706223156.
const db = new DatabaseSync(':memory:');
const batch = (statements) => {
  db.exec('BEGIN');
  try {
    for (const statement of statements) db.exec(statement);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
};
try {
  db.exec("CREATE TABLE tracks(id TEXT PRIMARY KEY,title TEXT,is_public INTEGER,status TEXT); CREATE TABLE curated_picks(collection_key TEXT,track_id TEXT,PRIMARY KEY(collection_key,track_id)); INSERT INTO tracks VALUES('a','first',1,'published'); INSERT INTO curated_picks VALUES('soridraw','a');");
  batch(sql.prepare);
  db.exec("UPDATE tracks SET title='legacy during transition' WHERE id='a'");
  batch(sql.enforce);
  assert.throws(() => db.exec("UPDATE tracks SET title='stale' WHERE id='a'"), /QA1521_STALE_TRACK_UPDATE/);
  db.exec("UPDATE tracks SET title='current',curated_write_version=curated_write_version+1 WHERE id='a'");
  batch(sql.relax);
  db.exec("UPDATE tracks SET title='legacy after relax' WHERE id='a'");
  db.exec("UPDATE curated_picks SET curated_write_version=-curated_write_version-1 WHERE track_id='a'");
  assert.equal(db.prepare('SELECT count(*) AS size FROM curated_picks').get().size, 0);
  assert.equal(db.prepare("SELECT curated_write_version AS version FROM tracks WHERE id='a'").get().version, 1);
} finally {
  db.close();
}
console.log('CURATED_1521_STAGE_ORDER_AND_ROLLBACK=PASS');
