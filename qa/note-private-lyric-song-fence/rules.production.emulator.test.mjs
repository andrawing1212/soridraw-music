// LOCAL EMULATOR ONLY (demo project ids). Proves the activation needs no Rules deploy:
//  A) production firestore.rules (unchanged) keeps every APP433 Music Note / Studio
//     write working on songs that HAVE a lazily created _musicNoteSongFences gate,
//     and the gate collection is closed to every client (default deny).
//  B) contrast: merging qa/.../firestore.isolated.rules would break APP433 Studio
//     heart re-save (history change) and re-heart (recreate) on gated songs.
// Run: firebase emulators:exec --only firestore --project demo-soridraw-prod-rules \
//        "node qa/note-private-lyric-song-fence/rules.production.emulator.test.mjs"
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,setDoc,updateDoc,deleteDoc,getDoc,addDoc,collection,getDocs,query,where,serverTimestamp} from 'firebase/firestore';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')throw Error('local emulator only');
const rulesPath=process.argv[2]||new URL('../../firestore.rules',import.meta.url);
const isolatedPath=process.argv[3]||new URL('./firestore.isolated.rules',import.meta.url);
const history={ko:{entries:[{id:'v1',text:'old'}],selectedId:'v1'}};
const studioPayload=(over={})=>({uid:'owner',soridrawSongId:'sd_1',recentSongSyncKey:'k1',title:'Song',koreanTitle:'',englishTitle:'',genre:'ballad',
  lyrics:{korean:'studio'},lyricGenerationHistoryV1:{ko:{entries:[{id:'v1',text:'old'},{id:'v2',text:'studio'}],selectedId:'v2'}},prompt:'p',
  appliedKeywords:{genre:'ballad'},isLocked:false,hidden:false,favoriteHidden:false,favoriteRemoved:false,favoriteRemovedAt:null,unlikedAt:null,
  unsavedAt:null,deletedAt:null,trashedAt:null,saved:true,createdAtMs:1,updatedAtMs:2,createdAt:serverTimestamp(),favoriteKey:'fk',searchTokens:['song'],...over});
const gate=id=>({uid:'owner',sourceId:id,visibility:'private',pending:null,epoch:1,allWritersVerified:false,admission:'explore-d1-read-v1',lastLyric:{operationId:'op'}});

async function seed(env){
  await env.withSecurityRulesDisabled(async c=>{
    const db=c.firestore();
    for(const id of ['gated','plain','rs_owner_k1']){
      await setDoc(doc(db,'favorites',id),{uid:'owner',title:'old',prompt:'old',lyrics:{korean:'old'},lyricGenerationHistoryV1:history,saved:true,updatedAtMs:1});
      if(id!=='plain')await setDoc(doc(db,'_musicNoteSongFences',id),gate(id));
    }
    await setDoc(doc(db,'users','admin'),{staffRole:'admin'});
    await setDoc(doc(db,'users','master'),{staffRole:'master'});
    await setDoc(doc(db,'users','legacyadmin'),{role:'admin'});
  });
}

let passed=0;
const check=async(name,fn)=>{await fn();passed++;console.log('PASS',name);};

