import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const token=process.env.CF_TOKEN;
assert(token&&process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_RUN_ATTEMPT==='1');
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
const fixture="const assert = require('node:assert/strict');\nconst fs = require('node:fs');\nconst vm = require('node:vm');\nconst { webcrypto } = require('node:crypto');\n\nasync function main() {\n  const { main, modules, flags } = JSON.parse(fs.readFileSync(0, 'utf8'));\n  const hits = [];\n  const revision = '\"dddddddddddddddddddddddddddddddd\"';\n  const sharedKey = 'internal/explore/shared-curated-v466/soridraw-40.json';\n  const fakeR2 = {\n    async head(key) {\n      assert.equal(key, sharedKey);\n      hits.push('shared-head');\n      return { etag: revision.slice(1, -1), httpEtag: revision };\n    },\n    async get(key) {\n      assert.equal(key, sharedKey);\n      hits.push('shared-get');\n      return {\n        etag: revision.slice(1, -1), httpEtag: revision,\n        text: async () => JSON.stringify({\n          schemaVersion: 466, collection: 'soridraw', memberIds: ['fixture'],\n          payload: { ok: true, data: { items: [{ track: { id: 'fixture', title: 'test' } }] } },\n        }),\n      };\n    },\n  };\n  const unavailableScheduler = {\n    idFromName: (name) => name,\n    get: () => ({ fetch: async () => assert.fail('read route called scheduler') }),\n  };\n  const env = {\n    ...flags,\n    RELEASE_SHARED_LIKE_SCHEDULER: unavailableScheduler,\n    EXPLORE_LIKE_BATCH_SCHEDULER: unavailableScheduler,\n    PROFILE_MEDIA: fakeR2,\n    EXPLORE_CACHE: new Proxy({}, { get: () => () => assert.fail('legacy binding touched') }),\n    CURATED_PRODUCTION_CACHE_1521: new Proxy({}, { get: () => () => assert.fail('legacy production binding touched') }),\n    DB: new Proxy({}, { get: () => () => assert.fail('D1 touched') }),\n  };\n  const context = vm.createContext({\n    Request, Response, Headers, URL, URLSearchParams, TextEncoder, TextDecoder,\n    AbortSignal, AbortController, DOMException, Blob, FormData, ReadableStream,\n    crypto: webcrypto, console, setTimeout, clearTimeout, atob, btoa,\n    fetch: async () => assert.fail('network touched'),\n    caches: { default: {\n      async match(request) {\n        const path = new URL(request.url).pathname;\n        assert.match(path, /^\\/__soridraw\\/curated-(revision|body)-v466\\/soridraw$/);\n      },\n      async put() {},\n    } },\n  });\n  const definitions = new Map(modules.map((mod) => [mod.name, mod]));\n  const compiled = new Map();\n  function resolve(name) {\n    if (compiled.has(name)) return compiled.get(name);\n    if (name === 'cloudflare:workers') {\n      const exports = {\n        DurableObject: class DurableObject {},\n        WorkerEntrypoint: class WorkerEntrypoint {},\n        RpcTarget: class RpcTarget {},\n        env: {},\n      };\n      const mod = new vm.SyntheticModule(Object.keys(exports), function () {\n        for (const [key, value] of Object.entries(exports)) this.setExport(key, value);\n      }, { context, identifier: name });\n      compiled.set(name, mod);\n      return mod;\n    }\n    const raw = definitions.get(name);\n    assert(raw, 'unresolved worker module ' + name);\n    const mod = new vm.SourceTextModule(Buffer.from(raw.content_base64, 'base64').toString('utf8'), {\n      context, identifier: name,\n    });\n    compiled.set(name, mod);\n    return mod;\n  }\n  const entry = resolve(main);\n  await entry.link((specifier, ref) => {\n    const name = specifier.startsWith('.')\n      ? require('node:path').posix.normalize(require('node:path').posix.join(require('node:path').posix.dirname(ref.identifier), specifier))\n      : specifier;\n    return resolve(definitions.has(name) || !definitions.has('./' + name) ? name : './' + name);\n  });\n  await entry.evaluate({ timeout: 2500 });\n  const handler = entry.namespace.default;\n  assert.equal(typeof handler?.fetch, 'function');\n  for (const route of ['curated-revision', 'curated']) {\n    const response = await handler.fetch(new Request('https://fixture.invalid/v1/' + route + '?collection=soridraw&limit=20'), env, { waitUntil() {} });\n    assert.equal(response.status, 200);\n    assert.match(response.headers.get('x-soridraw-curated-source') || '', /^SHARED-R2-CURATED/);\n    const { data } = await response.json();\n    assert.equal(data.revision, revision);\n    if (route === 'curated') assert.equal(data.items[0].track.id, 'fixture');\n  }\n  assert.deepEqual(hits, ['shared-head', 'shared-head', 'shared-get']);\n  process.stdout.write('EXACT_ENTRY_SHARED_R2_D1_ZERO=PASS\\n');\n}\nmain().catch((error) => {\n  process.stderr.write(String(error?.message ?? '').slice(0, 250) + '\\n');\n  process.exitCode = 1;\n});\n";
async function get(path){
 const response=await fetch(root+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+token}});
 const body=await response.json();
 assert(response.ok&&body.success===true,'Cloudflare version query '+response.status);
 return body.result;
}

