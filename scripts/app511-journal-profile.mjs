
import {APP511_431_PLAN_DIGEST} from './app511-release-pin.mjs';

const source = '971b666f078a310b79971da518b18a4fde4d26af';
export const legacyJournal511 = Object.freeze({
  id:'legacy',
  ref:'refs/heads/journal/app511-worker-transition',
  digest:'2b91c7a9a5a00077598461b30c3335befb821ecff326d39d9129af46fd51f813',
  source,
  planPath:'app511-pinned-release-plan.json',
  planBlob:'a13c9ee66154c75f7997958964841d942eb25f8d',
  evidencePath:'scripts/app511-admin-evidence.json',
  workflow:'app511-journal-init.yml',
  rulesetIds:Object.freeze([28754646,28758248]),
});
export const journal431 = Object.freeze({
  id:'431',
  ref:'refs/heads/journal/app511-worker-transition-431-f2b70d82',
  digest:APP511_431_PLAN_DIGEST,
  source,
  planPath:'app511-pinned-release-plan.431-connection-candidate.json',
  planBlob:'b2180817e78a0bd14af387721a0033bf41a4a765',
  evidencePath:'scripts/app511-admin-evidence.431.json',
  workflow:'app511-journal-init-431.yml',
  // Exact-ref rulesets confirmed by GitHub readback for the 431 journal.
  rulesetIds:Object.freeze([29019669,29019655]),
  legacyGenesis:'6d691ba5770688153f9b93e20244be526d7e6af2',
});

export function selectJournal511(id='legacy'){
  if(id===legacyJournal511.id)return legacyJournal511;
  if(id===journal431.id)return journal431;
  throw Error('APP511_JOURNAL_HOLD_PROFILE');
}

export function journalRulesetIds511(profile){
  const ids=profile.rulesetIds;
  if(!Array.isArray(ids)||ids.length!==2||ids.some(id=>!Number.isSafeInteger(id)||id<=0)||ids[0]===ids[1]||
     (profile.id===journal431.id&&ids.some(id=>legacyJournal511.rulesetIds.includes(id)))){
    throw Error('APP511_JOURNAL_HOLD_RULESET_PINS');
  }
  return ids;
}

export function assertJournalBinding511(profile,ref,sourceSha,digest){
  if(ref!==profile.ref||
     (profile.id===journal431.id?(sourceSha!==profile.source||digest!==profile.digest):digest===journal431.digest)){
    throw Error('APP511_JOURNAL_HOLD_REF_PLAN');
  }
}

// The caller supplies an independently verified authority reader. Its data
// must describe the complete writer scope, including the legacy journal.
export function assertExclusiveJournal431(leases,attempt,now=Date.now()){
  const [lease]=Array.isArray(leases)?leases:[];
  if(leases?.length!==1||lease?.verified!==true||lease?.ref!==journal431.ref||
     lease.planDigest!==journal431.digest||lease.attempt!==attempt||!(/^[a-f0-9]{64}$/.test(lease.fenceId??''))||
     !Number.isFinite(now)||!Number.isFinite(lease.expiresAt)||lease.expiresAt<=now){
    throw Error('APP511_JOURNAL_HOLD_EXCLUSIVE_AUTHORITY');
  }
}
