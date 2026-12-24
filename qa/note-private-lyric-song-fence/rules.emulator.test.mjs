import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,setDoc,updateDoc,deleteDoc,getDoc} from 'firebase/firestore';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const projectId='demo-soridraw-note-fence';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')throw Error('local emulator only');
const env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:8080,rules:readFileSync(process.argv[2],'utf8')}});
let passed=0;
const check=async(name,fn)=>{await fn();passed++;console.log('PASS',name);};
try{
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  for(const [id,visibility,pending] of [['private','private',null],['public','public',null],['pending','private',{epoch:1}],['legacy',null,null]]){
   await setDoc(doc(db,'favorites',id),{uid:'owner',title:'old',prompt:'old',lyrics:{korean:'old'},lyricGenerationHistoryV1:{},saved:true});
   if(visibility)await setDoc(doc(db,'_musicNoteSongFences',id),{uid:'owner',sourceId:id,visibility,pending,allWritersVerified:true,epoch:1});
  }
  await setDoc(doc(db,'users','admin'),{staffRole:'admin'});
  await setDoc(doc(db,'users','master'),{staffRole:'master'});
  await setDoc(doc(db,'users','legacyadmin'),{role:'admin'});
 });
 const owner=env.authenticatedContext('owner').firestore(),other=env.authenticatedContext('other').firestore(),anon=env.unauthenticatedContext().firestore();
 const favorite=(db,id)=>doc(db,'favorites',id);
 await check('private ordinary title and prompt',()=>assertSucceeds(updateDoc(favorite(owner,'private'),{title:'new',prompt:'new'})));
 await check('private trash and restore',async()=>{await assertSucceeds(updateDoc(favorite(owner,'private'),{trashedAt:1}));await assertSucceeds(updateDoc(favorite(owner,'private'),{trashedAt:null}));});
 await check('color folder sync metadata',()=>assertSucceeds(updateDoc(favorite(owner,'private'),{color:'yellow',folderId:'f',updatedAtMs:3})));
 await check('private legacy manual lyric',()=>assertSucceeds(updateDoc(favorite(owner,'private'),{lyrics:{korean:'manual'}})));
 await check('public legacy manual lyric',()=>assertSucceeds(updateDoc(favorite(owner,'public'),{lyrics:{korean:'manual'}})));
 await check('private history direct update denied',()=>assertFails(updateDoc(favorite(owner,'private'),{lyricGenerationHistoryV1:{ko:{entries:[],selectedId:'x'}}})));
 await check('public history direct update denied',()=>assertFails(updateDoc(favorite(owner,'public'),{lyricGenerationHistoryV1:{ko:{entries:[],selectedId:'x'}}})));
 await check('private origin-id direct update denied (server only)',()=>assertFails(updateDoc(favorite(owner,'private'),{lyricOriginIdsV1:{ko:{ko:'x'}}})));
 await check('public origin-id direct update denied (server only)',()=>assertFails(updateDoc(favorite(owner,'public'),{lyricOriginIdsV1:{ko:{ko:'x'}}})));
 await check('legacy (unprotected) origin-id update stays allowed',()=>assertSucceeds(updateDoc(favorite(owner,'legacy'),{lyricOriginIdsV1:{ko:{ko:'x'}}})));
 await check('pending source edit denied',()=>assertFails(updateDoc(favorite(owner,'pending'),{title:'new'})));
 await check('pending lyric edit denied',()=>assertFails(updateDoc(favorite(owner,'pending'),{lyrics:{korean:'new'}})));
 await check('pending unrelated metadata allowed',()=>assertSucceeds(updateDoc(favorite(owner,'pending'),{color:'yellow'})));
 await check('other user edit denied',()=>assertFails(updateDoc(favorite(other,'private'),{title:'bad'})));
 await check('anonymous read denied',()=>assertFails(getDoc(favorite(anon,'private'))));
 await check('gate write denied',()=>assertFails(updateDoc(doc(owner,'_musicNoteSongFences','private'),{visibility:'public'})));
 await check('gate read denied',()=>assertFails(getDoc(doc(owner,'_musicNoteSongFences','private'))));
 for(const uid of ['admin','master','legacyadmin'])await check(uid+' ordinary edit',()=>assertSucceeds(updateDoc(favorite(env.authenticatedContext(uid).firestore(),'private'),{title:uid})));
 await check('public delete blocked pending unpublish',()=>assertFails(deleteDoc(favorite(owner,'public'))));
 await check('pending delete blocked',()=>assertFails(deleteDoc(favorite(owner,'pending'))));
 await check('private physical delete',()=>assertSucceeds(deleteDoc(favorite(owner,'private'))));
 await check('protected ID recreation denied',()=>assertFails(setDoc(favorite(owner,'private'),{uid:'owner',lyrics:{korean:'new'}})));
 await check('legacy delete',()=>assertSucceeds(deleteDoc(favorite(owner,'legacy'))));
 assert.equal(passed,25);console.log('EMULATOR_RULES_PASS='+passed);
}finally{await env.cleanup();}
