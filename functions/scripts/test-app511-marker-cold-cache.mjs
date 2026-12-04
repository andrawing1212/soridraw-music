// Regression only: actual pinned Firebase Admin SDK, local RTDB emulator.
// No cloud credentials, no live Firebase project.
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getDatabase} from 'firebase-admin/database';
import {publishPublicLikeRelease416} from '../src/exploreLikePublicRelease416.ts';
assert.equal(process.env.FIREBASE_DATABASE_EMULATOR_HOST,'127.0.0.1:9000');
const projectId='demo-app511-marker',databaseURL='https://'+projectId+'.firebaseio.com';
const apps=[];
function client(){const app=initializeApp({projectId,databaseURL},'qa-'+randomUUID());apps.push(app);return getDatabase(app);}
const control=client(),secret='qa-emulator-only-secret-416-not-used-in-cloud';
const root='app511MarkerRegression/'+randomUUID();
const now=Date.now();
let cases=0;
const same=(a,b)=>assert.deepEqual(a,b);
async function test(label,scenario){
 const base=root+'/'+label,marker=base+'/marker',signal=base+'/signal';
 const run=randomUUID(),track='synthetic-'+run,uid='synthetic-owner';
 const raw=JSON.stringify({windowId:run,releaseToken:'stage416-public-'+run,deadlineAtMs:now-1000,signedAtMs:now,rows:[{trackId:track,ownerUid:uid}]});
 const signature=createHmac('sha256',secret).update(raw).digest('hex');
 const reserveDb=client(),coldDb=client(),finishRef=coldDb.ref(marker);
 let markerTx=0,reads=0,offs=0,commits=0,firstCompletionInput='UNSET',active=0;
 let savedForeign=null;
 const markerPort={
  async transaction(fn,...args){
   markerTx++;
   const completing=markerTx>1;
   const ref=completing?finishRef:reserveDb.ref(marker);
   let first=true;
   const result=await ref.transaction(value=>{
    if(completing&&markerTx===2&&first){firstCompletionInput=value;first=false;}
    return fn(value);
   },...args);
   if(result.committed)commits++;
   return result;
  },
  on(event,fn,cancel){reads++;active++;return finishRef.on(event,fn,cancel);},
  off(event,fn){offs++;active--;return finishRef.off(event,fn);}
 };
 const port={ref(path){
  if(path===marker)return markerPort;
  assert.equal(path,signal);
  return {async transaction(fn,...args){
   const result=await reserveDb.ref(signal).transaction(fn,...args);
   if(result.committed)commits++;
   if(scenario==='missing')await control.ref(marker).remove();
   if(scenario==='foreign'){const p=(await control.ref(marker).get()).val();savedForeign={...p,digest:'f'.repeat(64)};await control.ref(marker).set(savedForeign);}
   return result;
  }};
 }};
 if(scenario==='missing'||scenario==='foreign'){
  await assert.rejects(publishPublicLikeRelease416(port,raw,signature,secret,now,marker,signal),/416_PUBLIC_RELEASE_MARKER_LOST/);
  same((await control.ref(marker).get()).val(),scenario==='missing'?null:savedForeign);
  assert.equal(commits,2,'completion must not write missing or foreign marker');
 }else{
  const result=await publishPublicLikeRelease416(port,raw,signature,secret,now,marker,signal);
  assert.equal(result.status,'PUBLISHED');assert.equal(result.signalChanged,true);
  const m=(await control.ref(marker).get()).val(),s=(await control.ref(signal).get()).val();
  assert.equal(m.status,'PUBLISHED');assert.equal(m.windowId,run);assert.equal(s.rows[0].trackId,track);assert.equal(commits,3);
  // A new cold client must deduplicate without changing either stored value.
  const repeat=await publishPublicLikeRelease416(client(),raw,signature,secret,now+1,marker,signal);
  assert.equal(repeat.status,'DUPLICATE');assert.equal(repeat.signalChanged,false);
  same((await control.ref(marker).get()).val(),m);same((await control.ref(signal).get()).val(),s);
 }
 assert.equal(firstCompletionInput,null,'actual SDK cold-cache first callback must be null');
 assert.equal(reads,1);assert.equal(offs,1);assert.equal(active,0);
 cases++;console.log('APP511_416_EMULATOR_CASE='+JSON.stringify({label,firstCompletionInput,commits,reads,offs}));
}
try{
 await test('cold-recovery','normal');
 await test('missing-marker','missing');
 await test('foreign-marker','foreign');
 console.log('APP511_416_ACTUAL_ADMIN_SDK_EMULATOR=PASS; CASES='+cases+'; CLOUD_REQUESTS=0; DEPLOYMENTS=0');
}finally{
 await control.ref(root).remove();
 await Promise.all(apps.map(a=>deleteApp(a)));
}
