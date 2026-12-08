// Future operator entry point. Default mode prints a plan without credentials.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {archivePin, sha256, target} from './431-production-archive.mjs';
import {
  auditPrincipal, bucket, checkBuild, checkDeploy, checkTarget, cloud, functionInventory,
  functionsUrl, object, parent, project, release, runUrl, secret,
} from './431-production-release-preflight.mjs';

const issueUrl = 'https://github.com/andrawing1212/soridraw-music/issues/1592';
const commentsApi = 'repos/andrawing1212/soridraw-music/issues/comments/';
const approvalPrefix = 'APPROVE 431 CREATE ONLY ';
export const createUrl = functionsUrl + '?' + new URLSearchParams({functionId: target});

export function createPlan(generation) {
  if (typeof generation !== 'string' || !/^[1-9]\d{0,19}$/.test(generation)) {
    throw Error('Specify the immutable Cloud Storage object generation');
  }
  const body = {
    name: release.target,
    environment: 'GEN_2',
    buildConfig: {
      runtime: release.runtime,
      entryPoint: release.entryPoint,
      serviceAccount: release.buildServiceAccount,
      dockerRepository: release.repository,
      environmentVariables: {GOOGLE_NODE_RUN_SCRIPTS: ''},
      source: {storageSource: {bucket, object, generation}},
    },
    serviceConfig: {
      serviceAccountEmail: release.runtimeServiceAccount,
      availableMemory: release.memory,
      timeoutSeconds: release.timeoutSeconds,
      ingressSettings: 'ALLOW_ALL',
      environmentVariables: {FUNCTION_TARGET: target},
      secretEnvironmentVariables: [{key: secret, projectId: project, secret, version: release.secretVersion}],
    },
  };
  const scope = {issue: issueUrl, ...release, createUrl, body};
  return {scope, digest: sha256(JSON.stringify(scope))};
}

export function verifyApproval(comment, id, digest, now = Date.now()) {
  const created = Date.parse(comment.created_at);
  if (String(comment.id) !== id || comment.issue_url !== 'https://api.github.com/repos/andrawing1212/soridraw-music/issues/1592' ||
      comment.user?.id !== 268937716 || comment.user?.login !== 'andrawing1212' ||
      comment.author_association !== 'OWNER' || !Number.isFinite(created) ||
      now < created || now - created > 24 * 60 * 60 * 1000 ||
      comment.body?.trim() !== approvalPrefix + digest) {
    throw Error('A current Issue #1592 director approval for this exact plan is required');
  }
}

function verifyArchive(bytes) {
  if (bytes.length !== archivePin.size || sha256(bytes) !== archivePin.sha256) {
    throw Error('Archive does not match the pinned 431 bytes');
  }
}

export async function submitCreate({generation, bytes, id, fetchApproval, deployRequest, auditRequest, report = console.log}) {
  const plan = createPlan(generation);
  if (typeof id !== 'string' || !/^[1-9]\d{0,19}$/.test(id) || BigInt(id) <= 7499946699n) {
    throw Error('Specify the new director approval comment ID');
  }
  verifyArchive(bytes);
  verifyApproval(await fetchApproval(id), id, plan.digest);

  const [deployOK, buildOK] = await Promise.all([checkDeploy(deployRequest, report), checkBuild(auditRequest, report)]);
  if (!deployOK || !buildOK) throw Error('Required IAM preflight did not pass');
  const inventory = await checkTarget(auditRequest);
  const archiveUrl = 'https://storage.googleapis.com/storage/v1/b/' + bucket + '/o/' +
    encodeURIComponent(object) + '?' + new URLSearchParams({alt: 'media', generation});
  verifyArchive(await auditRequest(archiveUrl, {binary: true}));
  // Recheck the current approval immediately before the single create request.
  verifyApproval(await fetchApproval(id), id, plan.digest);
  const operation = await deployRequest(createUrl, {body: plan.scope.body});
  if (!operation.name?.startsWith(parent + '/operations/') ||
      !/^[A-Za-z0-9_-]+$/.test(operation.name.split('/').at(-1))) {
    throw Error('Create response did not identify an operation. Inspect the target before retrying.');
  }
  report('431_CREATE_OPERATION ' + operation.name);
  return {operation, inventory};
}

