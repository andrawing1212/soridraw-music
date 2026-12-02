import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { buildStage416ServerRulesCandidate } from './build-416-private-server-rules.mjs';
import {PUBLIC_FOLLOW_PROFILE_RULE_667} from './lib/public-follow-rules-667.mjs';

// PREVIEW app434: ONLY the exact two public publication signal roots may
// be added. The currently live shared RTDB may have BOTH Stage416
// server-only roots or NEITHER. Never add/delete/alter those roots here.
// app435 separately permits ONLY the two typed private Explore like result
// metadata fields when both are absent on the live shared Rules. Never
// combine an app434 public-root change with the app435 private field change.
// The separately approved public follower signal 667 is accepted only when
// its exact deployed read-only subtree matches; this job never installs it.
const stable = (value) => {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.keys(value).sort().map(
      key => [key, stable(value[key])]));
  return value;
};
const same = (left, right) => JSON.stringify(stable(left)) === JSON.stringify(stable(right));
const source = JSON.parse(readFileSync('database.rules.json', 'utf8'));
const sourceWithStage416 = buildStage416ServerRulesCandidate(source);
// Shared APP588 owner-private Auth-epoch signal is a separately approved
// additive root. Historical app434 never creates or mutates this subtree.
const ownerRule532=JSON.parse(
  readFileSync('scripts/emulator/app550.additive.database.rules.json','utf8')
).rules.ownerFollowerSync532;
assert.equal(Object.hasOwn(source.rules,'ownerFollowerSync532'),false);
assert.deepEqual(ownerRule532,{
  '$uid':{
    '.read': 'auth != null && auth.uid === $uid && auth.token.soridrawFollowEpoch532 != null && (!data.exists() || auth.token.soridrawFollowEpoch532 === data.child(\'authEpoch\').val())',
    '.write': false,
  }
},'APP588_OWNER_RULE_EXACT_SOURCE');
const withApprovedOwner532=rules=>{
  const next=structuredClone(rules);
  assert.equal(Object.hasOwn(next.rules,'ownerFollowerSync532'),false);
  next.rules.ownerFollowerSync532=structuredClone(ownerRule532);
  return next;
};
const publicRules = source?.rules?.publicSync;
assert.equal(publicRules?.explorePublication?.['.write'], false);
assert.equal(publicRules?.explorePublication?.['.read'], 'auth != null');
assert.equal(publicRules?.explorePublicationProfiles?.$ownerKey?.['.write'], false);
assert.equal(publicRules?.explorePublicationProfiles?.$ownerKey?.['.read'], 'auth != null');
assert.equal(Object.hasOwn(source.rules, 'privateLikeBatch416'), false);
assert.equal(Object.hasOwn(source.rules, 'privateLikeFinal416'), false);
assert.ok(sourceWithStage416.rules.privateLikeBatch416);
assert.ok(sourceWithStage416.rules.privateLikeFinal416);
const withoutPrivateLikeMetadata435 = (rules) => {
  const x = structuredClone(rules);
  const row = x.rules.userSync.$uid.exploreLike.results.$index;
  delete row.acceptedAtPublicClock420;
  delete row.basePublicLikeCount420;
  return x;
};
const approvedPrivate435 = source.rules.userSync.$uid.exploreLike.results.$index;
const hasPrivate435 = Object.hasOwn(approvedPrivate435, 'acceptedAtPublicClock420')
  && Object.hasOwn(approvedPrivate435, 'basePublicLikeCount420');
