// IAM checks in this module issue only metadata GETs and nonmutating IAM queries.
import {archivePin, serviceAccount, source, target} from './431-production-archive.mjs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export const project = 'soridraw-app-866a5';
export const region = 'asia-northeast3';
export const deployPrincipal = 'github-action-1188157610@soridraw.iam.gserviceaccount.com';
export const auditPrincipal = 'andrawing1212@gmail.com';
export const parent = 'projects/' + project + '/locations/' + region;
export const functionsUrl = 'https://cloudfunctions.googleapis.com/v2/' + parent + '/functions';
export const runUrl = 'https://run.googleapis.com/v2/' + parent + '/services/' + target.toLowerCase();
export const accountResource = 'projects/' + project + '/serviceAccounts/' + serviceAccount;
export const repository = parent + '/repositories/gcf-artifacts';
export const bucket = 'gcf-v2-sources-91309780603-asia-northeast3';
export const object = 'soridraw-release-431/' + archivePin.sha256 + '.zip';
export const secret = 'SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET';

export const release = {
  source,
  archiveSha256: archivePin.sha256,
  target: parent + '/functions/' + target,
  deployPrincipal,
  buildServiceAccount: accountResource,
  runtimeServiceAccount: serviceAccount,
  repository,
  bucket,
  object,
  entryPoint: target,
  runtime: 'nodejs22',
  memory: '256Mi',
  timeoutSeconds: 15,
  secretVersion: '1',
  invokerChangeAllowed: false,
};

// Keep status and API reason, never response bodies, headers, or tokens.
export async function cloud(token, url, {body, notFound = false, binary = false} = {}) {
  if (!token) throw Error('Existing Google credential is required');
  const headers = {Authorization: 'Bearer ' + token};
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(url, {
    headers, method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    redirect: 'error', signal: AbortSignal.timeout(25000),
  });
  if (response.status === 404 && notFound) return null;
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const reason = data.error?.details?.find(detail => detail.reason)?.reason;
    const safeReason = /^[A-Z0-9_]+$/.test(reason ?? '') ? ' ' + reason : '';
    throw Error(new URL(url).hostname + ' HTTP ' + response.status + safeReason);
  }
  return binary ? Buffer.from(await response.arrayBuffer()) : response.json();
}

export async function verifyIdentity(request, expected) {
  const info = await request('https://openidconnect.googleapis.com/v1/userinfo');
  if (info.email !== expected || info.email_verified !== true) {
    throw Error('Google token identity differs from ' + expected);
  }
}

export async function functionInventory(request) {
  const inventory = new Map();
  let pageToken;
  const seen = new Set();
  do {
    const query = new URLSearchParams({pageSize: '100'});
    if (pageToken) query.set('pageToken', pageToken);
    const page = await request(functionsUrl + '?' + query);
    if (!Array.isArray(page.functions) || page.unreachable?.length) throw Error('Incomplete 431 regional inventory');
    for (const fn of page.functions) {
      if (!fn.name?.startsWith(parent + '/functions/') || !fn.updateTime || inventory.has(fn.name)) {
        throw Error('Invalid 431 regional inventory');
      }
      inventory.set(fn.name, fn.updateTime);
    }
    pageToken = page.nextPageToken;
    if (seen.has(pageToken)) throw Error('Repeated inventory page token');
    seen.add(pageToken);
  } while (pageToken);
  return inventory;
}

export async function checkDeploy(request, report = console.log) {
  await verifyIdentity(request, deployPrincipal);
  return runChecks([
    ['Functions create/get/list/sourceCodeSet', async () => {
      const permissions = ['create', 'get', 'list', 'sourceCodeSet'].map(p => 'cloudfunctions.functions.' + p);
      const effective = await request('https://cloudresourcemanager.googleapis.com/v1/projects/' + project +
        ':testIamPermissions', {body: {permissions}});
      const missing = permissions.filter(permission => !effective.permissions?.includes(permission));
      if (missing.length) throw Error('Missing ' + missing.join(', '));
    }],
    ['Build and runtime account actAs', async () => {
      const permission = 'iam.serviceAccounts.actAs';
      const effective = await request('https://iam.googleapis.com/v1/' + accountResource +
        ':testIamPermissions', {body: {permissions: [permission]}});
      if (!effective.permissions?.includes(permission)) throw Error('Missing ' + permission);
    }],
    ['Secret version metadata', async () => {
      const version = await request('https://secretmanager.googleapis.com/v1/projects/' +
        project + '/secrets/' + secret + '/versions/1');
      if (version.state !== 'ENABLED') throw Error('Pinned version is not enabled');
    }],
  ], report);
}

