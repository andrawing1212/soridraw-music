// Source-only public projection CAS fence. A fresh R2 ETag is not a fresh
// D1 count. On collision, return failure to the existing durable release
// checkpoint; never retry with the same closed-over canonical map.
import {createHash} from 'node:crypto';
const sha=x=>createHash('sha256').update(x).digest('hex');
const bases={preview:'0aa1931f59e7a7182d2b3ed49f546e00172cdad2c0213361c32b013bd366331f',production:'1d2030c568778638f107098fb22091b6b8568707c93bce40e7c7b7f1f384b61f'};
function exact(src,name){
 const anchor='async function '+name+'(',i=src.indexOf(anchor),j=src.indexOf('\n}\n',i)+2;
 if(i<0||j<=i||j-i>15000||src.split(anchor).length!==2)throw Error('416_CAS_BOUNDARY_HOLD_'+name);
 return src.slice(i,j);
}
export function patchProjectionCasFresh416(bytes,environment){
 if(sha(bytes)!==bases[environment])throw Error('416_CAS_BASE_HOLD');
 const src=Buffer.from(bytes).toString('utf8');
 const before=exact(src,'casJson416');
 const limit=/for\s*\(\s*let\s+attempt\s*=\s*0\s*;\s*attempt\s*<\s*8\s*;\s*attempt\+\+\s*\)/g;
 const shape={environment,limitMatches:[...before.matchAll(limit)].length,conditional:before.includes('etagMatches'),exhaustion:before.includes('_CAS_EXHAUSTED'),callers:[...src.matchAll(/\bcasJson416\s*\(/g)].length-1};
 console.log('APP418_CAS_SHAPE',JSON.stringify(shape));
 if(shape.limitMatches!==1||!shape.conditional||!shape.exhaustion||shape.callers!==3)throw Error('416_CAS_SHAPE_HOLD');
 const after=before.replace(limit,'for(let attempt=0;attempt<1;attempt++)');
 const output=src.replace(before,()=>after);
 return {bytes:Buffer.from(output),hash:sha(output),before,after,callers:shape.callers,card:exact(src,'patchExactPublicCards416')};
}