if (hasPrivate435) {
  assert.equal(approvedPrivate435.acceptedAtPublicClock420['.validate'],
    'newData.isNumber() && newData.val() > 0 && newData.val() <= 9007199254740991');
  assert.equal(approvedPrivate435.basePublicLikeCount420['.validate'],
    approvedPrivate435.likeCount['.validate']);
  assert.equal(approvedPrivate435.$other['.validate'], false);
}
const withoutPublic = (rules) => {
  const x = structuredClone(rules);
  delete x.rules.publicSync.explorePublication;
  delete x.rules.publicSync.explorePublicationProfiles;
  return x;
};
// app450: the new Master-control sibling has its OWN audited rollout.
// Existing app434 publication releases must remain fully functional while
// app450 is in source but not yet installed in shared RTDB. Never introduce
// splitFrameModes as a side effect of an unrelated 434 or 435 release.
const split450 = source.rules.publicSync.splitFrameModes;
const split450Validation = "newData.isString() && (newData.val() === 'pure-pane' || newData.val() === 'local-responsive' || newData.val() === 'pure-pane-hybrid')";
const approved450 = {
  '.read': 'auth != null', '.write': false,
  preview: { '.validate': split450Validation },
  test: { '.validate': split450Validation },
  production: { '.validate': split450Validation },
  '$other': { '.validate': false },
};
if (split450) assert.ok(same(split450, approved450),
  'app450 RTDB ACL must match only exact approved authenticated read-only node');
const withoutSplit450 = (rules) => {
  const x = structuredClone(rules);
  delete x.rules.publicSync.splitFrameModes;
  return x;
};
const beforeStudioHeartHandoff = rules => {
  const next = structuredClone(rules);
  delete next.rules.userSync.$uid.studioHeartHandoffs;
  return next;
};
const withExistingStudioHandoff = [
  ['STAGE416_DORMANT', source],
  ['STAGE416_ALREADY_LIVE', sourceWithStage416],
  ...(split450 ? [
    ['STAGE416_DORMANT_BEFORE_450', withoutSplit450(source)],
    ['STAGE416_ALREADY_LIVE_BEFORE_450', withoutSplit450(sourceWithStage416)],
  ] : []),
];
// Historical publication release cannot install the new Studio handoff node.
const studioVariants = source.rules.userSync.$uid.studioHeartHandoffs
  ? withExistingStudioHandoff.flatMap(([stage, approved]) => [
      [stage, approved],
      [stage + '_BEFORE_STUDIO_HEART_HANDOFF', beforeStudioHeartHandoff(approved)],
    ]) : withExistingStudioHandoff;
const ownerVariants=studioVariants.flatMap(([stage,approved])=>[
  [stage,approved],
  [stage+'_WITH_OWNER_PRIVATE_532',withApprovedOwner532(approved)],
]);
// An existing, separately released public-counter child is read-only
// compatibility here, never a mutation by the legacy publication workflow.
const withExactPublicFollow667=rules=>{
  const next=structuredClone(rules);
  assert.equal(Object.hasOwn(next.rules.publicSync,'exploreFollowProfiles667'),false);
  next.rules.publicSync.exploreFollowProfiles667=
    structuredClone(PUBLIC_FOLLOW_PROFILE_RULE_667);
  return next;
};
const followVariants=ownerVariants.flatMap(([stage,approved])=>[
 [stage,approved],
 [stage+'_WITH_EXACT_PUBLIC_FOLLOW_667',withExactPublicFollow667(approved)],
]);
// An unrelated publication/like release must never install the new curated
// node. Accept exactly its absent or approved present state, preserving live.
const curated1526=source.rules.publicSync.soridrawCuratedRevision;
if(curated1526)assert.ok(same(curated1526,{'.read':'auth != null','.write':false}),
 'APP1526_EXACT_CURATED_RULE');
const beforeCurated1526=rules=>{
 const copy=structuredClone(rules);
 delete copy.rules.publicSync.soridrawCuratedRevision;
 return copy;
};
const variants=curated1526?followVariants.flatMap(([stage,approved])=>[
 [stage,approved],
 [stage+'_BEFORE_CURATED_1526',beforeCurated1526(approved)],
]):followVariants;

