import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {patchProjectionCasFresh416} from './server-app418-projection-cas-freshness.mjs';
const token=process.env.CLOUDFLARE_API_TOKEN;assert(token,'AUTH_HOLD');
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers/workers/';
const targets=[['preview','soridraw-explore-preview','8e3295fe-a71d-4896-b1ae-d19d329da232','preview-entry.mjs'],['production','soridraw-explore-api','aa4468a9-c7e2-42bd-b557-c7864f71ad62','production-main.mjs']];
for(const [environment,worker,id,moduleName] of targets){
 const response=await fetch(root+worker+'/versions/'+id+'?include=modules',{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(30000)});
 const result=await response.json();assert(response.ok&&result.success===true,'IMMUTABLE_READ_HOLD');
 const bytes=Buffer.from(result.result.modules.find(m=>m.name===moduleName)?.content_base64||'','base64');
 const candidate=patchProjectionCasFresh416(bytes,environment);
 const dir=mkdtempSync(join(tmpdir(),'projection-cas-'));
 try{const p=join(dir,'candidate.mjs');writeFileSync(p,candidate.bytes,{mode:0o600});execFileSync(process.execPath,['--check',p],{stdio:'pipe'})}finally{rmSync(dir,{recursive:true,force:true})}
 console.log('APP418_CAS_COMPOSITION',JSON.stringify({environment,hash:candidate.hash}));
 const parseNames=[...new Set([...candidate.before.matchAll(/await\s+([A-Za-z_$][\w$]*)\s*\(object\s*,/g)].map(m=>m[1]))];
 assert.equal(parseNames.length,1,'416_CAS_PARSE_BOUNDARY_HOLD');
 const make=source=>new Function(parseNames[0],'return ('+source+')')(async obj=>JSON.parse(await obj.text()));
 const before=make(candidate.before),after=make(candidate.after);
 const card={id:'synthetic-a',ownerUid:'synthetic-owner',likeCount:1,stats:{likeCount:1,playCount:11}};
 function mock({collision=false,initial=1}={}){
  let data={card:{...card,likeCount:initial,stats:{...card.stats,likeCount:initial}}},etag=1,reads=0,writes=0,attempts=0,clash=collision;
  return {r2:{async get(){reads++;const snapshot=JSON.stringify(data);return {etag:'e'+etag,text:async()=>snapshot,customMetadata:{keep:'yes'}}},
    async put(key,body,opts){attempts++;assert.equal(key,'synthetic-card');assert(opts.onlyIf?.etagMatches);
      if(clash){clash=false;data={card:{...card,likeCount:3,stats:{...card.stats,likeCount:3}}};etag++;return null}
      if(opts.onlyIf.etagMatches!=='e'+etag)return null;
      data=JSON.parse(body);etag++;writes++;return {etag:'e'+etag};
    }},state:()=>({data,reads,writes,attempts})};
 }
 const mutate=count=>bundle=>bundle.card.likeCount===count&&bundle.card.stats.likeCount===count?null:{...bundle,card:{...bundle.card,likeCount:count,stats:{...bundle.card.stats,likeCount:count}}};
 const old=mock({collision:true});
 await before(old.r2,'synthetic-card',mutate(2),'416_PUBLIC_CARD');
 assert.equal(old.state().data.card.likeCount,2);assert.equal(old.state().reads,2);assert.equal(old.state().writes,1);
 console.log('APP418_STALE_MAP_OVERWRITE_REPRODUCED',environment);
 const fenced=mock({collision:true});
 await assert.rejects(after(fenced.r2,'synthetic-card',mutate(2),'416_PUBLIC_CARD'),/416_PUBLIC_CARD_CAS_EXHAUSTED/);
 assert.equal(fenced.state().data.card.likeCount,3);assert.equal(fenced.state().reads,1);assert.equal(fenced.state().writes,0);
 await after(fenced.r2,'synthetic-card',mutate(3),'416_PUBLIC_CARD');
 assert.equal(fenced.state().data.card.likeCount,3);assert.equal(fenced.state().writes,0);
 console.log('APP418_COLLISION_HOLD_FRESH_MAP_NOOP_PASS',environment);
 const normal=mock();const normalResult=await after(normal.r2,'synthetic-card',mutate(2),'416_PUBLIC_CARD');
 assert.equal(normal.state().data.card.likeCount,2);assert.equal(normal.state().data.card.stats.playCount,11);
 assert.equal(normal.state().reads,1);assert.equal(normal.state().writes,1);assert.equal(normalResult.writes,1);
 console.log('APP418_NORMAL_CAS_COST_UNCHANGED_PASS',environment);
 const noop=mock({initial:2});await after(noop.r2,'synthetic-card',mutate(2),'416_PUBLIC_CARD');
 assert.equal(noop.state().reads,1);assert.equal(noop.state().writes,0);
 console.log('APP418_NOOP_CAS_COST_UNCHANGED_PASS',environment);
}
console.log('SCOPE: exact immutable CAS helper and synthetic storage/mutator only; no incident root attribution, no global writer fence or live repair');
