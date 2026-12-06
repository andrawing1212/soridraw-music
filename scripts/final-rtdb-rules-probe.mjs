import assert from 'node:assert/strict';
const p='91309780603',t=process.env.ACCESS_TOKEN;
assert(t&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_REF==='refs/heads/main');
const id='soridraw-probe-'+process.env.GITHUB_RUN_ID+'-'+process.env.GITHUB_RUN_ATTEMPT;
assert(/^soridraw-probe-\d+-\d+$/.test(id));
const root='https://firebasedatabase.googleapis.com/v1beta/projects/'+p+'/locations/us-central1/instances';
async function api(url,method='GET',body){
 const r=await fetch(url,{method,headers:{Authorization:'Bearer '+t,'Content-Type':'application/json',...(url.startsWith('https://firebasedatabase.googleapis.com/')?{'x-goog-user-project':'soridraw-app-866a5'}:{})},redirect:'error',signal:AbortSignal.timeout(45000),...(body?{body:JSON.stringify(body)}:{})});
 const j=await r.json();if(!r.ok)throw Error(method+' HTTP_'+r.status+' '+(j.error?.status||'')+' '+(j.error?.message||''));return j;
}
const created=await api(root+'?databaseId='+id,'POST',{type:'USER_DATABASE'});
assert.equal(created.name,'projects/'+p+'/locations/us-central1/instances/'+id);
const url=new URL(created.databaseUrl);
try{
 assert(url.protocol==='https:'&&url.hostname===id+'.firebaseio.com');
 const rules=url.origin+'/.settings/rules.json';
 const before=await api(rules);
 const a={rules:{'.read':false,'.write':false}};
 const b={rules:{'.read':false,'.write':false,probe:{'.read':false,'.write':false}}};
 await api(rules,'PUT',a);assert.deepEqual(await api(rules),a);console.log('RTDB_RULES_APPLY=PASS');
 await api(rules,'PUT',b);assert.deepEqual(await api(rules),b);console.log('RTDB_RULES_UPDATE=PASS');
 await api(rules,'PUT',a);assert.deepEqual(await api(rules),a);console.log('RTDB_RULES_ROLLBACK=PASS');
}finally{
 await api(root+'/'+id,'DELETE');console.log('RTDB_TEMP_DELETE_REQUEST=PASS');
}
