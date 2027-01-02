// OFFLINE only. Never imports a Worker or contacts a provider.
// Exact deployed-at-2026-12-15 core pins from #7727537099 / #7742121397.
// Caller must keep input/output bytes inside the approved private boundary.
import { createHash } from 'node:crypto';
import { patchSchedulerAckFunction069 } from './server-069-scheduler-ack-confirmation.mjs';

const pins = Object.freeze({
  preview: '73b4aaab2ee73c026739edd970508cdffca610ae6c115050574d99293439773e',
  production: '4155a8afc7dba4293faa3c40f9e35aba382add0f391374214a8288c09e62e4ed',
});
const functionPin = '3578898ef6f926e4d514313d12bcc28cdc7ffd4ad4e03145f28f71f21fc52e3f';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const need = (ok, code) => { if (!ok) throw Error(code); };

export function patchPinned466SchedulerAck069(environment, bytes) {
  need(typeof environment === 'string' && Object.hasOwn(pins, environment), '069_466_ENV_HOLD');
  need(Buffer.isBuffer(bytes), '069_466_BYTES_HOLD');
  const input = Buffer.from(bytes);
  const inputSha256 = hash(input);
  need(inputSha256 === pins[environment], '069_466_CORE_PIN_HOLD');
  const source = input.toString('utf8');
  need(Buffer.from(source).equals(input), '069_466_UTF8_HOLD');
  const patch = patchSchedulerAckFunction069(source);
  need(hash(patch.before) === functionPin, '069_466_FUNCTION_PIN_HOLD');
  need(patch.source.replace(patch.after, patch.before) === source, '069_466_REVERSAL_HOLD');
  const output = Buffer.from(patch.source);
  need(!output.equals(input), '069_466_EMPTY_DELTA_HOLD');
  return {
    bytes: output, environment, inputSha256, outputSha256: hash(output),
    functionInputSha256: functionPin,
    // Historical byte match is not a current traffic or deployment authorization.
    currentTrafficVerified: false, settlementVerified: false, deployable: false,
  };
}
