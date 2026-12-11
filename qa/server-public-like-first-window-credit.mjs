// Source-only targeted 448 first-window timing patch for pinned historical PREVIEW.
// No active Worker source export, no deployment, no client time authority.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]||'.');
const files=['cloudflare/explore-worker/runtime/public-like-window-416.mjs','cloudflare/explore-worker/canonical/preview-entry.js'];
const pins=['83d594aff768a27863f717857d2780357ff27cef','23b38dc0222ba3d6433e40d64450e90576f98127'];
const raw=files.map((p,i)=>{const b=readFileSync(resolve(root,p));assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),pins[i]);return b.toString()});
const one=(s,a,b)=>{assert.equal(s.split(a).length,2,'unique anchor');return s.replace(a,b)};
let core=one(raw[0],'async function joinPublicLikeChangedTracks416Inner(storage,trackIds,eventAtMs=Date.now(),fallbackMinutes=0){','async function joinPublicLikeChangedTracks416Inner(storage,trackIds,eventAtMs=Date.now(),fallbackMinutes=0,{canonicalIdleCredit448=false}={}){');
core=one(core,'deadlineAtMs:eventAtMs+Number(fallbackMinutes)*60_000,publicMinutes:Number(fallbackMinutes)};',
'// Only a fresh, trusted /schedule preregistration may account for the\n     // existing 30-second client idle batch in one-minute mode.\n     // Never backdate the event or shorten an already-open window.\n     deadlineAtMs:eventAtMs+Number(fallbackMinutes)*60_000-\n       (canonicalIdleCredit448===true&&Number(fallbackMinutes)===1?30_000:0),publicMinutes:Number(fallbackMinutes)};');
core=one(core,'export const joinPublicLikeChangedTracks416=(storage,trackIds,eventAtMs=Date.now(),fallbackMinutes=0)=>\n atomic416(storage,tx=>joinPublicLikeChangedTracks416Inner(tx,trackIds,eventAtMs,fallbackMinutes));',
'export const joinPublicLikeChangedTracks416=(storage,trackIds,eventAtMs=Date.now(),fallbackMinutes=0,options)=>\n atomic416(storage,tx=>joinPublicLikeChangedTracks416Inner(tx,trackIds,eventAtMs,fallbackMinutes,options));');
const entry=one(raw[1],'this.ctx.storage,expectedTrackIds448,now,minutes448);','this.ctx.storage,expectedTrackIds448,now,minutes448,{canonicalIdleCredit448:true});');
writeFileSync(resolve(root,files[0]),core);writeFileSync(resolve(root,files[1]),entry);
console.log('PASS exact historical 416 core and /schedule anchors; trusted server now unchanged; one-minute first-open only');