// A) production rules
const prod=await initializeTestEnvironment({projectId:'demo-soridraw-prod-rules',firestore:{host:'127.0.0.1',port:8080,rules:readFileSync(rulesPath,'utf8')}});
try{
  await seed(prod);
  const owner=prod.authenticatedContext('owner').firestore(),other=prod.authenticatedContext('other').firestore(),anon=prod.unauthenticatedContext().firestore();
  const fav=(db,id)=>doc(db,'favorites',id);
  for(const id of ['gated','plain']){
    await check(id+': owner read',()=>assertSucceeds(getDoc(fav(owner,id))));
    await check(id+': Music Note title/prompt edit',()=>assertSucceeds(updateDoc(fav(owner,id),{title:'new',prompt:'new',updatedAtMs:3})));
    await check(id+': manual lyric edit',()=>assertSucceeds(updateDoc(fav(owner,id),{lyrics:{korean:'manual'},updatedAtMs:4})));
    await check(id+': OFF-path lyric + history transaction write',()=>assertSucceeds(updateDoc(fav(owner,id),{lyrics:{korean:'ai'},lyricGenerationHistoryV1:{ko:{entries:[{id:'v3',text:'ai'}],selectedId:'v3'}},updatedAtMs:5})));
    await check(id+': color/folder metadata',()=>assertSucceeds(updateDoc(fav(owner,id),{favoriteColorTag:'yellow',folderId:'f',updatedAtMs:6})));
    await check(id+': lock toggle',()=>assertSucceeds(updateDoc(fav(owner,id),{isLocked:true})));
    await check(id+': trash and restore',async()=>{await assertSucceeds(updateDoc(fav(owner,id),{trashedAt:1}));await assertSucceeds(updateDoc(fav(owner,id),{trashedAt:null}));});
    await check(id+': soft remove and restore',async()=>{await assertSucceeds(updateDoc(fav(owner,id),{favoriteRemoved:true}));await assertSucceeds(updateDoc(fav(owner,id),{favoriteRemoved:false}));});
    await check(id+': other user read/update/delete denied',async()=>{await assertFails(getDoc(fav(other,id)));await assertFails(updateDoc(fav(other,id),{title:'x'}));await assertFails(deleteDoc(fav(other,id)));});
    await check(id+': anonymous read denied',()=>assertFails(getDoc(fav(anon,id))));
  }
  for(const uid of ['admin','master','legacyadmin'])await check(uid+': admin edit on gated song',()=>assertSucceeds(updateDoc(fav(prod.authenticatedContext(uid).firestore(),'gated'),{title:uid})));
  await check('Studio heart re-save (setDoc merge with newer history) on gated deterministic id',()=>assertSucceeds(setDoc(fav(owner,'rs_owner_k1'),studioPayload(),{merge:true})));
  await check('Studio unheart physical delete on gated id',()=>assertSucceeds(deleteDoc(fav(owner,'rs_owner_k1'))));
  await check('Studio re-heart recreates the same gated id',()=>assertSucceeds(setDoc(fav(owner,'rs_owner_k1'),studioPayload(),{merge:true})));
  await check('Music Note permanent delete of gated song',()=>assertSucceeds(deleteDoc(fav(owner,'gated'))));
  await check('new favorite via addDoc',()=>assertSucceeds(addDoc(collection(owner,'favorites'),studioPayload())));
  await check('owner list query on own favorites',()=>assertSucceeds(getDocs(query(collection(owner,'favorites'),where('uid','==','owner')))));
  const gates=[['owner',owner],['other',other],['anon',anon],['admin',prod.authenticatedContext('admin').firestore()],['master',prod.authenticatedContext('master').firestore()]];
  for(const [who,db] of gates){
    await check(who+': gate read denied',()=>assertFails(getDoc(doc(db,'_musicNoteSongFences','rs_owner_k1'))));
    await check(who+': gate list denied',()=>assertFails(getDocs(collection(db,'_musicNoteSongFences'))));
    await check(who+': gate update denied',()=>assertFails(updateDoc(doc(db,'_musicNoteSongFences','rs_owner_k1'),{visibility:'public'})));
    await check(who+': gate create denied',()=>assertFails(setDoc(doc(db,'_musicNoteSongFences','forged'),gate('forged'))));
    await check(who+': gate delete denied',()=>assertFails(deleteDoc(doc(db,'_musicNoteSongFences','rs_owner_k1'))));
  }
}finally{await prod.cleanup();}
const productionPassed=passed;

// B) contrast: isolated rules would break APP433 on gated songs (why they are NOT merged)
const iso=await initializeTestEnvironment({projectId:'demo-soridraw-isolated-rules',firestore:{host:'127.0.0.1',port:8080,rules:readFileSync(isolatedPath,'utf8')}});
try{
  await iso.withSecurityRulesDisabled(async c=>{
    const db=c.firestore();
    await setDoc(doc(db,'favorites','rs_owner_k1'),{uid:'owner',title:'old',prompt:'old',lyrics:{korean:'old'},lyricGenerationHistoryV1:history,saved:true});
    await setDoc(doc(db,'_musicNoteSongFences','rs_owner_k1'),{...gate('rs_owner_k1'),allWritersVerified:true});
  });
  const owner=iso.authenticatedContext('owner').firestore();
  const fav=id=>doc(owner,'favorites',id);
  await check('contrast(isolated): Studio heart re-save with newer history DENIED',()=>assertFails(setDoc(fav('rs_owner_k1'),studioPayload(),{merge:true})));
  await check('contrast(isolated): physical delete allowed',()=>assertSucceeds(deleteDoc(fav('rs_owner_k1'))));
  await check('contrast(isolated): Studio re-heart of same id DENIED',()=>assertFails(setDoc(fav('rs_owner_k1'),studioPayload(),{merge:true})));
}finally{await iso.cleanup();}
assert.equal(productionPassed,54);assert.equal(passed,57);
console.log('EMULATOR_PRODUCTION_RULES_PASS='+productionPassed+' CONTRAST_PASS='+(passed-productionPassed));
