// Future operator entry point. Default mode prints a plan without credentials.
import {execFileSync} from 'node:child_process';
import {createPublicKey, verify} from 'node:crypto';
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
// Provision only in an independently reviewed operator revision, using the
// director's out-of-band verified Ed25519 public key. No runtime override.
const directorPublicKeyPem = "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAeoAHz0yWUUrpeKdmbks5FH8ObCrNLb4o3iU0i2vwzo4=\n-----END PUBLIC KEY-----\n";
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

export function approvalMessage(id, digest) {
  if (typeof id !== 'string' || !/^[1-9]\d{0,19}$/.test(id) || BigInt(id) <= 7499946699n) {
    throw Error('Specify the new director approval comment ID');
  }
  if (!/^[a-f0-9]{64}$/.test(digest)) throw Error('Invalid 431 plan digest');
  return 'SORIDRAW-431-CREATE-ONLY-v1\n' + issueUrl + '#issuecomment-' + id + '\n' + digest + '\n';
}

export function verifyApproval(comment, id, digest, signature, directorKey, now = Date.now()) {
  const message = approvalMessage(id, digest);
  if (!directorKey) throw Error('Director signing key is not pinned. Approval HOLD.');
  const created = Date.parse(comment.created_at);
  if (String(comment.id) !== id || comment.issue_url !== 'https://api.github.com/repos/andrawing1212/soridraw-music/issues/1592' ||
      comment.user?.id !== 268937716 || comment.user?.login !== 'andrawing1212' ||
      comment.author_association !== 'OWNER' || !Number.isFinite(created) ||
      now < created || now - created > 24 * 60 * 60 * 1000 ||
      comment.body?.trim() !== approvalPrefix + digest) {
    throw Error('A current Issue #1592 approval record for this exact plan is required');
  }
  if (directorKey.asymmetricKeyType !== 'ed25519' || !Buffer.isBuffer(signature) ||
      signature.length !== 64 || !verify(null, Buffer.from(message), directorKey, signature)) {
    throw Error('Independent director approval signature is missing or invalid');
  }
}

function verifyArchive(bytes) {
  if (bytes.length !== archivePin.size || sha256(bytes) !== archivePin.sha256) {
    throw Error('Archive does not match the pinned 431 bytes');
  }
}

export async function submitCreate({
  generation, bytes, id, signature, directorKey, fetchApproval, deployRequest, auditRequest, report = console.log,
}) {
  const plan = createPlan(generation);
  approvalMessage(id, plan.digest);
  if (!directorKey) throw Error('Director signing key is not pinned. Approval HOLD.');
  verifyArchive(bytes);
  verifyApproval(await fetchApproval(id), id, plan.digest, signature, directorKey);

  const [deployOK, buildOK] = await Promise.all([checkDeploy(deployRequest, report), checkBuild(auditRequest, report)]);
  if (!deployOK || !buildOK) throw Error('Required IAM preflight did not pass');
  const inventory = await checkTarget(auditRequest);
  const archiveUrl = 'https://storage.googleapis.com/storage/v1/b/' + bucket + '/o/' +
    encodeURIComponent(object) + '?' + new URLSearchParams({alt: 'media', generation});
  verifyArchive(await auditRequest(archiveUrl, {binary: true}));
  // Recheck the current approval immediately before the single create request.
  verifyApproval(await fetchApproval(id), id, plan.digest, signature, directorKey);
  const operation = await deployRequest(createUrl, {body: plan.scope.body});
  if (!operation.name?.startsWith(parent + '/operations/') ||
      !/^[A-Za-z0-9_-]+$/.test(operation.name.split('/').at(-1))) {
    throw Error('Create response did not identify an operation. Inspect the target before retrying.');
  }
  report('431_CREATE_OPERATION ' + operation.name);
  return {operation, inventory, plan};
}

function verifyCreatedSource(build, expected) {
  const sources = [build?.source?.storageSource, build?.sourceProvenance?.resolvedStorageSource].filter(Boolean);
  const fields = ['bucket', 'object', 'generation'];
  const matches = sources.some(source => fields.every(field => source[field] === expected[field]));
  const conflicts = sources.some(source => fields.some(field =>
    Object.hasOwn(source, field) && source[field] !== expected[field]));
  if (!matches || conflicts) {
    throw Error('Created function source does not prove the approved bucket, object and generation. Leave the Worker disconnected.');
  }
}

export async function verifyCreated(operation, inventory, plan, auditRequest) {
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
  verifyCreatedSource(fn.buildConfig, plan.scope.body.buildConfig.source.storageSource);
  const refs = fn.serviceConfig?.secretEnvironmentVariables ?? [];
  const run = await auditRequest(runUrl);
  const policy = await auditRequest(runUrl + ':getIamPolicy');
  if (fn.name !== release.target || fn.state !== 'ACTIVE' || fn.environment !== 'GEN_2' ||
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
}

function readApproval(id) {
  return JSON.parse(execFileSync('gh', ['api', commentsApi + id, '--hostname', 'github.com'], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000,
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [mode, generation, ...args] = process.argv.slice(2);
  if (mode === '--plan' && generation && args.length === 0) {
    const {scope, digest} = createPlan(generation);
    console.log(JSON.stringify(scope, null, 2));
    console.log('Issue #1592 approval record: ' + approvalPrefix + digest);
  } else if (mode === '--approval-message' && generation && args.length === 1) {
    process.stdout.write(approvalMessage(args[0], createPlan(generation).digest));
  } else if (mode === '--create-approved' && generation && args.length === 3) {
    const [archive, id, signatureFile] = args;
    try {
      if (!directorPublicKeyPem) throw Error('Director signing key is not pinned. Approval HOLD.');
      const deployRequest = cloud.bind(null, process.env.SORIDRAW_431_DEPLOY_TOKEN);
      const auditRequest = cloud.bind(null, process.env.SORIDRAW_431_AUDIT_TOKEN);
      const result = await submitCreate({
        generation, bytes: readFileSync(archive), id, signature: readFileSync(signatureFile),
        directorKey: createPublicKey(directorPublicKeyPem), fetchApproval: readApproval, deployRequest, auditRequest,
      });
      await verifyCreated(result.operation, result.inventory, result.plan, auditRequest);
      console.log('431_EXACT_CREATE_VERIFIED; WORKER_DISCONNECTED; INVOKER_APPROVAL_SEPARATE');
    } catch (error) {
      console.error('431_HOLD: ' + error.message);
      process.exitCode = 1;
    }
  } else {
    console.log('431_APPROVAL_HOLD');
    console.log('Usage: --plan GENERATION | --approval-message GENERATION COMMENT_ID | --create-approved GENERATION ARCHIVE.zip COMMENT_ID SIGNATURE_FILE');
    process.exitCode = mode ? 1 : 0;
  }
}