async function verifyCreated(operation, inventory, auditRequest) {
  const url = 'https://cloudfunctions.googleapis.com/v2/' + operation.name;
  for (let i = 0; !operation.done && i < 120; i++) {
    await wait(5000);
    operation = await auditRequest(url);
  }
  if (!operation.done || operation.error || operation.response?.name !== release.target) {
    throw Error('Create did not return the exact completed target. Inspect the operation before retrying.');
  }
  const after = await functionInventory(auditRequest);
  after.delete(release.target);
  if (after.size !== inventory.size || [...inventory].some(([name, updated]) => after.get(name) !== updated)) {
    throw Error('Other regional Functions updateTime drifted. Review before any follow-up.');
  }
  const fn = await auditRequest(functionsUrl + '/' + target);
  const refs = fn.serviceConfig?.secretEnvironmentVariables ?? [];
  const run = await auditRequest(runUrl);
  const policy = await auditRequest(runUrl + ':getIamPolicy');
  if (fn.state !== 'ACTIVE' || fn.environment !== 'GEN_2' ||
      fn.buildConfig?.runtime !== release.runtime || fn.buildConfig?.entryPoint !== target ||
      fn.buildConfig?.serviceAccount !== release.buildServiceAccount ||
      fn.buildConfig?.dockerRepository !== release.repository ||
      fn.serviceConfig?.service !== parent + '/services/' + target.toLowerCase() ||
      fn.serviceConfig?.serviceAccountEmail !== release.runtimeServiceAccount ||
      fn.serviceConfig?.availableMemory !== release.memory ||
      fn.serviceConfig?.timeoutSeconds !== release.timeoutSeconds ||
      refs.length !== 1 || refs[0].key !== secret || refs[0].secret !== secret || refs[0].version !== '1' ||
      run.invokerIamDisabled === true ||
      policy.bindings?.some(binding => binding.members?.includes('allUsers') || binding.members?.includes('allAuthenticatedUsers'))) {
    throw Error('New target metadata or public access drifted. Leave the Worker disconnected.');
  }
  console.log('431_EXACT_CREATE_VERIFIED; WORKER_DISCONNECTED; INVOKER_APPROVAL_SEPARATE');
}

function readApproval(id) {
  return JSON.parse(execFileSync('gh', ['api', commentsApi + id, '--hostname', 'github.com'], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000,
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [mode, generation, archive, id, ...extra] = process.argv.slice(2);
  if (mode === '--plan' && generation && !archive) {
    const {scope, digest} = createPlan(generation);
    console.log(JSON.stringify(scope, null, 2));
    console.log('Issue #1592 approval text: ' + approvalPrefix + digest);
  } else if (mode === '--create-approved' && generation && archive && id && !extra.length) {
    const deployRequest = cloud.bind(null, process.env.SORIDRAW_431_DEPLOY_TOKEN);
    const auditRequest = cloud.bind(null, process.env.SORIDRAW_431_AUDIT_TOKEN);
    try {
      const {operation, inventory} = await submitCreate({
        generation, bytes: readFileSync(archive), id, fetchApproval: readApproval, deployRequest, auditRequest,
      });
      await verifyCreated(operation, inventory, auditRequest);
    } catch (error) {
      console.error('431_HOLD: ' + error.message);
      process.exitCode = 1;
    }
  } else {
    console.log('431_APPROVAL_HOLD');
    console.log('Usage: --plan GENERATION | --create-approved GENERATION ARCHIVE.zip ISSUE_APPROVAL_COMMENT_ID');
    process.exitCode = mode ? 1 : 0;
  }
}