const history=await fetch(root+'/observability/telemetry/query',{
 method:'POST',redirect:'error',signal:AbortSignal.timeout(16000),
 headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
 body:JSON.stringify({
   queryId:'app1521-bounded-historic-reader-attribution',view:'events',limit:60,
   timeframe:{from:Date.parse('2026-12-02T00:34:07Z'),to:Date.parse('2026-12-02T00:34:32Z')},
   parameters:{datasets:['cloudflare-workers'],filterCombination:'and',filters:[
    {kind:'filter',key:'$workers.scriptName',type:'string',operation:'eq',value:'soridraw-explore-preview'},
    {kind:'filter',key:'$workers.event.request.url',type:'string',operation:'eq',value:'https://soridraw-explore-preview.andrawing1212.workers.dev/v1/curated?collection=soridraw&limit=20'},
   ]},
 }),
});
const historyData=await history.json().catch(()=>null);
const invocations=historyData?.result?.events?.events??[];
assert(invocations.length<=60);
const buckets={shadow:0,candidate:0,other:0,versionMissing:0};
for(const event of invocations){
 const fields=event?.source?.$workers??event?.$workers??event?.workers??event?.source?.workers;
 if(!fields)continue;
 const id=fields.scriptVersion?.id??fields['scriptVersion.id'];
 if(id==='5429ef39-5fa4-4675-8b97-341ba9e4f98a')buckets.shadow++;
 else if(id==='f9d0076b-e3b6-4743-b06f-a6ac4aa4f473')buckets.candidate++;
 else if(id)buckets.other++;
 else buckets.versionMissing++;
}
console.log('HISTORIC_READER_ROUTE='+JSON.stringify({http:history.status,errorCodes:historyData?.errors?.map(x=>x.code)??[],events:invocations.length,versionCounts:buckets}));

const targets=[
 ['PRODUCTION','soridraw-explore-api','b19828b2-e6d4-4b70-8b5b-2afe2bccfc32','entry.mjs'],
];
for(const [stage,worker,version,main] of targets){
 const [meta,bundle]=await Promise.all([get('/scripts/'+worker+'/versions/'+version),get('/workers/'+worker+'/versions/'+version+'?include=modules')]);
 assert.equal(meta.id,version);assert.equal(bundle.id,version);
 assert.equal(bundle.main_module??main,main);
 assert(Array.isArray(bundle.modules)&&bundle.modules.some(m=>m.name===main));
 const bindings=meta.resources.bindings;
 const flags=Object.fromEntries(bindings.filter(b=>b.type==='plain_text' && (/^SORIDRAW_CURATED_/.test(b.name)||b.name==='SORIDRAW_ENVIRONMENT')).map(b=>[b.name,b.text??b.value]));
 for(const name of ['SORIDRAW_CURATED_SHARED_V466','SORIDRAW_CURATED_ALL_WRITERS_READY466'])assert.equal(flags[name],'1');
 const settings=await get('/scripts/'+worker+'/settings');
 console.log(stage+' LOGS_CONFIGURED='+String(settings.observability?.enabled===true));
 const result=spawnSync(process.execPath,['--disable-warning=ExperimentalWarning','--experimental-vm-modules','-e',fixture],
 {input:JSON.stringify({main,modules:bundle.modules,flags}),encoding:'utf8',env:{},timeout:12000,maxBuffer:4096});
 console.log(stage+' '+String(result.stdout||result.stderr||result.error?.code).trim().slice(0,280));
 assert.equal(result.status,0,stage+' exact entry fixture did not reach the shared projection');
}
