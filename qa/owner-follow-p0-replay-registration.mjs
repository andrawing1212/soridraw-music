// Source-only: expose the already-present private replay entrypoint without
// switching the existing PREVIEW default handler to APP607's default wrapper.
// All existing modules, bindings, DO classes, migrations and flags stay unchanged.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export const ORIGINAL_VERSION='f9d0076b-e3b6-4743-b06f-a6ac4aa4f473';
export const ORIGINAL_MAIN='preview-entry.mjs';
export const ORIGINAL_MAIN_SHA256='1a04794f666e524734f548ec153c062401bfbd4024ff9dbb45fab036b40c41f4';
export const REPLAY_MODULE='owner-follow-entry-607.mjs';
export const NEW_MAIN='owner-follow-replay-registration-p0.mjs';
export const REPLAY_EXPORT='OwnerFollowReplayEntrypoint607';
export const sha=s=>createHash('sha256').update(s).digest('hex');

export function buildReplayRegistration({version,main,modules,registeredHandlers}){
 assert.equal(version,ORIGINAL_VERSION,'active version pin');
 assert.equal(main,ORIGINAL_MAIN,'active main pin');
 assert.ok(modules instanceof Map,'module map required');
 assert.equal(sha(modules.get(ORIGINAL_MAIN)),ORIGINAL_MAIN_SHA256,'main hash pin');
 assert.ok(!modules.get(ORIGINAL_MAIN).includes(REPLAY_EXPORT),'original main already mentions replay export');
 assert.ok(Array.isArray(registeredHandlers)&&!registeredHandlers.includes(REPLAY_EXPORT),'registered handler already present or unknown');
 const replay=modules.get(REPLAY_MODULE);
 assert.equal(typeof replay,'string');
 assert.ok(replay.includes('export class '+REPLAY_EXPORT+' extends WorkerEntrypoint'),'existing named export missing');
 assert.ok(!modules.has(NEW_MAIN),'entry collision');
 const entry=[
  'export { default } from "./'+ORIGINAL_MAIN+'";',
  'export * from "./'+ORIGINAL_MAIN+'";',
  'export { '+REPLAY_EXPORT+' } from "./'+REPLAY_MODULE+'";',
  ''
 ].join('\n');
 const result=new Map(modules);
 result.set(NEW_MAIN,entry);
 assert.equal(result.size,modules.size+1);
 for(const [name,source] of modules)assert.equal(result.get(name),source);
 return {main:NEW_MAIN,modules:result,entry};
}