async function runChecks(checks, report) {
  const results = await Promise.allSettled(checks.map(([, check]) => check()));
  for (const [i, result] of results.entries()) {
    report(checks[i][0] + ': ' + (result.status === 'fulfilled' ? 'PASS' : 'HOLD (' + result.reason.message + ')'));
  }
  return results.every(result => result.status === 'fulfilled');
}

export const buildPolicyUrls = {
  project: 'https://cloudresourcemanager.googleapis.com/v3/projects/' + project,
  account: 'https://iam.googleapis.com/v1/' + accountResource,
  projectIam: 'https://cloudresourcemanager.googleapis.com/v1/projects/' + project + ':getIamPolicy',
  deny: 'https://iam.googleapis.com/v2/policies/cloudresourcemanager.googleapis.com%2Fprojects%2F' + project + '/denypolicies',
  boundaries: 'https://iam.googleapis.com/v3/projects/91309780603/locations/global/policyBindings:searchTargetPolicyBindings?' +
    new URLSearchParams({target: '//cloudresourcemanager.googleapis.com/projects/91309780603'}),
  bucket: 'https://storage.googleapis.com/storage/v1/b/' + bucket +
    '?fields=projectNumber,location,iamConfiguration(uniformBucketLevelAccess(enabled)),ipFilter,encryption',
  bucketIam: 'https://storage.googleapis.com/storage/v1/b/' + bucket + '/iam?optionsRequestedPolicyVersion=3',
  repository: 'https://artifactregistry.googleapis.com/v1/' + repository,
  secretIam: 'https://secretmanager.googleapis.com/v1/projects/' + project + '/secrets/' +
    secret + ':getIamPolicy?options.requestedPolicyVersion=3',
};
const roleUrl = 'https://iam.googleapis.com/v1/';
const buildMember = 'serviceAccount:' + serviceAccount;
const functionsAgent = 'serviceAccount:service-91309780603@gcf-admin-robot.iam.gserviceaccount.com';

function expectBinding(policy, role, member) {
  if (!policy.bindings?.some(binding => binding.role === role && !binding.condition && binding.members?.includes(member))) {
    throw Error('Missing unconditional ' + role + ' binding for ' + member);
  }
}

async function expectRolePermissions(request, role, permissions) {
  const metadata = await request(roleUrl + role);
  const missing = permissions.filter(permission => !metadata.includedPermissions?.includes(permission));
  if (missing.length) throw Error(role + ' is missing ' + missing.join(', '));
}

