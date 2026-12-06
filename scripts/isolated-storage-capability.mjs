import assert from 'node:assert/strict';
const token=process.env.CF_TOKEN,root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45';
assert(token&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_REF==='refs/heads/main');
const run=process.env.GITHUB_RUN_ID+'-'+process.env.GITHUB_RUN_ATTEMPT;
assert(/^\d+-\d+$/.test(run));
const name='soridraw-capability-'+run;
let fail=0;
async function cf(path,method='GET',body){const res=await fetch(root+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},redirect:'error',signal:AbortSignal.timeout(30000),...(body?{body:JSON.stringify(body)}:{})});const j=await res.json();if(!res.ok||!j.success)throw Error(method+' HTTP_'+res.status+' CODE_'+(j.errors||[]).map(e=>e.code).join('_'));return j.result;}
let id;
try{
 const db=await cf('/d1/database','POST',{name});id=db.uuid;assert(/^[a-f0-9-]{36}$/.test(id)&&db.name===name);console.log('D1_TEMP_CREATE=PASS '+id);
 assert(id!=='217ef5b1-5d80-4f7c-afc7-9e07eb05c06b');
 const p='/d1/database/'+id+'/query';
 await cf(p,'POST',{sql:'CREATE TABLE capability_probe (id INTEGER PRIMARY KEY, val TEXT NOT NULL);',params:[]});
 await cf(p,'POST',{sql:'INSERT INTO capability_probe VALUES (1, ?)',params:['synthetic']});
 const rows=await cf(p,'POST',{sql:'SELECT val FROM capability_probe WHERE id=1',params:[]});
 assert.equal(rows[0].results[0].val,'synthetic');console.log('D1_TEMP_WRITE_READ=PASS');
}catch(e){fail++;console.error('D1_STAGE='+e.message);}
finally{if(id){try{const db=await cf('/d1/database/'+id);assert.equal(db.name,name);await cf('/d1/database/'+id,'DELETE');console.log('D1_TEMP_DELETE=PASS');}catch(e){fail++;console.error('D1_CLEANUP='+e.message+' id='+id);}}}
let created=false;
try{
 const b=await cf('/r2/buckets','POST',{name});assert.equal(b.name,name);created=true;console.log('R2_TEMP_BUCKET_CREATE=PASS '+name);
}catch(e){fail++;console.error('R2_STAGE='+e.message);}
finally{if(created){try{await cf('/r2/buckets/'+name,'DELETE');console.log('R2_TEMP_BUCKET_DELETE=PASS');}catch(e){fail++;console.error('R2_CLEANUP='+e.message+' bucket='+name);}}}
console.log('NO_EXISTING_DATABASE_OR_BUCKET_WRITES');
if(fail)process.exitCode=1;
