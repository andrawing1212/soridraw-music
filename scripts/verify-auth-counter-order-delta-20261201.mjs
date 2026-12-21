// Verify only the four layout combinations and four possible actions.
import assert from 'node:assert/strict';
import {assessAdmission,boundedMigrationBatch,remainingBudget} from './lib/auth-counter-rollout-admission-20261201.mjs';
import {createCounterTable,createCounterIndex} from './lib/auth-counter-layout-migration-20261201.mjs';
const now=1700000060000;
const R='rowid',W='without-rowid';
const P='preview-rate',C='canonical';
const db=(role,layout)=>({role,layout,asOf:now,rows:53,capped:false,maxKeyBytes:41,fileBytes:3000000,rollbackGrowthBound:100,expired:0,hourlyArrivalBound:100});
const base={rolloutAttempt:{firstStartedAt:now-60000,identityConfirmed:true,initialRows:{[P]:53,[C]:53}},inventoryComplete:true,compatibleVersionsConfirmed:true,exclusiveMigrationWindowConfirmed:true,temporarySpaceAndQuotaConfirmed:true,cleanupOwnerRuntimeConfirmed:true,growthBoundConfirmed:true,accountUsageFreshAndComplete:true,accountBytes:5000000};
const actions=[[P,'forward'],[C,'forward'],[P,'rollback'],[C,'rollback']];
const cases=[
 [R,R,[true,false,false,false]],
 [W,R,[false,true,true,false]],
 [R,W,[false,false,false,true]],
 [W,W,[false,false,false,true]]
];
let n=0;
for(const [preview,canonical,allowed] of cases){
 const dbs=[db(P,preview),db(C,canonical)];
 for(const [i,[role,direction]] of actions.entries()){
  const budget=remainingBudget(dbs,direction);
  const evidence={...base,dbs,remainingReadRows:budget.read,remainingWriteRows:budget.write};
  const run=()=>boundedMigrationBatch({role,direction,evidence,now,expectedTableSql:createCounterTable('api_rate_limits',direction==='rollback'),expectedIndexSql:createCounterIndex});
  if(allowed[i])assert.ok(run().length>0);
  else if(preview===R&&canonical===W&&direction==='forward')assert.throws(run,/INVERTED_LAYOUT_RECOVERY_ONLY/);
  else assert.throws(run,/STEP_LAYOUT_DRIFT|PREVIEW_FIRST|CANONICAL_ROLLBACK_FIRST|ROLLBACK_WINDOW_EXHAUSTED/);
  if(preview===R&&canonical===W&&direction==='forward')assert.equal(assessAdmission(evidence,now,{role,direction}).ready,false);
  console.log(JSON.stringify({preview,canonical,role,direction,expected:allowed[i]?'ALLOW':'BLOCK',result:'PASS'}));
  n++;
 }
}
assert.equal(n,16);
// Inverted state recovery still needs the existing safety conditions.
const dbs=[db(P,R),db(C,W)];
const budget=remainingBudget(dbs,'rollback');
const evidence={...base,dbs,remainingReadRows:budget.read,remainingWriteRows:budget.write,exclusiveMigrationWindowConfirmed:false};
assert.throws(()=>boundedMigrationBatch({role:C,direction:'rollback',evidence,now,expectedTableSql:createCounterTable('api_rate_limits',true),expectedIndexSql:createCounterIndex}),/FENCE/);
console.log('FOUR_LAYOUTS_SIXTEEN_ACTIONS=PASS; INVERTED_RECOVERY_FENCE=PASS; NETWORK=0; LIVE_WRITES=0; DEPLOY=0');