export async function checkBuild(request, report = console.log) {
  await verifyIdentity(request, auditPrincipal);
  // Policy Troubleshooter is disabled on the existing projects. Verify the
  // complete policy path for this pinned standalone project and fail on drift.
  const urls = buildPolicyUrls;
  return runChecks([
    ['Build project inheritance, deny and access boundaries', async () => {
      const [metadata, deny, boundaries] = await Promise.all([
        request(urls.project), request(urls.deny), request(urls.boundaries),
      ]);
      if (metadata.name !== 'projects/91309780603' || metadata.projectId !== project ||
          metadata.state !== 'ACTIVE' || metadata.parent ||
          deny.nextPageToken || deny.policies?.length ||
          boundaries.nextPageToken || boundaries.policyBindings?.length) {
        throw Error('Build project topology or restrictive policies changed');
      }
    }],
    ['Build image pull/push, Logging and Functions service agent', async () => {
      const [policy, imageRepo, account] = await Promise.all([
        request(urls.projectIam, {body: {options: {requestedPolicyVersion: 3}}}),
        request(urls.repository), request(urls.account),
      ]);
      if (account.email !== serviceAccount || account.projectId !== project || account.disabled === true) {
        throw Error('Expected enabled build and runtime service account');
      }
      if (policy.bindings?.some(binding => binding.members?.some(member =>
        member === 'allUsers' || member === 'allAuthenticatedUsers'))) {
        throw Error('Public IAM grant in the target project requires separate review');
      }
      if (imageRepo.name !== repository || imageRepo.format !== 'DOCKER' ||
          imageRepo.mode !== 'STANDARD_REPOSITORY' || imageRepo.kmsKeyName) {
        throw Error('Build image repository configuration drift');
      }
      expectBinding(policy, 'roles/editor', buildMember);
      expectBinding(policy, 'roles/cloudfunctions.serviceAgent', functionsAgent);
      await Promise.all([
        expectRolePermissions(request, 'roles/editor', [
          'artifactregistry.repositories.downloadArtifacts', 'artifactregistry.repositories.uploadArtifacts', 'logging.logEntries.create',
        ]),
        expectRolePermissions(request, 'roles/cloudfunctions.serviceAgent', [
          'storage.objects.get', 'storage.objects.create', 'cloudbuild.builds.create',
        ]),
      ]);
    }],
    ['Build source object access', async () => {
      const [metadata, policy] = await Promise.all([request(urls.bucket), request(urls.bucketIam)]);
      if (metadata.projectNumber !== '91309780603' || metadata.location !== 'ASIA-NORTHEAST3' ||
          metadata.iamConfiguration?.uniformBucketLevelAccess?.enabled !== true ||
          metadata.ipFilter || metadata.encryption?.defaultKmsKeyName) {
        throw Error('Build bucket ownership or restrictions changed');
      }
      // Combined with the verified project Editor grant, this Storage
      // convenience value grants the builder read access to bucket objects.
      expectBinding(policy, 'roles/storage.legacyObjectOwner', 'projectEditor:' + project);
      await expectRolePermissions(request, 'roles/storage.legacyObjectOwner', ['storage.objects.get']);
    }],
    ['Runtime Secret accessor policy', async () => {
      const policy = await request(urls.secretIam);
      expectBinding(policy, 'roles/secretmanager.secretAccessor', buildMember);
      await expectRolePermissions(request, 'roles/secretmanager.secretAccessor', ['secretmanager.versions.access']);
    }],
  ], report);
}

export async function checkTarget(request) {
  const inventory = await functionInventory(request);
  if ([...inventory.keys()].some(name => name.toLowerCase() === release.target.toLowerCase())) {
    throw Error('Function target already exists');
  }
  const candidate = await request(functionsUrl + '/publicationRelease431Candidate');
  if (candidate.state !== 'ACTIVE' || candidate.environment !== 'GEN_2' ||
      candidate.serviceConfig?.serviceAccountEmail !== serviceAccount ||
      candidate.buildConfig?.serviceAccount !== accountResource ||
      candidate.buildConfig?.dockerRepository !== repository ||
      candidate.buildConfig?.source?.storageSource?.bucket !== bucket) {
    throw Error('431 Candidate build or runtime configuration drift');
  }
  if (await request(runUrl, {notFound: true}) !== null) throw Error('Cloud Run target already exists');
  return inventory;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [mode, ...extra] = process.argv.slice(2);
  if (extra.length) throw Error('Unexpected arguments');
  switch (mode) {
    case '--readonly-deploy-iam':
      process.exitCode = await checkDeploy(cloud.bind(null, process.env.SORIDRAW_431_DEPLOY_TOKEN)) ? 0 : 1;
      break;
    case '--readonly-build-iam':
      process.exitCode = await checkBuild(cloud.bind(null, process.env.SORIDRAW_431_AUDIT_TOKEN)) ? 0 : 1;
      break;
    case undefined:
      console.log(JSON.stringify(release, null, 2));
      console.log('431_APPROVAL_HOLD');
      break;
    default:
      throw Error('Expected --readonly-deploy-iam or --readonly-build-iam');
  }
}
