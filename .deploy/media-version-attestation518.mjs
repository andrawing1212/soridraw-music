// app518 media controller: independent immutable target/rollback code attestation.
// Pure validation only. An approved digest must originate from an external
// independent release review; this function does NOT approve a release.
import { createHash } from 'node:crypto';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIGEST = /^[0-9a-f]{64}$/i;

export function attestMediaImmutableVersion518({
  purpose, versionId, approvedVersionId, approvedCodeSha256, versionMetadata,
  versionBundle, expectedBindings, expectedRuntime,
} = {}) {
  if (!['target', 'rollback'].includes(purpose)) throw new Error('HOLD_518_UNKNOWN_ATTESTATION_PURPOSE');
  if (!UUID.test(String(versionId || ''))
    || !UUID.test(String(approvedVersionId || ''))
    || approvedVersionId !== versionId
    || !DIGEST.test(String(approvedCodeSha256 || ''))) {
    throw new Error('HOLD_518_APPROVED_IMMUTABLE_VERSION_AND_SHA_REQUIRED');
  }
  // Cloudflare's existing approved APP1526 GET contract is intentionally split:
  // /workers/scripts/<script>/versions/<id> => resources.bindings/script_runtime
  // /workers/workers/<script>/versions/<id>?include=modules => module bytes.
  if (!versionMetadata || versionMetadata.id !== versionId
    || !versionBundle || versionBundle.id !== versionId
    || !Array.isArray(versionBundle.modules)
    || versionBundle.modules.length !== 1) {
    throw new Error('HOLD_518_TARGET_VERSION_MODULE_SHAPE_UNVERIFIED');
  }
  const module = versionBundle.modules[0];
  if (typeof module?.content_base64 !== 'string'
    || !module.content_base64 || module.content_base64.length > 30 * 1024 * 1024
    || (versionMetadata.main_module && module.name !== versionMetadata.main_module)
    || (versionBundle.main_module && module.name !== versionBundle.main_module)) {
    throw new Error('HOLD_518_TARGET_MODULE_CONTENT_UNVERIFIED');
  }
  const binary = Buffer.from(module.content_base64, 'base64');
  if (!binary.byteLength || binary.byteLength > 20 * 1024 * 1024) {
    throw new Error('HOLD_518_TARGET_MODULE_CONTENT_UNVERIFIED');
  }
  const observed = createHash('sha256').update(binary).digest('hex');
  if (observed !== approvedCodeSha256.toLowerCase()) {
    throw new Error('HOLD_518_TARGET_MODULE_APPROVED_CODE_SHA_MISMATCH');
  }
  // A matching code digest is NOT enough: each immutable Worker version also
  // carries R2/secret/plain_text bindings and compatibility settings. Never
  // activate an older or wrongly configured version under a compatible code hash.
  const actual = versionMetadata.resources?.bindings;
  if (!Array.isArray(actual) || !Array.isArray(expectedBindings)
    || !expectedBindings.length || actual.length !== expectedBindings.length
    || new Set(actual.map((row) => row?.name)).size !== actual.length
    || new Set(expectedBindings.map((row) => row?.name)).size !== expectedBindings.length
    || actual.some((row) => row?.name === 'SORIDRAW_CANONICAL_CATALOG_518')
    || expectedBindings.some((row) => row?.name === 'SORIDRAW_CANONICAL_CATALOG_518')) {
    throw new Error('HOLD_518_VERSION_BINDING_SET_UNVERIFIED');
  }
  const byName = new Map(actual.map((row) => [row.name, row]));
  for (const expected of expectedBindings) {
    const row = byName.get(expected.name);
    if (!row || row.type !== expected.type) {
      throw new Error('HOLD_518_VERSION_BINDING_TYPE_MISMATCH');
    }
    if (expected.type === 'plain_text'
      && (row.text ?? row.value) !== expected.value) {
      throw new Error('HOLD_518_VERSION_PLAIN_VALUE_MISMATCH');
    }
    if (expected.type === 'r2_bucket'
      && (row.bucket_name ?? row.bucket) !== expected.bucket_name) {
      throw new Error('HOLD_518_VERSION_R2_TARGET_MISMATCH');
    }
    if (!['plain_text', 'r2_bucket', 'secret_text'].includes(expected.type)) {
      throw new Error('HOLD_518_UNEXPECTED_BINDING_TYPE');
    }
  }
  const runtime = versionMetadata.resources?.script_runtime;
  const liveFlags = runtime?.compatibility_flags ?? [];
  if (!expectedRuntime
    || typeof expectedRuntime.compatibility_date !== 'string'
    || !Array.isArray(expectedRuntime.compatibility_flags)
    || !runtime || runtime.compatibility_date !== expectedRuntime.compatibility_date
    || !Array.isArray(liveFlags)
    || JSON.stringify([...liveFlags].sort())
      !== JSON.stringify([...expectedRuntime.compatibility_flags].sort())) {
    throw new Error('HOLD_518_VERSION_RUNTIME_COMPATIBILITY_UNVERIFIED');
  }
  return { purpose, versionId, codeSha256: observed };
}
