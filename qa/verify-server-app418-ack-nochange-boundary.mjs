// APP418 P0: distinguish intake acceptance, net-zero canonical count and
// publication omission. Immutable source GET + synthetic ports only.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers/workers/';
const token=process.env.CLOUDFLARE_API_TOKEN;assert(token,'AUTH_HOLD');
const targets=[['preview','soridraw-explore-preview','8e3295fe-a71d-4896-b1ae-d19d329da232','preview-entry.mjs','0aa1931f59e7a7182d2b3ed49f546e00172cdad2c0213361c32b013bd366331f'],['production','soridraw-explore-api','aa4468a9-c7e2-42bd-b557-c7864f71ad62','production-main.mjs','1d2030c568778638f107098fb22091b6b8568707c93bce40e7c7b7f1f384b61f']];
const sha=x=>createHash('sha256').update(x).digest('hex');
const T=1800000000000,route='/v1/likes/batch',windowId='11111111-1111-4111-8111-111111111111';
for(const [environment,name,id,moduleName,digest] of targets){
 const response=await fetch(root+name+'/versions/'+id+'?include=modules',{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(30000)});
 const result=await response.json();assert(response.ok&&result.success===true,'IMMUTABLE_READ_HOLD');
 const bytes=Buffer.from(result.result.modules.find(m=>m.name===moduleName)?.content_base64||'','base64');assert.equal(sha(bytes),digest,'CORE_HOLD');
 const src=bytes.toString('utf8');
 function exact(name,optional=false){
   const anchor='async function '+name+'(',i=src.indexOf(anchor);
   if(i<0&&optional)return null;
   const j=src.indexOf('\n}\n',i)+2;
   assert(i>=0&&j>i&&j-i<35000&&src.split(anchor).length===2,'FUNCTION_BOUNDARY_HOLD_'+name);
   return src.slice(i,j);
 }
 const handler=exact('handleLikeBatch034'),attach=exact('attachPublicLikeAcceptedAt193',true);
 const shape={
   environment,queued:/canonicalD1\s*:\s*["']queued["']/.test(handler),
   likeCountFields:[...new Set([...handler.matchAll(/\b(likeCount|publicSignalAcceptedAt|publicCountDeferred|publicDeferred|canonicalD1|expectedRevision|operationId|status|queued)\s*:/g)].map(m=>m[1]))].sort(),
   enqueues:handler.includes('enqueueExploreLikeBatch035('),
   attachPresent:Boolean(attach),attachCallsites:attach?[...src.matchAll(/\battachPublicLikeAcceptedAt193\s*\(/g)].length-1:0,
   handlerHasClock:handler.includes('publicSignalAcceptedAt'),
   clockSources:[...new Set([...src.matchAll(/\bpublicSignalAcceptedAt\s*:\s*(?:Math\.max|Date\.now|[A-Za-z_$][\w$]*)/g)].map(m=>m[0]))].slice(0,8)
 };
 console.log('APP418_ACK_SOURCE',JSON.stringify(shape));
 assert(shape.queued&&shape.enqueues,'QUEUED_INTAKE_HOLD');
 if(attach){
   const wrap=new Function('EXPLORE_LIKE_BATCH_ROUTE_103','return ('+attach+')')(route);
   const body={ok:true,data:{canonicalD1:'queued',queued:true,results:[{trackId:'synthetic-a',liked:true,likeCount:2,operationId:'synthetic-op'}]}};
   const original=new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json','Content-Length':'123'}});
   const req=new Request('https://synthetic.invalid'+route,{method:'POST'});
   const out=await wrap(req,original,T),parsed=await out.json();
   assert.equal(parsed.data.publicSignalAcceptedAt,T);
   assert.equal(parsed.data.canonicalD1,'queued');assert.deepEqual(parsed.data.results,body.data.results);
   console.log('APP418_QUEUED_CLOCK_IS_NOT_SETTLEMENT_PASS',environment);
 }
 const release=exact('releaseDueCommonPublicLikeWindow448',true);
 if(!release){console.log('APP418_RELEASE_NOT_LOCAL',environment);continue}
 // No-change path must not create new D1/R2 writes or a public signal.
 // A stale derived object is not repaired by this branch.
 const make=new Function('ports','const {readPublicLikeReleaseState416,clearPublicLikeReleaseStorage416,planPublicLikeCountsFromMembership448,applyPublicLikeCountPlan448,materializePublicLikeProjection416,sendPublicLikeRelease416}=ports;return ('+release+');');
 for(const [label,membership,stats,derived] of [['net-zero',2,2,2],['derived-stale',3,3,2]]){
   let cleared=0,applied=0,projected=0,callbacks=0,reads=0;
   const run=make({
    readPublicLikeReleaseState416:async()=>({exists:true,due:true,blockedUnacked:false,window:{windowId,deadlineAtMs:T},trackIds:['synthetic-a'],releaseToken:'stage416-public-'+windowId,checkpoint:null}),
    clearPublicLikeReleaseStorage416:async()=>{cleared++;return {cleared:true}},
    planPublicLikeCountsFromMembership448:async()=>{reads++;assert.equal(membership,stats);return {changedRows:[],requestedTracks:1,d1ReadQueries:1}},
    applyPublicLikeCountPlan448:async()=>{applied++;throw Error('UNEXPECTED_APPLY')},
    materializePublicLikeProjection416:async()=>{projected++;throw Error('UNEXPECTED_PROJECTION')},
    sendPublicLikeRelease416:async()=>{callbacks++;throw Error('UNEXPECTED_CALLBACK')}
   });
   const out=await run({db:{},r2:{},storage:{},nowMs:T,releaseEndpoint:'synthetic',releaseSecret:'synthetic'});
   assert.equal(out.status,'NO_CHANGE');assert.equal(cleared,1);assert.equal(reads,1);
   assert.equal(applied,0);assert.equal(projected,0);assert.equal(callbacks,0);assert.equal(out.d1Writes,0);assert.equal(out.r2Writes,0);
   console.log('APP418_NO_CHANGE_BOUNDARY',JSON.stringify({environment,label,membership,stats,derived,cleared,applied,projected,callbacks,reads,status:out.status}));
 }
}
console.log('SCOPE: pinned immutable code, synthetic queued ACK and zero-change coordinator; no current incident track or live request, no mutation or deployment');
