// app518 media controller: independent immutable target/rollback code attestation.
// Pure validation only. An approved digest must originate from an external
// independent release review; this function does NOT approve a release.
import { createHash } from 'node:crypto';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIGEST = /^[0-9a-f]{64}$/i;

export function attestMediaImmutableVersion518({
  purpose, versionId, approvedVersionId, approvedCodeSha256, versionMetadata,
} = {}) {
  if (!['target', 'rollback'].includes(purpose)) throw new Error('HOLD_518_UNKNOWN_ATTESTATION_PURPOSE');
  if (!UUID.test(String(versionId || ''))
    || !UUID.test(String(approvedVersionId || ''))
    || approvedVersionId !== versionId
    || !DIGEST.test(String(approvedCodeSha256 || ''))) {
    throw new Error('HOLD_518_APPROVED_IMMUTABLE_VERSION_AND_SHA_REQUIRED');
  }
  if (!versionMetadata || versionMetadata.id !== versionId
    || !Array.isArray(versionMetadata.modules)
    || versionMetadata.modules.length !== 1) {
    throw new Error('HOLD_518_TARGET_VERSION_MODULE_SHAPE_UNVERIFIED');
  }
  const module = versionMetadata.modules[0];
  if (typeof module?.content_base64 !== 'string'
    || !module.content_base64 || module.content_base64.length > 30 * 1024 * 1024
    || (versionMetadata.main_module && module.name !== versionMetadata.main_module)) {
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
  return { purpose, versionId, codeSha256: observed };
}