function classify(live) {
  for (const [stage, approved] of variants) {
    if (same(live, approved))
      return { mode: 'ALREADY_EXACT', candidate: structuredClone(live), stage };
    if (hasPrivate435 && same(live, withoutPrivateLikeMetadata435(approved))) {
      const candidate = structuredClone(live);
      const row = candidate.rules.userSync.$uid.exploreLike.results.$index;
      row.acceptedAtPublicClock420 = structuredClone(approvedPrivate435.acceptedAtPublicClock420);
      row.basePublicLikeCount420 = structuredClone(approvedPrivate435.basePublicLikeCount420);
      assert.ok(same(candidate, approved), '435_ONLY_TWO_PRIVATE_FIELDS_ADDITIVE');
      return { mode: 'ADD_ONLY_TWO_PRIVATE_LIKE_FIELDS_435', candidate, stage };
    }
    if (same(live, withoutPublic(approved))) {
      const candidate = structuredClone(live);
      candidate.rules.publicSync.explorePublication = structuredClone(publicRules.explorePublication);
      candidate.rules.publicSync.explorePublicationProfiles = structuredClone(publicRules.explorePublicationProfiles);
      assert.ok(same(candidate, approved), '434_ONLY_TWO_PUBLICATION_ADDITIONS_ALLOWED');
      return { mode: 'ADD_ONLY_TWO_PUBLICATION_NODES', candidate, stage };
    }
  }
  throw new Error('434_SHARED_RTDB_UNEXPECTED_DRIFT_STOP_NO_PUT');
}

