// QA-only direct publisher/RTDB check using an EXISTING local gcloud login.
// No Functions deploy, IAM change, production access, or new resource.
// Requires Node 22+ and existing authorized gcloud CLI. Never print tokens.
import assert from 'node:assert/strict';
import {execSync} from 'node:child_process';
import {createHmac,randomUUID,randomBytes} from 'node:crypto';
import {publishPublicLikeRelease416} from '../functions/src/exploreLikePublicRelease416.ts';
import {publishPublicationRelease431} from '../functions/src/explorePublicationRelease431.ts';
const project='soridraw-app',number='1083981050742',instance='soridraw-qa-sg';
const origin='https://soridraw-qa-sg.asia-southeast1.firebasedatabase.app';
const fixedCommands=new Set(['gcloud config get-value project','gcloud projects describe soridraw-app --format=json','gcloud auth print-access-token']);
const cli=command=>{assert(fixedCommands.has(command));return execSync(command,{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','ignore']}).trim();};
assert.equal(cli('gcloud config get-value project'),project,'ACTIVE_PROJECT_NOT_QA');
const metadata=JSON.parse(cli('gcloud projects describe soridraw-app --format=json'));
assert.equal(metadata.projectId,project);assert.equal(String(metadata.projectNumber),number);
const token=cli('gcloud auth print-access-token');assert(token.length>30,'QA_ACCESS_TOKEN');
const auth={Authorization:'Bearer '+token};
const managementAuth={...auth,'x-goog-user-project':project};
const instanceResponse=await fetch('https://firebasedatabase.googleapis.com/v1beta/projects/'+number+'/locations/asia-southeast1/instances/'+instance,{headers:managementAuth,redirect:'error',signal:AbortSignal.timeout(15000)});
if(!instanceResponse.ok){
 const err=await instanceResponse.json().catch(()=>({}));
 const detail=err?.error?.details?.find(x=>x['@type']==='type.googleapis.com/google.rpc.ErrorInfo');
 throw Error('QA_RTDB_METADATA_HTTP_'+instanceResponse.status+' STATUS='+String(err?.error?.status??'UNKNOWN')+' REASON='+String(detail?.reason??'UNKNOWN')+' CONSUMER='+String(detail?.metadata?.consumer??'UNKNOWN'));
}
const inst=await instanceResponse.json();
assert.equal(inst.name,'projects/'+number+'/locations/asia-southeast1/instances/'+instance);
assert.equal(String(inst.databaseUrl).replace(/\/$/,''),origin,'QA_DATABASE_URL');
const run=randomUUID(),root='app511Qa/'+run,uid='qa-app511-'+run,track='music_note_'+uid+'_track';
const paths={marker:root+'/likeMarker',like:root+'/likeSignal',feed:root+'/publicationFeed',profile:root+'/publicationProfiles/'+uid};
const allow=new Set([root,...Object.values(paths)]);let calls=0,writes=0,reads=0,owned=false,passed=false,cleaned=false;
const hold=(v,m)=>{if(!v)throw Error(m);};
async function req(path,method='GET',value,etag){
 hold(allow.has(path)&&++calls<=40,'RTDB_SCOPE_BUDGET');
 hold(method==='GET'||(owned&&method==='PUT'&&path!==root)||(owned&&method==='DELETE'&&path===root),'RTDB_MUTATION_SCOPE');
 if(method==='GET')reads++;else {hold(++writes<=10,'RTDB_WRITE_BUDGET');hold(typeof etag==='string'&&etag.length>0,'ETAG_REQUIRED');}
 const raw=method==='PUT'?JSON.stringify(value):undefined;
 if(raw!==undefined)hold(raw.length<4096,'RTDB_BYTES');
 const res=await fetch(origin+'/'+path+'.json',{method,headers:{...auth,...(method==='GET'?{'X-Firebase-ETag':'true'}:{'If-Match':etag}),...(raw!==undefined?{'Content-Type':'application/json'}:{})},...(raw!==undefined?{body:raw}:{}),redirect:'error',signal:AbortSignal.timeout(15000)});
 hold(res.ok,'RTDB_'+method+'_HTTP_'+res.status);
 const data=await res.json(),tag=res.headers.get('etag');
 if(method==='GET')hold(typeof tag==='string'&&tag.length>0,'RTDB_ETAG_MISSING');
 return {data,etag:tag};
}
const snap=value=>({val:()=>structuredClone(value)});
// Firebase REST conditional requests implement the transaction boundary.
// One attempt only: concurrent changes produce HOLD instead of blind writes.
const db={ref(path){hold(allow.has(path)&&path!==root,'REF_SCOPE');return {async transaction(update){const old=await req(path);const next=update(structuredClone(old.data));if(next===undefined)return {committed:false,snapshot:snap(old.data)};const result=await req(path,'PUT',next,old.etag);return {committed:true,snapshot:snap(result.data)};}};}};
const secret=randomBytes(32).toString('hex'),sign=raw=>createHmac('sha256',secret).update(raw,'utf8').digest('hex');
try{
 const absent=await req(root);hold(absent.data===null,'RUN_PREFIX_OCCUPIED');owned=true;
 const now=Date.now(),windowId=randomUUID();
 const raw=JSON.stringify({windowId,releaseToken:'stage416-public-'+windowId,deadlineAtMs:now-10,signedAtMs:now,rows:[{trackId:track,ownerUid:uid}]});
 const like=await publishPublicLikeRelease416(db,raw,sign(raw),secret,now,paths.marker,paths.like);
 hold(like.status==='PUBLISHED'&&like.signalChanged===true&&like.count===1,'LIKE_PUBLISH');
 let before=writes;
 const again=await publishPublicLikeRelease416(db,raw,sign(raw),secret,now,paths.marker,paths.like);
 hold(again.status==='DUPLICATE'&&again.signalChanged===false&&writes===before,'LIKE_DUPLICATE');
 const marker=await req(paths.marker),signal=await req(paths.like);
 hold(marker.data?.status==='PUBLISHED'&&marker.data.windowId===windowId&&signal.data?.rows?.[0]?.trackId===track&&signal.data.settledAfterProjection416===true,'LIKE_READBACK');
 const claim=JSON.stringify({schemaVersion:1,trackId:track,ownerUid:uid,status:'public',stateUpdatedAt:now,signedAtMs:now});
 const publication=await publishPublicationRelease431(db,claim,sign(claim),secret,now,paths.feed,root+'/publicationProfiles');
 hold(publication.status==='PUBLISHED'&&publication.signalChanged===true,'PUBLICATION_PUBLISH');
 before=writes;
 const repeat=await publishPublicationRelease431(db,claim,sign(claim),secret,now,paths.feed,root+'/publicationProfiles');
 hold(repeat.status==='DUPLICATE'&&repeat.signalChanged===false&&writes===before,'PUBLICATION_DUPLICATE');
 const feed=await req(paths.feed),profile=await req(paths.profile);
 for(const x of [feed,profile])hold(x.data?.rows?.[0]?.trackId===track&&x.data.rows[0].ownerUid===uid&&x.data.rows[0].status==='public','PUBLICATION_READBACK');
 passed=true;console.log('APP511_REAL_QA_RTDB_PUBLISHERS=PASS; LIKE_AND_PUBLICATION; REPLAY_WRITES=0; HTTPS_FUNCTION_NOT_DEPLOYED');
}finally{
 if(owned){
  const current=await req(root);
  if(current.data!==null){
   hold(Object.keys(current.data).every(k=>['likeMarker','likeSignal','publicationFeed','publicationProfiles'].includes(k)),'CLEANUP_FOREIGN_CHILD');
   hold(Object.keys(current.data.publicationProfiles??{}).every(k=>k===uid),'CLEANUP_FOREIGN_PROFILE');
   await req(root,'DELETE',undefined,current.etag);
  }
  cleaned=(await req(root)).data===null;
 }
 console.log(JSON.stringify({status:'APP511_FIREBASE_FINAL',passed,cleaned,calls,reads,writes,newResources:0,productionMutations:0,functionsDeployed:0}));
 if(!passed||!cleaned)process.exitCode=2;
}
