import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { activeWriters1521, preparedModuleHashes1521 } from './lib/curated-active-writers-1521.mjs';
import { assertCuratedStage1521 as stage, sqlStages1521 as sql } from './lib/curated-cutover-plan-1521.mjs';

const workers = activeWriters1521.map(({ name }) => ({ name, sharedReader: false, readyFlag: false,
  singleActive: true, activeModuleSha256: preparedModuleHashes1521[name], writerDeliveryVerified: true, writerShadow: true, shadowBindingsVerified: true }));
const [target] = activeWriters1521;
const staged = { name: target.name, rollbackVersion: target.version, moduleSha256: preparedModuleHashes1521[target.name],
  trafficPercent: 0, runtimeAndBindingsExact: true };
const base = { databaseId: '217ef5b1-5d80-4f7c-afc7-9e07eb05c06b', originalSchemaCompatible: true, workers, guards: 'absent', preparedObjectsAbsent: true };
const prepared = { ...base, trackColumnExact: true, pickColumnExact: true, atomicDeleteExact: true, negativeMarkerFound: false };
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
for (const field of ['activeModuleSha256', 'singleActive', 'writerDeliveryVerified', 'writerShadow']) {
  assert.throws(() => stage('enforce', { ...prepared, workers: [workers[0], workers[1], { ...workers[2], [field]: false }] }));
}
assert.throws(() => stage('enforce', { ...prepared, workers: [workers[0], workers[0], workers[2]] }));
stage('enableShadow', prepared);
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
} }), /INDEPENDENT_DRAIN_PROOF_VERIFIER_NOT_IMPLEMENTED/);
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
