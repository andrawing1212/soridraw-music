// Source-only checkpoint guard candidate; historical archive pin 83d594aff768a27863f717857d2780357ff27cef.
// No D1 operations or new storage keys; existing common save transaction reads current metadata and, on repeat saves, existing chunks.
// Not a D1/DO crash-gap solution or deployed module. Active byte integration required.
export async function assertCommonCheckpointSave448(tx,key,incoming,readCheckpoint){
 const raw=await tx.get(key);
 const kind='common-public-like-plan-448';
 if(!raw){
   if(incoming?.kind===kind&&(incoming.canonicalApplied448!==undefined||incoming.callbackIdentity448!==undefined||incoming.published===true||incoming.catalogAcceptedThrough!==undefined))throw Error('448_SAVE_ORPHAN_METADATA_HOLD');
   return;
 }
 if(raw.windowId!==incoming.windowId||raw.kind!==incoming.kind)throw Error('448_SAVE_WINDOW_KIND_HOLD');
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const special=new Set(['rowChunks','claim','catalogRequired103']);
 for(const k of new Set([...Object.keys(raw),...Object.keys(incoming)])){
   if(!special.has(k)&&!same(raw[k],incoming[k]))throw Error('448_SAVE_STALE_METADATA_HOLD_'+k);
 }
 if(!same(raw.catalogRequired103,incoming.catalogRequired103)&&incoming.catalogRequired103!==true)throw Error('448_SAVE_CATALOG_DUTY_HOLD');
 const stored=await readCheckpoint(tx);
 if(!stored||!Array.isArray(stored.claim?.rows)||!Array.isArray(incoming.claim?.rows)||!same(stored.claim,incoming.claim))throw Error('448_SAVE_PLAN_DRIFT_HOLD');
}
export function patchCommonCheckpointSave448(source){
 const anchor="export const savePublicLikeCheckpoint416=(storage,checkpoint)=>atomic416(storage,async tx=>{\n const current=await tx.get(PUBLIC_LIKE_WINDOW_KEY_416);\n if(current?.windowId!==checkpoint.windowId||current.sealed!==true)\n   throw Error('416_PUBLIC_CHECKPOINT_WINDOW_LOST');";
 if(source.split(anchor).length!==2)throw Error('448_SAVE_SOURCE_ANCHOR_HOLD');
 return source.replace(anchor,assertCommonCheckpointSave448.toString()+'\n'+anchor+"\n if(checkpoint.kind==='common-public-like-plan-448')await assertCommonCheckpointSave448(tx,PUBLIC_LIKE_RELEASE_KEY_416,checkpoint,readPublicLikeCheckpoint416);");
}
export async function verifyCommonCheckpointSave448(source){
 const src=patchCommonCheckpointSave448(source);
 const start=src.indexOf("export async function readPublicLikeCheckpoint416(");
 const end=src.indexOf("export const markPublicLikePublished416=",start);
 if(start<0||end<0)throw Error('448_SAVE_TEST_BOUNDARY_HOLD');
 const section=src.slice(start,end).replaceAll("export ","");
 const make=new Function("atomic416","PUBLIC_LIKE_WINDOW_KEY_416","PUBLIC_LIKE_RELEASE_KEY_416",section+"\nreturn {save:savePublicLikeCheckpoint416,read:readPublicLikeCheckpoint416};");
 const key="stage416/public/release",win="stage416/public/current";
 const funcs=make((storage,fn)=>storage.transaction(fn),win,key);
 const cp={schemaVersion:1,kind:"common-public-like-plan-448",windowId:"synthetic-window",retryFenceVersion448:1,published:false,publicTrackCount:0,receiptStatus:"PENDING",requestedTrackCount:101,claim:{rows:Array.from({length:101},(_,i)=>({trackId:"synthetic-"+i,targetLikeCount:i}))}};
 const copy=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
 let m=new Map([[win,{windowId:cp.windowId,sealed:true}]]),writes=0,reads=0;
 const storage={transaction:async fn=>fn(storage),get:async k=>{reads++;return copy(m.get(k))},put:async entries=>{writes++;for(const [k,v] of Object.entries(entries))m.set(k,copy(v))}};
 const assert=(v,msg)=>{if(!v)throw Error(msg)};
 const results=[];
 async function rejected(v,code){const w=writes;let err;try{await funcs.save(storage,v)}catch(e){err=e.message}assert(err?.includes(code),"EXPECTED "+code+" ACTUAL "+err);assert(writes===w,"UNEXPECTED_WRITE")}
 await funcs.save(storage,cp);assert(writes===1&&m.get(key).rowChunks===2&&m.get(key+"/1").length===1,"INITIAL");results.push("INITIAL_101_ROWS_2_CHUNKS_PASS");
 await funcs.save(storage,{...cp,catalogRequired103:true});assert(writes===2&&m.get(key).catalogRequired103===true,"CATALOG_PROMOTION");results.push("VALID_CATALOG_DUTY_PROMOTION_PASS");
 const meta=m.get(key);meta.canonicalApplied448={schemaVersion:1,windowId:cp.windowId,digest:"synthetic-digest"};meta.callbackIdentity448={schemaVersion:1,windowId:cp.windowId,count:101};meta.catalogAcceptedThrough=6;meta.futureField={marker:1};
 await rejected(cp,"STALE_METADATA_HOLD");results.push("STALE_RECEIPT_SAVE_ZERO_WRITE_PASS");
 let current=await funcs.read(storage);let stale=copy(current);delete stale.callbackIdentity448;await rejected(stale,"STALE_METADATA_HOLD_callbackIdentity448");results.push("STALE_CALLBACK_IDENTITY_ZERO_WRITE_PASS");
 stale=copy(current);stale.catalogAcceptedThrough=0;await rejected(stale,"STALE_METADATA_HOLD_catalogAcceptedThrough");results.push("CATALOG_PROGRESS_REGRESSION_ZERO_WRITE_PASS");
 stale=copy(current);delete stale.catalogRequired103;await rejected(stale,"CATALOG_DUTY_HOLD");results.push("CATALOG_DUTY_REMOVAL_ZERO_WRITE_PASS");
 stale=copy(current);delete stale.futureField;await rejected(stale,"STALE_METADATA_HOLD_futureField");results.push("UNKNOWN_METADATA_LOSS_ZERO_WRITE_PASS");
 stale=copy(current);stale.claim.rows[100].targetLikeCount=99;await rejected(stale,"PLAN_DRIFT_HOLD");results.push("CHUNK_PLAN_DRIFT_ZERO_WRITE_PASS");
 await funcs.save(storage,current);assert(writes===3&&m.get(key).canonicalApplied448.digest==="synthetic-digest"&&m.get(key+"/1")[0].targetLikeCount===100,"CURRENT_SAVE");results.push("CURRENT_CHECKPOINT_SAVE_PRESERVES_METADATA_PASS");
 const newer=await funcs.read(storage);m.get(key).published=true;await rejected(newer,"STALE_METADATA_HOLD_published");results.push("PUBLISHED_ROLLBACK_ZERO_WRITE_PASS");
 m.delete(key+"/1");await rejected(await (async()=>{const c=copy(newer);c.published=true;return c})(),"416_PUBLIC_CHECKPOINT_INCOMPLETE");results.push("MISSING_CHUNK_ZERO_WRITE_PASS");
 return {results,writes,reads};
}
