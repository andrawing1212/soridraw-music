// Source-only exact 416 overflow writer monotonic slot protection.
// Keep existing CAS, key, digest, inline partition, and normal 8-slot rotation.
import {createHash} from 'node:crypto';
import {patchSerializedRetry448} from './server-448-serialized-retry-composition.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const need=(ok,code)=>{if(!ok)throw Error(code)};
function extract(s,name){
 const anchor='async function '+name+'(';
 need(s.split(anchor).length===2,'416_MANIFEST_FUNCTION_ANCHOR_HOLD');
 const i=s.indexOf(anchor),j=s.indexOf('\n}\n',i)+2;
 need(j>i&&j-i<30000,'416_MANIFEST_FUNCTION_BOUNDARY_HOLD');
 return s.slice(i,j);
}
export function patchOverflowRetry416(bytes){
 const prev=patchSerializedRetry448(bytes);
 need(prev.hash==='9a89b85b4b0df191c0f231fca367a09b43fa8d58a814e420defc84157c91d893','416_MANIFEST_PREVIOUS_HOLD');
 const s=prev.bytes.toString('utf8'),fn=extract(s,'preparePublicLikeManifest416');
 need(fn.includes('etagMatches')&&fn.includes('etagDoesNotMatch')&&fn.includes('prior?.digest')&&fn.includes('prior?.count'),'416_MANIFEST_CAS_SHAPE_HOLD');
 const anchor=/if\s*\(prior\?\.schemaVersion\s*===\s*1\s*&&\s*prior\?\.windowId\s*===\s*windowId/;
 need([...fn.matchAll(new RegExp(anchor.source,'g'))].length===1,'416_MANIFEST_PRIOR_ANCHOR_HOLD');
 const guard=`if(prior?.schemaVersion!==1||!Number.isSafeInteger(prior.deadlineAtMs)||prior.deadlineAtMs<=0||
       typeof prior.windowId!=='string'||!prior.windowId||
       typeof prior.digest!=='string'||!/^[0-9a-f]{64}$/i.test(prior.digest)||
       !Number.isSafeInteger(prior.count)||prior.count<=256)
       throw Error('416_PUBLIC_MANIFEST_PRIOR_INVALID_HOLD');
     if(prior.deadlineAtMs>deadlineAtMs||
        (prior.windowId!==windowId&&Math.floor(prior.deadlineAtMs/60000)===Math.floor(deadlineAtMs/60000)))
       throw Error('416_PUBLIC_MANIFEST_NEWER_OR_SAME_MINUTE_HOLD');
     if(prior.windowId===windowId&&(prior.deadlineAtMs!==deadlineAtMs||prior.digest!==digest||prior.count!==normalized.length))
       throw Error('416_PUBLIC_MANIFEST_IDENTITY_DRIFT_HOLD');
     `;
 const next=fn.replace(anchor,m=>guard+m);
 need(s.split(fn).length===2,'416_MANIFEST_REPLACE_HOLD');
 const out=s.replace(fn,next);
 return {...prev,bytes:Buffer.from(out),hash:hash(out),manifestBefore:fn,manifestAfter:next};
}
export function extractManifestPort416(src,fn){
 // Esbuild preserves the manifest module's contiguous declarations. Refuse
 // to extract a broader module or evaluate any top-level worker entry.
 const at=src.indexOf(fn);
 const anchors=[...src.slice(0,at).matchAll(/^\s*(?:var|let|const) PUBLIC_LIKE_INLINE_MAX_416\s*=/gm)];
 need(at>=0&&anchors.length===1,'416_MANIFEST_PORT_START_HOLD');
 const start=anchors[0].index,span=src.slice(start,at+fn.length);
 need(span.length<20000&&!/\b(?:import|export)\s/.test(span),'416_MANIFEST_PORT_SCOPE_HOLD');
 try{return new Function('__name',span+'\nreturn preparePublicLikeManifest416;')((fn)=>fn);}
 catch(error){
   const name=String(error?.message||'').match(/^([A-Za-z_$][\w$]*) is not defined$/)?.[1];
   if(name)console.log('MANIFEST_PORT_MISSING_IDENTIFIER',name);
   throw error;
 }
}
