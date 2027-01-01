import test from 'node:test';
import assert from 'node:assert/strict';
import {FEATURE_DEFINITIONS} from '../src/constants/featureRegistry.ts';
import {evaluateFeatureAccess,parseFeatureFlagPayload} from '../src/lib/featureAccess.ts';
import {buildFeatureFlagPublishPreview,isPublishSupported,FEATURE_DISPLAY} from '../src/lib/featureFlagAdmin.ts';
import {LEGACY_EMBED,NOTE_EMBED,RESPONSIVE_EMBED,HIDDEN_EMBED,NOTE_PLAYER_REGISTRY,resolveNoteAccess,mayRetainHiddenPlayback} from '../src/components/explore/sunoFeatureGates.ts';
const guest={uid:null,signedIn:false,authReady:true,isAdminVerified:false};
const member={uid:'u',signedIn:true,authReady:true,isAdminVerified:false};
const admin={...member,isAdminVerified:true};
const flag=(flags)=>parseFeatureFlagPayload(JSON.stringify({v:1,rev:8,flags}));
const old=flag({[LEGACY_EMBED]:'public'});
const evalKey=(key,user,snapshot,parentAllowed=true,registry=FEATURE_DEFINITIONS)=>evaluateFeatureAccess({key,user,snapshot,parentAllowed,registry});
const note=(user,snapshot,parentAllowed=true)=>resolveNoteAccess(evalKey(LEGACY_EMBED,user,snapshot,parentAllowed,NOTE_PLAYER_REGISTRY),evalKey(NOTE_EMBED,user,snapshot,parentAllowed),user);
test('old RC and absent/offline flags preserve APP516 public Explore and verified admin Note only',()=>{
 for(const user of [guest,member,admin]){
   assert.equal(evalKey(LEGACY_EMBED,user,old).allowed,true);
   assert.equal(evalKey(RESPONSIVE_EMBED,user,old).allowed,false);
   assert.equal(note(user,old).allowed,user===admin);
   assert.equal(evalKey(LEGACY_EMBED,user,null).allowed,false);
   assert.equal(note(user,null).allowed,false);
 }
});
test('new Note and responsive keys independent, parent and identity fail closed',()=>{
 for(const mode of ['off','admin','member','public']){
   const data=flag({[LEGACY_EMBED]:'public',[NOTE_EMBED]:mode,[RESPONSIVE_EMBED]:mode});
   for(const user of [guest,member,admin,{...member,authReady:false}]){
     const readyMember=user.signedIn&&user.authReady;
     assert.equal(note(user,data).allowed,!!(readyMember&&(user.isAdminVerified||mode==='member'||mode==='public')));
     assert.equal(note(user,data,false).allowed,false);
     assert.equal(evalKey(RESPONSIVE_EMBED,user,data,false).allowed,false);
   }
 }
 const onlyNote=flag({[LEGACY_EMBED]:'off',[NOTE_EMBED]:'member'});
 assert(note(member,onlyNote).allowed);
 assert(!evalKey(LEGACY_EMBED,member,onlyNote).allowed);
 assert(!evalKey(RESPONSIVE_EMBED,member,onlyNote).allowed);
 assert(!note(member,flag({[LEGACY_EMBED]:'public',[NOTE_EMBED]:'member','page.musicNote':'off'})).allowed);
 assert(!note(member,old).allowed); // member's new access revoked; no legacy fallback.
});
test('hidden client candidate obeys access; publisher can publish every opened state',()=>{
 for(const mode of ['off','admin','member','public']){
   const data=flag({[LEGACY_EMBED]:'public',[RESPONSIVE_EMBED]:'public',[HIDDEN_EMBED]:mode});
   for(const user of [guest,member,admin]){
     const access=evalKey(HIDDEN_EMBED,user,data);
     assert.equal(mayRetainHiddenPlayback(access),access.allowed&&!access.loading);
     assert.equal(mayRetainHiddenPlayback({...access,loading:true}),false);
     assert.equal(mayRetainHiddenPlayback(evalKey(HIDDEN_EMBED,user,data,false)),false);
   }
   const preview=buildFeatureFlagPublishPreview(old,{[HIDDEN_EMBED]:mode});
   // Absent already means off, so only an actual change produces a payload.
   assert.equal(preview.json!==null,mode!=='off'&&isPublishSupported(HIDDEN_EMBED));
 }
 for(const key of [LEGACY_EMBED,RESPONSIVE_EMBED,NOTE_EMBED,HIDDEN_EMBED])assert(FEATURE_DISPLAY[key]);
});
test('admin screen names every key that Music Note playback also consumes outside its listed parent',()=>{
 const chain=(registry,key)=>{const out=[];for(let p=registry.find(d=>d.key===key).parent;p;p=registry.find(d=>d.key===p).parent)out.push(p);return out.join('>');};
 const shared=FEATURE_DEFINITIONS.map(d=>d.key).filter(key=>chain(FEATURE_DEFINITIONS,key)!==chain(NOTE_PLAYER_REGISTRY,key));
 assert.deepEqual(shared,[LEGACY_EMBED,RESPONSIVE_EMBED,HIDDEN_EMBED]);
 for(const key of shared) assert.match(FEATURE_DISPLAY[key].usageNote,/뮤직노트/,key);
 assert.equal(FEATURE_DISPLAY[NOTE_EMBED].usageNote,undefined);
});
test('director RC rev9 legacy off, no new keys: every playback gate stays closed',()=>{
 const off=parseFeatureFlagPayload(JSON.stringify({v:1,rev:9,flags:{[LEGACY_EMBED]:'off'}}));
 for(const user of [guest,member,admin]){
  assert(!evalKey(LEGACY_EMBED,user,off).allowed);
  assert(!evalKey(RESPONSIVE_EMBED,user,off).allowed);
  assert(!note(user,off).allowed);
 }
});