if (process.argv.includes('--self-test')) {
  if(curated1526){
    const prior=beforeCurated1526(source);
    const result=classify(prior);
    assert.equal(result.mode,'ALREADY_EXACT');
    assert.ok(same(result.candidate,prior),'APP1526_UNRELATED_RELEASE_MUST_NOT_INSTALL');
    for(const patch of [{'.read':true},{'.write':'auth != null'},{extra:{'.validate':true}}]){
      const changed=structuredClone(source);
      Object.assign(changed.rules.publicSync.soridrawCuratedRevision,patch);
      assert.throws(()=>classify(changed),/UNEXPECTED_DRIFT/);
    }
    console.log('APP1526_CURATED_SIBLING_NOT_INSTALLED_BY_434=PASS');
  }
  const exactPublic=withExactPublicFollow667(source);
  assert.equal(classify(exactPublic).mode,'ALREADY_EXACT');
  for(const field of ['.read','.write']){
    const bad=structuredClone(exactPublic);
    bad.rules.publicSync.exploreFollowProfiles667['$uid'][field]=field==='.read'?'auth != null':true;
    assert.throws(()=>classify(bad),/UNEXPECTED_DRIFT/);
  }
  for (const [stage, approved] of variants) {
    if (stage.endsWith('_WITH_OWNER_PRIVATE_532')) {
      const publicRead=structuredClone(approved);
      publicRead.rules.ownerFollowerSync532.$uid['.read']='auth != null';
      assert.throws(()=>classify(publicRead),/UNEXPECTED_DRIFT/,
        'APP588_WEAK_OWNER_READ_MUST_FAIL');
      const clientWrite=structuredClone(approved);
      clientWrite.rules.ownerFollowerSync532.$uid['.write']=true;
      assert.throws(()=>classify(clientWrite),/UNEXPECTED_DRIFT/,
        'APP588_CLIENT_WRITABLE_OWNER_NODE_MUST_FAIL');
      const extraOwnerChild=structuredClone(approved);
      extraOwnerChild.rules.ownerFollowerSync532.$other={'.read':true};
      assert.throws(()=>classify(extraOwnerChild),/UNEXPECTED_DRIFT/,
        'APP588_OWNER_EXTRA_CHILD_MUST_FAIL');
    }
    const exact = classify(approved);
    assert.equal(exact.mode, 'ALREADY_EXACT');
    assert.equal(exact.stage, stage);
    assert.ok(same(exact.candidate, approved));
    const live = withoutPublic(approved);
    const additive = classify(live);
    assert.equal(additive.mode, 'ADD_ONLY_TWO_PUBLICATION_NODES');
    assert.equal(additive.stage, stage);
    assert.ok(same(additive.candidate, approved));
    if (hasPrivate435) {
      const old435 = withoutPrivateLikeMetadata435(approved);
      const fixed435 = classify(old435);
      assert.equal(fixed435.mode, 'ADD_ONLY_TWO_PRIVATE_LIKE_FIELDS_435');
      assert.ok(same(fixed435.candidate, approved));
      const partial435 = structuredClone(approved);
      delete partial435.rules.userSync.$uid.exploreLike.results.$index.basePublicLikeCount420;
      assert.throws(() => classify(partial435), /UNEXPECTED_DRIFT/);
      const weakened435 = structuredClone(old435);
      weakened435.rules.userSync.$uid['.write'] = 'auth != null';
      assert.throws(() => classify(weakened435), /UNEXPECTED_DRIFT/);
      const simultaneous434435 = withoutPublic(old435);
      assert.throws(() => classify(simultaneous434435), /UNEXPECTED_DRIFT/);
      const unbounded435 = structuredClone(approved);
      unbounded435.rules.userSync.$uid.exploreLike.results.$index.basePublicLikeCount420['.validate'] =
        'newData.isNumber()';
      assert.throws(() => classify(unbounded435), /UNEXPECTED_DRIFT/);
    }
    const widened = structuredClone(live);
    widened.rules.userSync.$uid['.read'] = 'auth != null';
    assert.throws(() => classify(widened), /UNEXPECTED_DRIFT/);
    const partialPublic = structuredClone(live);
    partialPublic.rules.publicSync.explorePublication = publicRules.explorePublication;
    assert.throws(() => classify(partialPublic), /UNEXPECTED_DRIFT/);
  }
  if (split450) {
    const before450 = withoutSplit450(source);
    const mode = classify(before450);
    assert.equal(mode.mode, 'ALREADY_EXACT');
    assert.equal(mode.stage, 'STAGE416_DORMANT_BEFORE_450');
    assert.ok(same(mode.candidate, before450),
      'an unrelated 434 release must NOT add the app450 Master setting node');
    const badRead = structuredClone(before450);
    badRead.rules.publicSync.splitFrameModes = { ...approved450, '.read': true };
    assert.throws(() => classify(badRead), /UNEXPECTED_DRIFT/);
    const badWrite = structuredClone(before450);
    badWrite.rules.publicSync.splitFrameModes = { ...approved450, '.write': 'auth != null' };
    assert.throws(() => classify(badWrite), /UNEXPECTED_DRIFT/);
    const badExtra = structuredClone(before450);
    badExtra.rules.publicSync.splitFrameModes = { ...approved450, unknown: { '.validate': true } };
    assert.throws(() => classify(badExtra), /UNEXPECTED_DRIFT/);
    console.log('450_LEGACY_434_SHARED_RULES_BEFORE_AFTER_EXACT_COMPAT=PASS');
  }
  const halfStage416 = structuredClone(withoutPublic(sourceWithStage416));
  delete halfStage416.rules.privateLikeFinal416;
  assert.throws(() => classify(halfStage416), /UNEXPECTED_DRIFT/);
  const unexpected = structuredClone(withoutPublic(source));
  unexpected.rules.publicSync.$other['.write'] = true;
  assert.throws(() => classify(unexpected), /UNEXPECTED_DRIFT/);
  console.log('APP588_EXACT_OWNER_PRIVATE_ROOT_434_COMPAT_SELF_TEST=PASS');
  if (hasPrivate435) console.log('435_SHARED_RTDB_ONLY_TWO_TYPED_PRIVATE_LIKE_FIELDS_SELF_TEST=PASS');
  console.log('434_SHARED_RTDB_EXACT_TWO_ADDITIVE_NODES_SELF_TEST=PASS');
  console.log('434_STAGE416_DORMANT_OR_LIVE_PRESERVATION_SELF_TEST=PASS');
} else {
  const [beforePath, candidatePath, modePath] = process.argv.slice(2);
  if (!beforePath || !candidatePath || !modePath) throw new Error('434_RULES_PATHS_REQUIRED');
  const live = JSON.parse(readFileSync(beforePath, 'utf8'));
  const { mode, candidate, stage } = classify(live);
  writeFileSync(candidatePath, JSON.stringify(candidate));
  writeFileSync(modePath, mode);
  console.log('434_SHARED_RTDB_RULES_ONLY_TWO_ADDITIVE_NODES=' + mode);
  console.log('434_STAGE416_PRIVATE_RULES_PRESERVED_EXACT=' + stage);
}
