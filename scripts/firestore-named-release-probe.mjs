import assert from 'node:assert/strict';
const project='soridraw-app-866a5',token=process.env.ACCESS_TOKEN;
assert(token&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_REF==='refs/heads/main');
const id='capability-'+process.env.GITHUB_RUN_ID+'-'+process.env.GITHUB_RUN_ATTEMPT;
assert(/^capability-\d+-\d+$/.test(id));
const root='https://firebaserules.googleapis.com/v1/projects/'+project;
const h={Authorization:'Bearer '+token,'Content-Type':'application/json'};
async function api(path,method='GET',body,missing=false){
 const res=await fetch(root+path,{method,headers:h,redirect:'error',signal:AbortSignal.timeout(30000),...(body?{body:JSON.stringify(body)}:{})});
 const j=await res.json();
 if(missing&&res.status===404)return null;
 if(!res.ok)throw Error(method+' HTTP_'+res.status+' '+(j.error?.status||'UNKNOWN')+' '+(j.error?.message||''));
 return j;
}
const active=await api('/releases/cloud.firestore');
const path='/releases/cloud.firestore/'+id;
assert.equal(await api(path,'GET',null,true),null);
const created=[];
let owned=false;
try{
 const a=await api('/rulesets','POST',{source:{files:[{name:'firestore.rules',content:"rules_version = '2'; service cloud.firestore { match /databases/{database}/documents { match /{document=**} { allow read, write: if false; } } }"}]}});
 created.push(a.name);
 const b=await api('/rulesets','POST',{source:{files:[{name:'firestore.rules',content:"rules_version = '2'; service cloud.firestore { match /databases/{database}/documents { match /{document=**} { allow read, write: if false; } } } // synthetic B"}]}});
 created.push(b.name);
 const name='projects/'+project+'/releases/cloud.firestore/'+id;
 const release=await api('/releases','POST',{name,rulesetName:a.name});
 assert.equal(release.name,name);owned=true;
 assert.equal((await api(path)).rulesetName,a.name);console.log('NAMED_RELEASE_CREATE=PASS');
 await api(path,'PATCH',{release:{name,rulesetName:b.name},updateMask:'rulesetName'});
 assert.equal((await api(path)).rulesetName,b.name);console.log('NAMED_RELEASE_UPDATE=PASS');
 await api(path,'PATCH',{release:{name,rulesetName:a.name},updateMask:'rulesetName'});
 assert.equal((await api(path)).rulesetName,a.name);console.log('NAMED_RELEASE_ROLLBACK=PASS');
}finally{
 if(owned){await api(path,'DELETE');assert.equal(await api(path,'GET',null,true),null);console.log('NAMED_RELEASE_DELETE=PASS');}
 assert.deepEqual(await api('/releases/cloud.firestore'),active);console.log('DEFAULT_RELEASE_UNCHANGED=PASS');
 console.log('INACTIVE_RULESETS='+created.join(','));
}
