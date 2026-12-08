// Credential-free regression check. All remote responses are supplied in memory.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {archivePin, pinnedArchive, sha256, target} from './431-production-archive.mjs';
import {createPlan, createUrl, submitCreate, verifyApproval} from './431-production-create-only.mjs';
import {
  accountResource, auditPrincipal, bucket, buildPolicyUrls, deployPrincipal, functionsUrl, parent, project, release, repository, runUrl,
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

assert.throws(() => createPlan('latest'), /immutable/);
assert.throws(() => verifyApproval(approval, id, createPlan('1796180724872330').digest), /approval/);
assert.throws(() => verifyApproval({...approval, user: {id: 0}}, id, plan.digest), /approval/);
assert.throws(() => verifyApproval({...approval, issue_url: 'https://example.test'}, id, plan.digest), /approval/);
assert.throws(() => verifyApproval(approval, id, plan.digest, Date.now() + 25 * 3600000), /approval/);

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
  generation, bytes, id, deployRequest, auditRequest,
  fetchApproval: async () => { approvalReads++; return approval; },
  report: () => {},
};
await assert.rejects(submitCreate({...params, bytes: Buffer.from('tampered')}), /pinned/);
await assert.rejects(submitCreate({...params, id: '7499946699'}), /new director/);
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
await submitCreate(params);
assert.equal(approvalReads, 2);
assert.equal(createCalls.length, 1);
assert.equal(new URL(createUrl).searchParams.get('functionId'), target);
assert.deepEqual(createCalls[0], plan.scope.body);
assert.equal(createCalls[0].buildConfig.source.storageSource.generation, generation);
assert.equal(createCalls[0].serviceConfig.secretEnvironmentVariables[0].version, '1');
assert.equal(plan.scope.invokerChangeAllowed, false);
console.log('431_OFFLINE_CREATE_GATE_AND_EXACT_REQUEST_PASS');
