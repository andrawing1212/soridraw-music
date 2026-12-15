// Source-only migration rehearsal. No remote adapter, credentials or deployment entrypoint.
// A future separately approved D1 execution must use one atomic batch per DB,
// after writer/reader inventory, dependency checks, physical QA and capacity approval.
import assert from 'node:assert/strict';

export const RATE_EXPIRY_SQL = 'DELETE FROM api_rate_limits WHERE (scope, subject, action, window_start) IN (SELECT scope, subject, action, window_start FROM api_rate_limits INDEXED BY idx_api_rate_limits_updated_at WHERE updated_at < ? ORDER BY updated_at ASC LIMIT ?)';
const TABLE='api_rate_limits', INDEX='idx_api_rate_limits_updated_at';
const STAGE='api_rate_limits_w2_stage_20261201', GUARD='api_rate_limits_w2_guard_20261201';
const COLS='scope, subject, action, window_start, count, updated_at';
const fields='scope TEXT NOT NULL, subject TEXT NOT NULL, action TEXT NOT NULL, window_start INTEGER NOT NULL, count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0), updated_at INTEGER NOT NULL, PRIMARY KEY (scope, subject, action, window_start)';
const normalize=s=>s.toLowerCase().replace(/[\s"`\[\]]/g,'').replace(/;$/,'');
export const createCounterTable=(name,withoutRowid)=>`CREATE TABLE ${name} (${fields})${withoutRowid?' WITHOUT ROWID':''}`;
export const createCounterIndex=`CREATE INDEX ${INDEX} ON ${TABLE} (updated_at)`;

// SQL descriptors only. No code here executes against D1. Bound metadata must be
// the exact approved source schema, not a fresh unreviewed snapshot at execution.
export function migrationBatch({from, expectedTableSql, expectedIndexSql, maxRows}) {
  assert.ok(from==='rowid'||from==='without-rowid','SOURCE_LAYOUT_REQUIRED');
  assert.equal(normalize(expectedTableSql),normalize(createCounterTable(TABLE,from==='without-rowid')),'SOURCE_TABLE_CONTRACT');
  assert.equal(normalize(expectedIndexSql),normalize(createCounterIndex),'SOURCE_INDEX_CONTRACT');
  assert.ok(Number.isSafeInteger(maxRows)&&maxRows>0&&maxRows<Number.MAX_SAFE_INTEGER,'APPROVED_ROW_CAP_REQUIRED');
  const stmt=(sql,...params)=>({sql,params});
  const check=predicate=>stmt(`INSERT INTO ${GUARD}(ok) SELECT CASE WHEN (${predicate}) THEN 1 ELSE 0 END`);
  return [
    stmt(`CREATE TABLE ${GUARD} (ok INTEGER NOT NULL CHECK(ok=1))`),
    // Reject unknown indexes/triggers/views/FK references and stale schema pins.
    stmt(`INSERT INTO ${GUARD}(ok) SELECT CASE WHEN (SELECT sql FROM sqlite_schema WHERE type='table' AND name=?)=? AND (SELECT sql FROM sqlite_schema WHERE type='index' AND name=? AND tbl_name=?)=? AND NOT EXISTS (SELECT 1 FROM sqlite_schema WHERE name NOT IN (?, ?, ?) AND (tbl_name=? OR instr(lower(coalesce(sql,'')),?)>0) AND NOT (type='index' AND sql IS NULL AND tbl_name=?)) THEN 1 ELSE 0 END`,TABLE,expectedTableSql,INDEX,TABLE,expectedIndexSql,TABLE,INDEX,GUARD,TABLE,TABLE,TABLE),
    stmt(`INSERT INTO ${GUARD}(ok) SELECT CASE WHEN (SELECT count(*) FROM (SELECT 1 FROM ${TABLE} LIMIT ?))<=? THEN 1 ELSE 0 END`,maxRows+1,maxRows),
    stmt(createCounterTable(STAGE,from==='rowid')),
    stmt(`INSERT INTO ${STAGE} (${COLS}) SELECT ${COLS} FROM ${TABLE}`),
    check(`NOT EXISTS (SELECT ${COLS} FROM ${TABLE} EXCEPT SELECT ${COLS} FROM ${STAGE}) AND NOT EXISTS (SELECT ${COLS} FROM ${STAGE} EXCEPT SELECT ${COLS} FROM ${TABLE})`),
    stmt(`DROP TABLE ${TABLE}`),
    stmt(`ALTER TABLE ${STAGE} RENAME TO ${TABLE}`),
    stmt(createCounterIndex),
    stmt(`DROP TABLE ${GUARD}`),
  ];
}
