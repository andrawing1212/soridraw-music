// Source-only 069 scheduler-response fence. NOT an active Worker module.
// A durable 069 queue ACK is not a canonical D1 settlement or an R2 publication.
// Refuse HTTP-200 replies that lack an explicit, shaped DO /schedule receipt.
// Do not retry an ambiguous client mutation, add DB writes, or poll D1/R2.
import { createHash } from 'node:crypto';

const ARCHIVED_ENTRY_BLOBS_069 = Object.freeze(new Set([
  '23b38dc0222ba3d6433e40d64450e90576f98127', // preserved 971 source
  'ca1c975bd13aa22f245fc67009527e1c230873c1', // repository canonical reference
]));
const ANCHOR_069 = 'async function scheduleExploreLikeAggregate103(';
const ACK_LINE_069 = 'return response.json().catch(() => ({}));';
const verified069 = (ok, code) => { if (!ok) throw Error(code); };
const sha256_069 = (s) => createHash('sha256').update(s).digest('hex');
const gitBlobSha1_069 = (s) => {
  const bytes = Buffer.from(s, 'utf8');
  return createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
};

export function confirmedSchedulerAck069(payload) {
  return payload !== null && typeof payload === 'object' && !Array.isArray(payload) &&
    payload.ok === true && Number.isSafeInteger(payload.scheduledAt) && payload.scheduledAt > 0 &&
    typeof payload.newlyScheduled === 'boolean' && payload.activeRecovery194 === true;
}

// This intentionally does not report canonical settlement, even if the DO
// claims settled. That needs the exact batch ID and atomic relation proof.
export function patchSchedulerAckFunction069(source) {
  verified069(typeof source === 'string', '069_SCHEDULER_SOURCE_HOLD');
  verified069(source.split(ANCHOR_069).length === 2, '069_SCHEDULER_ANCHOR_HOLD');
  const start = source.indexOf(ANCHOR_069);
  const end = source.indexOf('\n}\n', start);
  verified069(end > start && end - start < 8000, '069_SCHEDULER_BOUNDARY_HOLD');
  const original = source.slice(start, end + 2);
  verified069(original.split(ACK_LINE_069).length === 2 &&
    original.includes('if (!response.ok) throw new Error(') &&
    original.includes("EXPLORE_LIKE_BATCH_SCHEDULER"), '069_SCHEDULER_RETURN_SHAPE_HOLD');
  const guarded = original.replace(ACK_LINE_069, [
    'const ack069 = await response.json().catch(() => null);',
    '  if (!ack069 || ack069.ok !== true ||',
    '      !Number.isSafeInteger(ack069.scheduledAt) || ack069.scheduledAt <= 0 ||',
    "      typeof ack069.newlyScheduled !== 'boolean' || ack069.activeRecovery194 !== true) {",
    "    throw new Error('LIKE_BATCH_SCHEDULER_ACK_UNCONFIRMED_069');",
    '  }',
    '  return ack069;',
  ].join('\n'));
  return {
    source: source.slice(0, start) + guarded + source.slice(end + 2),
    before: original, after: guarded,
  };
}

export function patchArchivedSchedulerAck069(source) {
  const input = Buffer.isBuffer(source) ? source.toString('utf8') : source;
  verified069(typeof input === 'string', '069_SCHEDULER_INPUT_HOLD');
  const blob = gitBlobSha1_069(input);
  verified069(ARCHIVED_ENTRY_BLOBS_069.has(blob), '069_SCHEDULER_SOURCE_BLOB_HOLD');
  const result = patchSchedulerAckFunction069(input);
  return {
    bytes: Buffer.from(result.source),
    sourceBlobSha: blob,
    outputSha256: sha256_069(result.source),
    // Source-only; active 466 core is NOT one of these frozen archive blobs.
    active466Verified: false,
    deployable: false,
  };
}
