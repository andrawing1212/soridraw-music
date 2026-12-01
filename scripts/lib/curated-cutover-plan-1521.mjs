import assert from 'node:assert/strict';
import { activeWriters1521, preparedModuleHashes1521 } from './curated-active-writers-1521.mjs';
import { activation477, live477 } from '../verify-477-curated-active-writer-gate.mjs';

const marker = 'curated_write_version';
const triggerNames = ['curated1521_pick_insert', 'curated1521_pick_update', 'curated1521_pick_delete', 'curated1521_track_update'];
const addMarker = (table) => 'ALTER TABLE ' + table + ' ADD COLUMN ' + marker + ' INTEGER NOT NULL DEFAULT 0';

// The runner accepting this plan must use a single D1 batch per SQL stage
// and collect the evidence itself from the pinned database and Workers.
export const sqlStages1521 = Object.freeze({
  prepare: Object.freeze([
    addMarker('tracks'),
    addMarker('curated_picks'),
    "CREATE TRIGGER curated1521_atomic_delete AFTER UPDATE OF curated_write_version ON curated_picks WHEN NEW.collection_key='soridraw' AND NEW.curated_write_version < 0 BEGIN DELETE FROM curated_picks WHERE collection_key=NEW.collection_key AND track_id=NEW.track_id AND curated_write_version=NEW.curated_write_version; SELECT CASE WHEN EXISTS (SELECT 1 FROM curated_picks WHERE collection_key=NEW.collection_key AND track_id=NEW.track_id) THEN RAISE(ABORT,'QA1521_DELETE_DID_NOT_SETTLE') END; END",
  ]),
  enforce: Object.freeze([
    "CREATE TRIGGER curated1521_pick_insert BEFORE INSERT ON curated_picks WHEN NEW.collection_key='soridraw' AND NEW.curated_write_version <> 1 BEGIN SELECT RAISE(ABORT,'QA1521_STALE_PICK_INSERT'); END",
    "CREATE TRIGGER curated1521_pick_update BEFORE UPDATE ON curated_picks WHEN (OLD.collection_key='soridraw' OR NEW.collection_key='soridraw') AND (NEW.collection_key IS NOT OLD.collection_key OR NEW.track_id IS NOT OLD.track_id OR NEW.curated_write_version NOT IN (OLD.curated_write_version + 1,-OLD.curated_write_version - 1)) BEGIN SELECT RAISE(ABORT,'QA1521_STALE_PICK_UPDATE'); END",
    "CREATE TRIGGER curated1521_pick_delete BEFORE DELETE ON curated_picks WHEN OLD.collection_key='soridraw' AND OLD.curated_write_version >= 0 BEGIN SELECT RAISE(ABORT,'QA1521_STALE_PICK_DELETE'); END",
    "CREATE TRIGGER curated1521_track_update BEFORE UPDATE OF title,is_public,status ON tracks WHEN (NEW.title IS NOT OLD.title OR NEW.is_public IS NOT OLD.is_public OR NEW.status IS NOT OLD.status) AND NEW.curated_write_version <> OLD.curated_write_version + 1 AND EXISTS (SELECT 1 FROM curated_picks WHERE collection_key='soridraw' AND track_id=OLD.id) BEGIN SELECT RAISE(ABORT,'QA1521_STALE_TRACK_UPDATE'); END",
  ]),
  relax: Object.freeze(triggerNames.map((name) => 'DROP TRIGGER ' + name)),
});

// This checks stage order. It does not authenticate measurements or override APP477.
export function assertCuratedStage1521(stage, observed) {
  assert.equal(observed.databaseId, '217ef5b1-5d80-4f7c-afc7-9e07eb05c06b', 'unexpected canonical database');
  assert.equal(observed.originalSchemaCompatible, true, 'verify existing columns, indexes, foreign keys and triggers');
  const prepared = observed.trackColumnExact === true && observed.pickColumnExact === true
    && observed.atomicDeleteExact === true && observed.negativeMarkerFound === false;
  const all = (predicate) => observed.workers.length === activeWriters1521.length && activeWriters1521.every(({ name }) => {
    const matches = observed.workers.filter((worker) => worker.name === name);
    return matches.length === 1 && predicate(matches[0]);
  });
  const readersOff = all((w) => w.sharedReader === false && w.readyFlag === false);
  const guards = observed.guards;
  const compatible = all((w) => w.activeModuleSha256 === preparedModuleHashes1521[w.name] && w.singleActive === true
    && w.writerShadow === true && w.writerDeliveryVerified === true) && observed.productionCuratedSeedVerified === true;
  switch (stage) {
    case 'prepare':
      assert(readersOff && guards === 'absent' && observed.preparedObjectsAbsent === true && all((w) => w.writerShadow === false
        && w.singleActive === true && activeWriters1521.some((p) => p.name === w.name && p.version === w.version && p.sha256 === w.activeModuleSha256)), 'unexpected prepared or active state');
      break;
    case 'switchWriter':
      assert(prepared && readersOff && guards === 'absent', 'prepare columns and atomic removal before writer traffic');
      assert(observed.productionCuratedSeedVerified === true, 'verify dedicated production projection before shifting writer traffic');
      assert(activeWriters1521.some((pin) => pin.name === observed.staged?.name && pin.version === observed.staged?.rollbackVersion)
        && observed.staged.moduleSha256 === preparedModuleHashes1521[observed.staged.name]
        && observed.staged.trafficPercent === 0 && observed.staged.runtimeAndBindingsExact === true,
      'verify inactive candidate and rollback before writer traffic');
      break;
    case 'enableShadow':
      assert(prepared && readersOff && guards === 'absent' && observed.productionCuratedSeedVerified === true
        && all((w) => w.singleActive === true
        && w.activeModuleSha256 === preparedModuleHashes1521[w.name] && w.shadowBindingsVerified === true),
      'verify all compatible modules and per-origin cache/scheduler routes before shadow');
      break;
    case 'enforce':
      assert(prepared && readersOff && compatible && guards === 'absent', 'all writer paths must be compatible before enforcing');
      break;
    case 'repairProjection':
      assert(prepared && readersOff && compatible && guards === 'exact', 'enforce before bounded canonical repair');
      break;
    case 'activateReader':
      assert(prepared && readersOff && compatible && guards === 'exact' && observed.canonicalParityVerified === true,
        'reader activation requires compatible writers and exact parity');
      activation477(observed.app477Records ?? [], observed.app477Proof);
      assert(observed.app477Records.every(record => observed.workers.some(worker =>
        worker.name === record.worker && worker.version === record.versionId)),
      'Writer changed since the rollout delivery and parity observations');
      break;
    case 'relax':
      assert(prepared && readersOff && guards === 'exact', 'disable and verify all readers before relaxing');
      break;
    case 'rollbackWriter':
      assert(prepared && readersOff && guards === 'absent' && all((w) => w.writerShadow === false),
        'disable shadow after relaxing rejection and before restoring old writer');
      break;
    default:
      throw Error('Unknown curated rollout stage');
  }
}

// Invoke immediately before the first Reader transition. The existing rollout
// observations still cover projection parity and delivery. This verifier
// supplies the live commit-boundary proof without issuing any service writes.
export async function verifyCuratedReaderTransition1521(observed) {
  const { records, proof } = await live477({ shadow: true });
  assertCuratedStage1521('activateReader', { ...observed, app477Records: records, app477Proof: proof });
}
