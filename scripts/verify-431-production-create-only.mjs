// Credential-free regression check. All remote responses are supplied in memory.
import assert from 'node:assert/strict';
import {generateKeyPairSync, sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {archivePin, pinnedArchive, sha256, target} from './431-production-archive.mjs';
import {approvalMessage, createPlan, createUrl, submitCreate, verifyApproval, verifyCreated} from './431-production-create-only.mjs';
import {
  accountResource, auditPrincipal, bucket, buildPolicyUrls, deployPrincipal, functionsUrl, parent, project, release, repository, runUrl, secret,
} from './431-production-release-preflight.mjs';

const [stage, archive] = process.argv.slice(2);
const bytes = readFileSync(archive);
assert.deepEqual(pinnedArchive(stage), bytes);
assert.equal(sha256(bytes), archivePin.sha256);
const generation = '1796180724872329';
const id = '7499946700';
const plan = createPlan(generation);
const candidateName = parent + '/functions/publicationRelease431Candidate';
const approval = {
  id: Number(id),
  issue_url: 'https://api.github.com/repos/andrawing1212/soridraw-music/issues/1592',
  user: {id: 268937716, login: 'andrawing1212'},
  author_association: 'OWNER',
  created_at: new Date().toISOString(),
  body: 'APPROVE 431 CREATE ONLY ' + plan.digest,
};

// Ephemeral fixture only. The CLI cannot use this key.
const {privateKey, publicKey: directorKey} = generateKeyPairSync('ed25519');
const signature = sign(null, Buffer.from(approvalMessage(id, plan.digest)), privateKey);
assert.throws(() => createPlan('latest'), /immutable/);
assert.throws(() => verifyApproval(approval, id, plan.digest, undefined, directorKey), /signature/);
assert.throws(() => verifyApproval(approval, id, plan.digest, signature, null), /not pinned/);
const wrongKey = generateKeyPairSync('ed25519').publicKey;
assert.throws(() => verifyApproval(approval, id, plan.digest, signature, wrongKey), /signature/);
const otherId = '7499946701';
assert.throws(() => verifyApproval({...approval, id: Number(otherId)}, otherId, plan.digest, signature, directorKey), /signature/);
const otherDigest = createPlan('1796180724872330').digest;
assert.throws(() => verifyApproval({...approval, body: 'APPROVE 431 CREATE ONLY ' + otherDigest},
  id, otherDigest, signature, directorKey), /signature/);
assert.throws(() => verifyApproval({...approval, user: {id: 0}}, id, plan.digest, signature, directorKey), /approval/);
assert.throws(() => verifyApproval({...approval, issue_url: 'https://example.test'},
  id, plan.digest, signature, directorKey), /approval/);
assert.throws(() => verifyApproval(approval, id, plan.digest, signature, directorKey, Date.now() + 25 * 3600000), /approval/);

const createCalls = [];
let approvalReads = 0;
let inventoryHasTarget = false;
let runExists = false;
let buildDenied = false;
let resolvedBytes = bytes;
const deployRequest = async (url, {body} = {}) => {
  if (url.endsWith('/userinfo')) return {email: deployPrincipal, email_verified: true};
  if (url.endsWith(':testIamPermissions')) return {permissions: body.permissions};
  if (url.endsWith('/versions/1')) return {state: 'ENABLED'};
  assert.equal(url, createUrl);
  createCalls.push(body);
  return {name: parent + '/operations/test-operation'};
};
const auditRequest = async (url, options) => {
  if (url.endsWith('/userinfo')) return {email: auditPrincipal, email_verified: true};
  const allow = (role, ...members) => ({role, members});
  const builder = 'serviceAccount:' + release.runtimeServiceAccount;
  if (url === buildPolicyUrls.project) return {name: 'projects/91309780603', projectId: project, state: 'ACTIVE'};
  if (url === buildPolicyUrls.deny) return buildDenied ? {policies: [{}]} : {};
  if (url === buildPolicyUrls.boundaries) return {};
  if (url === buildPolicyUrls.projectIam) return {bindings: [
    allow('roles/editor', builder),
    allow('roles/cloudfunctions.serviceAgent', 'serviceAccount:service-91309780603@gcf-admin-robot.iam.gserviceaccount.com'),
  ]};
  if (url === buildPolicyUrls.account) return {email: release.runtimeServiceAccount, projectId: project};
  if (url === buildPolicyUrls.repository) return {name: repository, format: 'DOCKER', mode: 'STANDARD_REPOSITORY'};
  if (url === buildPolicyUrls.bucket) return {
    projectNumber: '91309780603', location: 'ASIA-NORTHEAST3',
    iamConfiguration: {uniformBucketLevelAccess: {enabled: true}},
  };
  if (url === buildPolicyUrls.bucketIam) return {bindings: [
    allow('roles/storage.legacyObjectOwner', 'projectEditor:' + project),
  ]};
  if (url === buildPolicyUrls.secretIam) return {bindings: [allow('roles/secretmanager.secretAccessor', builder)]};
  if (url.startsWith('https://iam.googleapis.com/v1/roles/')) return {includedPermissions: [
    'artifactregistry.repositories.downloadArtifacts', 'artifactregistry.repositories.uploadArtifacts',
    'logging.logEntries.create', 'storage.objects.get', 'storage.objects.create',
    'cloudbuild.builds.create', 'secretmanager.versions.access',
  ]};
  if (url === runUrl) return runExists ? {} : null;
  if (url.startsWith(functionsUrl + '?')) {
    const name = inventoryHasTarget ? release.target : candidateName;
    return {functions: [{name, updateTime: '2026-12-02T03:05:00Z'}]};
  }
  if (url.endsWith('/publicationRelease431Candidate')) {
    return {
      state: 'ACTIVE', environment: 'GEN_2',
      serviceConfig: {serviceAccountEmail: release.runtimeServiceAccount},
      buildConfig: {serviceAccount: accountResource, dockerRepository: repository, source: {storageSource: {bucket}}},
    };
  }
  assert.equal(new URL(url).hostname, 'storage.googleapis.com');
  assert.equal(new URL(url).searchParams.get('generation'), generation);
  assert.equal(options.binary, true);
  return resolvedBytes;
};
const params = {
  generation, bytes, id, signature, directorKey, deployRequest, auditRequest,
  fetchApproval: async () => { approvalReads++; return approval; },
  report: () => {},
};
await assert.rejects(submitCreate({...params, bytes: Buffer.from('tampered')}), /pinned/);
await assert.rejects(submitCreate({...params, id: '7499946699'}), /new director/);
await assert.rejects(submitCreate({...params, signature: undefined}), /signature/);
await assert.rejects(submitCreate({...params, directorKey: null}), /not pinned/);
await assert.rejects(submitCreate({...params, fetchApproval: async () => ({...approval, body: 'approved'})}), /approval/);
buildDenied = true;
await assert.rejects(submitCreate(params), /IAM preflight/);
buildDenied = false;
inventoryHasTarget = true;
await assert.rejects(submitCreate(params), /Function target already exists/);
inventoryHasTarget = false;
runExists = true;
await assert.rejects(submitCreate(params), /Cloud Run target already exists/);
runExists = false;
resolvedBytes = Buffer.from('wrong uploaded bytes');
await assert.rejects(submitCreate(params), /pinned/);
resolvedBytes = bytes;
let reads = 0;
await assert.rejects(submitCreate({...params, fetchApproval: async () => (++reads === 1 ? approval : {})}), /approval/);
assert.deepEqual(createCalls, []);

approvalReads = 0;
const submitted = await submitCreate(params);
assert.equal(approvalReads, 2);
assert.equal(createCalls.length, 1);
assert.equal(new URL(createUrl).searchParams.get('functionId'), target);
assert.deepEqual(createCalls[0], plan.scope.body);
assert.equal(createCalls[0].buildConfig.source.storageSource.generation, generation);
assert.equal(createCalls[0].serviceConfig.secretEnvironmentVariables[0].version, '1');
assert.equal(plan.scope.invokerChangeAllowed, false);
console.log('431_OFFLINE_CREATE_GATE_AND_EXACT_REQUEST_PASS');


const approvedSource = submitted.plan.scope.body.buildConfig.source.storageSource;
const completed = {...submitted.operation, done: true, response: {name: release.target}};
const existing = {name: candidateName, updateTime: '2026-12-02T03:05:00Z'};
const created = {
  name: release.target, state: 'ACTIVE', environment: 'GEN_2',
  buildConfig: {
    runtime: release.runtime, entryPoint: target,
    serviceAccount: release.buildServiceAccount, dockerRepository: release.repository,
  },
  serviceConfig: {
    service: parent + '/services/' + target.toLowerCase(),
    serviceAccountEmail: release.runtimeServiceAccount, availableMemory: release.memory,
    timeoutSeconds: release.timeoutSeconds,
    secretEnvironmentVariables: [{key: secret, secret, version: '1'}],
  },
};
function verifyResponse(buildFields) {
  return verifyCreated(completed, submitted.inventory, submitted.plan, async url => {
    if (url.startsWith(functionsUrl + '?')) {
      return {functions: [existing, {name: release.target, updateTime: '2026-12-08T03:05:00Z'}]};
    }
    if (url === functionsUrl + '/' + target) return {
      ...created, buildConfig: {...created.buildConfig, ...buildFields},
    };
    if (url === runUrl || url === runUrl + ':getIamPolicy') return {};
    assert.fail('Unexpected post-create request ' + url);
  });
}

await verifyResponse({source: {storageSource: approvedSource}});
await verifyResponse({sourceProvenance: {resolvedStorageSource: approvedSource}});
const {generation: approvedGeneration, ...withoutGeneration} = approvedSource;
await verifyResponse({
  source: {storageSource: withoutGeneration},
  sourceProvenance: {resolvedStorageSource: approvedSource},
});
await assert.rejects(verifyResponse({}), /does not prove/);
await assert.rejects(verifyResponse({source: {storageSource: withoutGeneration}}), /does not prove/);
for (const field of ['bucket', 'object', 'generation']) {
  const wrongSource = {...approvedSource, [field]: '123'};
  await assert.rejects(verifyResponse({source: {storageSource: wrongSource}}), /does not prove/);
  await assert.rejects(verifyResponse({
    source: {storageSource: approvedSource},
    sourceProvenance: {resolvedStorageSource: wrongSource},
  }), /does not prove/);
}
assert.equal(approvedGeneration, generation);
console.log('431_OFFLINE_DIRECTOR_SIGNATURE_AND_POST_CREATE_SOURCE_PASS');
