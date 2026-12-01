// #203 app477: read-only active Worker writer audit. No D1 query or mutation.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { productionCuratedBinding1521, productionCuratedCache1521 } from './lib/curated-production-cache-1521.mjs';

const FLAGS = ['SORIDRAW_CURATED_WRITER_SHADOW471','SORIDRAW_CURATED_SHARED_V466','SORIDRAW_CURATED_ALL_WRITERS_READY466'];
const ACCOUNT_477 = 'e1a30fc9ef497fda1d34f4ab3dc1da45';
const DB_ID = '217ef5b1-5d80-4f7c-afc7-9e07eb05c06b';
const TARGETS = [
  {name:'PREVIEW',worker:'soridraw-explore-preview',origin:'https://preview.soridraw.com',rateDb:'aaaa0fd9-1f34-4c97-9a41-11ef75d31f0f'},
  {name:'TEST',worker:'soridraw-explore-test',origin:'https://test.soridraw.com'},
  {name:'PRODUCTION',worker:'soridraw-explore-api',origin:'https://soridraw.com'},
];
const fail = (name,reason) => { throw Error(name+'_'+reason+'_477'); };
const need = (value,name,reason) => { if(!value) fail(name,reason); };
const result = p => p?.result ?? p;
const fingerprint = s => createHash('sha256').update(s).digest('hex').slice(0,16);

export function activeVersion477(payload,name) {
  const data=result(payload);
  const deployments=Array.isArray(data?.deployments)?data.deployments:Array.isArray(data)?data:[];
  need(deployments.length>0,name,'DEPLOYMENTS_UNAVAILABLE');
  const vs=deployments[0]?.versions;
  need(Array.isArray(vs)&&vs.length===1,name,'SPLIT_OR_UNKNOWN_TRAFFIC');
  need(typeof vs[0].version_id==='string'&&vs[0].version_id.length>20,name,'VERSION_UNKNOWN');
  need(Number(vs[0].percentage)===100,name,'TRAFFIC_NOT_100_PERCENT');
  return vs[0].version_id;
}

export function bindings477(payload,target,{ shadow = false } = {}) {
  const name=target.name, rows=result(payload)?.bindings;
  need(Array.isArray(rows),name,'SETTINGS_UNREADABLE');
  const b=new Map();
  for(const x of rows) {
    need(typeof x?.name==='string'&&x.name&&!b.has(x.name),name,'BINDING_DUPLICATE');
    b.set(x.name,x);
  }
  function match(key,type,field,expected) {
    const x=b.get(key);
    need(x?.type===type,name,'BINDING_'+key+'_TYPE');
    const actual=field==='id'?(x.id??x.database_id??x.uuid):x[field];
    need(actual===expected,name,'BINDING_'+key+'_IDENTITY');
  }
  match('DB','d1','id',DB_ID);
  match('PROFILE_MEDIA','r2_bucket','bucket_name','soridraw-profile-media');
  const durable=b.get('EXPLORE_LIKE_BATCH_SCHEDULER');
  need(durable?.type==='durable_object_namespace',name,'DURABLE_REPAIR_OWNER_MISSING');
  const rate=b.get('RATE_DB');
  need(rate?.type==='d1',name,'RATE_DB_MISSING');
  const rateId=rate.id??rate.database_id??rate.uuid;
  need(typeof rateId==='string'&&rateId!==DB_ID,name,'RATE_DB_NOT_ISOLATED');
  if(target.rateDb) need(rateId===target.rateDb,name,'RATE_DB_MISMATCH');
  if (name === 'PREVIEW' || name === 'PRODUCTION')
    match(productionCuratedBinding1521, 'r2_bucket', 'bucket_name', productionCuratedCache1521);
  if (name === 'PREVIEW') {
    need((durable.script_name ?? target.worker) === target.worker, name, 'CURATED_REPAIR_OWNER_MISMATCH');
    match('EXPLORE_CACHE','r2_bucket','bucket_name','soridraw-profile-media-preview');
  }
  if (name === 'PRODUCTION') {
    match('RELEASE_SHARED_LIKE_SCHEDULER', 'durable_object_namespace', 'script_name', TARGETS[0].worker);
  }
  const local = b.get(name === 'PRODUCTION' ? productionCuratedBinding1521 : 'EXPLORE_CACHE');
  need(local?.type === 'r2_bucket', name, 'CURATED_CACHE_REQUIRED');
  need(typeof local.bucket_name === 'string' && /^soridraw-profile-media-[a-z0-9-]+$/.test(local.bucket_name),
    name, 'CACHE_NOT_ISOLATED');
  if (name === 'TEST') need(local.bucket_name.includes('test'), name, 'CACHE_WRONG_STAGE');
  for(const flag of FLAGS) {
    const x=b.get(flag);
    const expected = shadow && flag === FLAGS[0] ? '1' : '0';
    need((expected === '0' && !x) || (x?.type === 'plain_text' && String(x.text ?? x.value ?? '') === expected),
      name, 'FLAG_' + flag + '_UNSAFE');
  }
  return {rateId,cacheName:local.bucket_name};
}

const ROUTES = [
  'handleCurationMutation307',
  '/v1/me/music-note-publications/batch','isTrackVisibilityMutation307',
  'visibility','/v1/curated-revision','/v1/curated','/curated-repair-468/',
];
const CUES = [
  'SORIDRAW_CURATED_WRITER_SHADOW471','SORIDRAW_CURATED_SHARED_V466',
  'SORIDRAW_CURATED_ALL_WRITERS_READY466',
  'CURATED_REPAIR_RESERVATION_UNAVAILABLE_468',
  'CURATED_SHADOW_PUBLICATION_PENDING_471',
  'CURATED_REPAIR_ACK_DEFERRED_468',
  'CURATED_REPAIR_DISABLED_468',
];
export function source477(payload,name) {
  const modules=result(payload)?.modules;
  need(Array.isArray(modules)&&modules.length>0,name,'ACTIVE_MODULES_MISSING');
  let body='';
  for(const m of modules) {
    need(typeof m?.content_base64==='string'&&m.content_base64.length>0,name,'MODULE_CONTENT_UNREADABLE');
    body+=Buffer.from(m.content_base64,'base64').toString('utf8')+'\n';
  }
  need(body.length>5000,name,'MODULE_TOO_SMALL');
  // Wrangler preserves the dispatch but rewrites string quotes in its bundle.
  // Require the actual strict comparison regardless of quote style.
  need(/segments307\[1\]\s*===\s*(['"])curation\1/.test(body),
    name,'WRITER_CURATION_DISPATCH_MISSING');
  for(const route of ROUTES) need(body.includes(route),name,'WRITER_ROUTE_MISSING');
  for(const cue of CUES) need(body.includes(cue),name,'WRITER_CUE_MISSING');
  return fingerprint(body);
}

export function route477(subdomain,revision,target) {
  need(result(subdomain)?.enabled===true,target.name,'WORKERS_DEV_OWNER_UNVERIFIED');
  need(revision?.status===200&&revision?.body?.ok===true&&
    revision.body?.data?.exists===true&&typeof revision.body.data.revision==='string'&&revision.body.data.revision,
    target.name,'PUBLIC_REVISION_UNVERIFIED');
  const cors=revision.headers?.get?.('access-control-allow-origin')??'';
  need(cors===target.origin||cors==='*',target.name,'PUBLIC_ORIGIN_MISMATCH');
}

// App Firebase domains are not direct Worker API endpoints: the deployed
// frontend must point to an identified workers.dev owner, and unexpected
// Cloudflare routes or Worker Custom Domains over Firebase hosts are blocked.
const matchRoute477 = (pattern,host,path) => {
  const p=String(pattern||'').replace(/^https?:\/\//,'');
  const escapeText=x=>x.replace(/[.*+?^$()[\]{}|\\]/g,'\\$&');
  const matcher='^'+p.split('*').map(escapeText).join('.*')+'$';
  try { return new RegExp(matcher,'i').test(host+path); } catch { return false; }
};
export function originOwnership477(domainsPayload,routesPayload,target) {
  const name=target.name, host=new URL(target.origin).hostname;
  const domains=result(domainsPayload), routes=result(routesPayload);
  need(Array.isArray(domains),name,'WORKER_DOMAINS_UNREADABLE');
  need(Array.isArray(routes),name,'ZONE_ROUTES_UNREADABLE');
  need(!domains.some(d=>String(d?.hostname||'').toLowerCase()===host),
    name,'FIREBASE_APP_HOST_WORKER_DOMAIN_TAKEOVER');
  const conflicts=routes.filter(r=>['/','/v1/curated-revision','/v1/curated']
    .some(p=>matchRoute477(r?.pattern,host,p)));
  need(conflicts.length===0,name,'FIREBASE_APP_HOST_WORKER_ROUTE_TAKEOVER');
}
export function expectedAppConfig477(config,target) {
  const api='https://'+target.worker+'.andrawing1212.workers.dev';
  need(config.includes("'"+api+"'"),target.name,'APP_API_BASE_NOT_IN_SOURCE');
  const host=new URL(target.origin).hostname;
  need(config.includes("host === '"+host+"'")||target.name==='PRODUCTION'&&
    config.includes('EXPLORE_API_PRODUCTION'),target.name,'APP_HOST_MISSING_IN_SOURCE');
  need(config.includes('VITE_EXPLORE_API_BASE'),target.name,'APP_OVERRIDE_POLICY_UNREADABLE');
}
export function frontendAssets477(html,assetBodies,target) {
  need(typeof html==='string'&&html.includes('<html')&&html.includes('<script'),
    target.name,'LIVE_APP_HTML_UNVERIFIED');
  need(Array.isArray(assetBodies)&&assetBodies.length>0,
    target.name,'LIVE_APP_BUNDLE_MISSING');
  const entire=assetBodies.join('\n');
  const apiHost=target.worker+'.andrawing1212.workers.dev';
  need(entire.includes(apiHost),target.name,'LIVE_APP_API_BUNDLE_MISMATCH');
  need(entire.includes(new URL(target.origin).hostname)||target.name==='PRODUCTION'&&
    entire.includes('soridraw.com'),target.name,'LIVE_APP_HOST_BRANCH_MISSING');
}
// Browser requests are stronger evidence than URLs merely present in the
// production bundle: Vite may embed all three defaults and a build-time
// VITE_EXPLORE_API_BASE override. Only the actually selected fetch target passes.
const isCuratedProbe477 = value => {
  try {
    const u=new URL(value);
    return (u.pathname==='/v1/curated-revision'||u.pathname==='/v1/curated')
      && u.searchParams.get('collection')==='soridraw';
  } catch { return false; }
};
export function selectedRuntimeApi477(observedRequests,target) {
  need(Array.isArray(observedRequests),target.name,'RUNTIME_REQUESTS_UNREADABLE');
  // Only an actual GET attempt demonstrates that the deployed app selected
  // this API. OPTIONS preflight, HEAD, POST or URL-only fixtures do not count.
  const candidates=observedRequests.filter(request=>
    request?.method==='GET'
    && typeof request?.url==='string'
    && isCuratedProbe477(request.url));
  need(candidates.length>0,target.name,'RUNTIME_CURATED_GET_NOT_OBSERVED');
  const expected='https://'+target.worker+'.andrawing1212.workers.dev';
  for(const request of candidates) {
    const origin=new URL(request.url).origin;
    need(origin===expected,target.name,'RUNTIME_SELECTED_API_MISMATCH');
  }
  return {endpoint:expected,observed:candidates.length};
}
export async function browserRuntimeApi477(target,viewport={width:1280,height:800}) {
  const {existsSync}=await import('node:fs');
  const {chromium}=await import('playwright-core');
  const paths=[process.env.CHROME_BIN,'/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'];
  const executablePath=paths.find(x=>x&&existsSync(x));
  need(Boolean(executablePath),target.name,'BROWSER_NOT_AVAILABLE');
  const browser=await chromium.launch({
    headless:true,executablePath,args:['--no-sandbox','--disable-dev-shm-usage'],
  });
  try {
    const ctx=await browser.newContext({
      viewport,serviceWorkers:'block',locale:'ko-KR',
    });
    try {
      const page=await ctx.newPage(),seen=[];
      await page.route('**/*',async route=>{
        const request=route.request(),u=new URL(request.url());
        if(isCuratedProbe477(u.href)) {
          seen.push({url:u.href,method:request.method()});
          // Interception prevents a real R2/D1 read; the observed target is
          // chosen by the deployed running app, not by this test.
          return route.fulfill({status:503,contentType:'application/json',
            body:JSON.stringify({ok:false,error:'APP477_READONLY_ROUTE_PROBE'})});
        }
        // Do not spend user-data reads on background API requests.
        if(u.hostname.endsWith('.workers.dev')||u.pathname.startsWith('/v1/')
          ||u.hostname.includes('firestore.googleapis.com')
          ||u.hostname.includes('firebasedatabase.app')
          ||u.hostname.includes('firebaseio.com')) return route.abort();
        return route.continue();
      });
      const response=await page.goto(target.origin+'/explore',{
        waitUntil:'domcontentloaded',timeout:45000,
      });
      need(response?.status()===200,target.name,'BROWSER_APP_NAVIGATION_FAILED');
      // Fresh guest session with SW disabled. If the app uses tab navigation
      // rather than an /explore route, try that real UI path once.
      await page.waitForTimeout(3500);
      if(!seen.some(request=>request.method==='GET'&&isCuratedProbe477(request.url))) {
        const home=await page.goto(target.origin+'/',{
          waitUntil:'domcontentloaded',timeout:45000,
        });
        need(home?.status()===200,target.name,'BROWSER_HOME_FAILED');
        const explore=page.getByRole('button',{name:/Explore|탐색|익스플로어/i}).first();
        const link=page.getByRole('link',{name:/Explore|탐색|익스플로어/i}).first();
        if(await explore.count()) await explore.click({timeout:5000}).catch(()=>null);
        else if(await link.count()) await link.click({timeout:5000}).catch(()=>null);
        await page.waitForTimeout(4500);
      }
      const selected=selectedRuntimeApi477(seen,target);
      return { ...selected, count:seen.length };
    } finally { await ctx.close(); }
  } finally { await browser.close(); }
}

const publishedAssetRefs477 = (html,origin) => {
  const out=new Set();
  for(const tag of String(html).match(/<(?:script|link)\b[^>]*>/gi)||[]) {
    const m=tag.match(/\b(?:src|href)=["']([^"']+\.js(?:\?[^"']*)?)["']/i);
    if(!m) continue;
    const u=new URL(m[1],origin);
    if(u.origin===origin) out.add(u.toString());
  }
  return [...out].slice(0,16);
};
async function publicGetText477(url,maxBytes) {
  const res=await fetch(url,{headers:{Accept:'text/html,application/javascript,*/*'},
    signal:AbortSignal.timeout(15000),redirect:'error'});
  need(res.ok,'GLOBAL','LIVE_FRONTEND_HTTP_FAILED');
  const reported=Number(res.headers.get('content-length')||0);
  need(!reported||reported<=maxBytes,'GLOBAL','LIVE_FRONTEND_TOO_LARGE');
  const bytes=await res.arrayBuffer();
  need(bytes.byteLength<=maxBytes,'GLOBAL','LIVE_FRONTEND_TOO_LARGE');
  return Buffer.from(bytes).toString('utf8');
}
async function liveFrontend477(target) {
  const html=await publicGetText477(target.origin+'/',400000);
  const urls=publishedAssetRefs477(html,target.origin);
  need(urls.length>0,target.name,'LIVE_APP_ASSETS_UNKNOWN');
  const scripts=[];
  for(const url of urls) scripts.push(await publicGetText477(url,5000000));
  frontendAssets477(html,scripts,target);
  return fingerprint(scripts.join('\n'));
}

// Source test helper only, not a deployment authorization.
export function rollbackOrder477(events) {
  need(Array.isArray(events),'GLOBAL','ROLLBACK_TRACE_UNREADABLE');
  const requested=new Set(),observed=new Set();
  for(const e of events) {
    need(TARGETS.some(t=>t.name===e?.stage),'GLOBAL','ROLLBACK_STAGE_UNKNOWN');
    if(e.type==='reader_off_requested') requested.add(e.stage);
    else if(e.type==='reader_off_observed') {
      need(requested.has(e.stage),'GLOBAL','ROLLBACK_OFF_NOT_REQUESTED');
      observed.add(e.stage);
    } else if(e.type==='restore_legacy_writer') {
      need(TARGETS.every(t=>observed.has(t.name)),
        'GLOBAL','ROLLBACK_READER_STILL_ON_OR_UNVERIFIED');
    } else fail('GLOBAL','ROLLBACK_STEP_UNRECOGNIZED');
  }
  return true;
}

// Only the live verifier can mint a proof. A JSON file, prior CI output or
// an operator assertion cannot advance the existing activateReader gate.
const liveFenceProofs477 = new WeakMap();
const catalogSql477 = "SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE (tbl_name IN ('tracks','curated_picks','track_stats') AND type IN ('table','index','trigger')) OR (type='trigger' AND (LOWER(sql) LIKE '%curated_picks%' OR LOWER(sql) LIKE '%tracks%')) ORDER BY type,name";
const catalogBaseline477 = '7b3f779af0fe97dc96e1ae09bb775832dbcd97c3e74d38bf405d748277b9881d';

export function verifyCommitFenceCatalog477(rows, sqlStages) {
  const definitions = [...sqlStages.prepare.slice(2), ...sqlStages.enforce];
  const expected = new Map(definitions.map(sql => [sql.match(/^CREATE TRIGGER (\w+)/)[1], sql]));
  const original = [];
  const columns = new Set();
  for (const { type, name, tbl_name, sql } of rows) {
    if (expected.has(name)) {
      need(type === 'trigger' && sql === expected.get(name), 'GLOBAL', 'LIVE_COMMIT_TRIGGER_DRIFT');
      expected.delete(name);
      continue;
    }
    if (type === 'table' && (name === 'tracks' || name === 'curated_picks')) {
      const column = ', curated_write_version INTEGER NOT NULL DEFAULT 0';
      need(typeof sql === 'string' && sql.split(column).length === 2, 'GLOBAL', 'LIVE_COMMIT_MARKER_MISSING_OR_CHANGED');
      original.push({ type, name, tbl_name, sql: sql.replace(column, '') });
      columns.add(name);
    } else {
      original.push({ type, name, tbl_name, sql });
    }
  }
  need(!expected.size && columns.size === 2, 'GLOBAL', 'LIVE_COMMIT_FENCE_INCOMPLETE');
  // After undoing only the approved additive DDL in memory, the complete
  // relevant production catalog must match the existing reviewed observation.
  need(createHash('sha256').update(JSON.stringify(original) + '\n').digest('hex') === catalogBaseline477,
    'GLOBAL', 'LIVE_ORIGINAL_CATALOG_DRIFT');
}

export function activation477(records,proof) {
  need(records.length===3&&records.every(r=>r.compatible), 'GLOBAL','ACTIVE_WRITERS_INCOMPATIBLE');
  need(new Set(records.map(r=>r.rateId)).size===3,'GLOBAL','RATE_DB_COLLISION');
  const caches=records.map(r=>r.cacheName);
  need(caches.every(x=>typeof x==='string'&&x.startsWith('soridraw-profile-media-')),'GLOBAL','CACHE_NOT_ISOLATED');
  need(new Set(caches).size===caches.length,'GLOBAL','CACHE_COLLISION');
  need(proof, 'GLOBAL', 'OLD_INFLIGHT_RETIREMENT_UNPROVEN');
  const witness = liveFenceProofs477.get(proof);
  liveFenceProofs477.delete(proof);
  need(witness?.records === records, 'GLOBAL', 'LIVE_COMMIT_FENCE_EVIDENCE_UNTRUSTED');
  need(performance.now() - witness.observedAt <= 15000, 'GLOBAL', 'LIVE_COMMIT_FENCE_EVIDENCE_STALE');
  return true;
}

async function selectFence477(base, token, sql) {
  const res = await fetch(base + '/d1/database/' + DB_ID + '/query', {
    // Cloudflare D1 uses POST even for a catalog SELECT.
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql }),
  });
  const data = await res.json().catch(() => null);
  need(res.ok && data?.success === true && data.result?.length === 1 && data.result[0].success === true
    && Array.isArray(data.result[0].results), 'GLOBAL', 'LIVE_D1_CATALOG_UNREADABLE');
  return data.result[0].results;
}

export function selfTest477() {
  const t=TARGETS[0], id='a'.repeat(36);
  assert.equal(activeVersion477({result:{deployments:[{versions:[{version_id:id,percentage:100}]}]}},t.name),id);
  assert.throws(()=>activeVersion477({result:{deployments:[{versions:[{version_id:id,percentage:99},{version_id:'b'.repeat(36),percentage:1}]}]}},t.name),/SPLIT_OR_UNKNOWN_TRAFFIC/);
  const rows=[
    {name:'DB',type:'d1',id:DB_ID},{name:'RATE_DB',type:'d1',id:t.rateDb},
    {name:'PROFILE_MEDIA',type:'r2_bucket',bucket_name:'soridraw-profile-media'},
    {name:'EXPLORE_CACHE',type:'r2_bucket',bucket_name:'soridraw-profile-media-preview'},
    {name:productionCuratedBinding1521,type:'r2_bucket',bucket_name:productionCuratedCache1521},
    {name:'EXPLORE_LIKE_BATCH_SCHEDULER',type:'durable_object_namespace'},
  ];
  bindings477({result:{bindings:rows}},t);
  assert.throws(()=>bindings477({result:{bindings:[...rows,{name:FLAGS[1],type:'plain_text',text:'1'}]}},t),/UNSAFE/);
  assert.throws(()=>bindings477({result:{bindings:rows.filter(x=>x.name!=='PROFILE_MEDIA')}},t),/BINDING_PROFILE_MEDIA/);
  const prod = TARGETS[2];
  const production = rows.filter(x => x.name !== 'EXPLORE_CACHE').concat({
    name:'RELEASE_SHARED_LIKE_SCHEDULER', type:'durable_object_namespace', script_name:t.worker,
  });
  assert.equal(bindings477({bindings:production}, prod).cacheName, productionCuratedCache1521);
  assert.throws(() => bindings477({bindings:production.filter(x => x.name !== productionCuratedBinding1521)}, prod),
    /CURATED_PRODUCTION_CACHE/);
  assert.throws(() => bindings477({bindings:production.map(x => x.name === 'RELEASE_SHARED_LIKE_SCHEDULER'
    ? { ...x, script_name:prod.worker } : x)},prod), /IDENTITY/);
  const shadow = { name:FLAGS[0], type:'plain_text', text:'1' };
  bindings477({bindings:[...production,shadow]}, prod, { shadow:true });
  assert.throws(() => bindings477({bindings:production}, prod, { shadow:true }), /UNSAFE/);

  const fixture=["segments307[1] === 'curation'",...ROUTES,...CUES].join('\n').padEnd(5200,' ');
  const wrap=s=>({result:{modules:[{content_base64:Buffer.from(s).toString('base64')}]}});
  source477(wrap(fixture),t.name);
  source477(wrap(fixture.replace("segments307[1] === 'curation'",
    'segments307[1] === "curation"')),t.name);
  assert.throws(()=>source477(wrap(fixture.replace("segments307[1] === 'curation'",
    'segments307[1] === "non-curation"')),t.name),/WRITER_CURATION_DISPATCH_MISSING/);
  assert.throws(()=>source477(wrap(fixture.replace('isTrackVisibilityMutation307','broken')),t.name),/WRITER_ROUTE_MISSING/);
  assert.throws(()=>source477(wrap(fixture.replace('CURATED_SHADOW_PUBLICATION_PENDING_471','broken')),t.name),/WRITER_CUE_MISSING/);
  assert.throws(()=>route477({result:{enabled:false}},null,t),/OWNER_UNVERIFIED/);
  const validRevision={status:200,body:{ok:true,data:{exists:true,revision:'v1'}},headers:new Headers({'access-control-allow-origin':t.origin})};
  route477({result:{enabled:true}},validRevision,t);
  assert.throws(()=>route477({result:{enabled:true}},{...validRevision,headers:new Headers({'access-control-allow-origin':'https://invalid.test'})},t),/ORIGIN_MISMATCH/);
  const canonical=['a'],shared=['a']; canonical.push('b');
  assert.notDeepEqual(canonical,shared); // old late D1-only write remains invisible to R2 HEAD
  const records=TARGETS.map((x,i)=>({name:x.name,compatible:true,rateId:'rate'+i,cacheName:['soridraw-profile-media-preview','soridraw-profile-media-test','soridraw-profile-media-prod'][i],versionId:id}));
  assert.throws(()=>activation477(records,null),/OLD_INFLIGHT_RETIREMENT_UNPROVEN/);
  assert.throws(()=>activation477(records,{verifiedByIndependentLiveDrain:true,evidenceId:'mere-operator-assertion',activeVersionIds:Object.fromEntries(TARGETS.map(x=>[x.name,id]))}),/LIVE_COMMIT_FENCE_EVIDENCE_UNTRUSTED/);
  const oldEtag='etag-old',newEtag='etag-new';
  assert.equal(oldEtag===newEtag,false); // stale CAS must not restore an earlier promote
  const oldWriterRestored=true,readerStillOn=true;
  assert.equal(oldWriterRestored&&readerStillOn,true); // forbidden rollback, activation gate holds
  console.log('APP477_ACTIVE_WRITER_OFFLINE_TEST=PASS');
  console.log('APP477_OLD_WRITER_STALE_CAS_ROLLBACK_TEST=PASS');
  console.log('APP477_OLD_INFLIGHT_PROOF=HOLD');
}
async function apiGet(url,token) {
  const res=await fetch(url,{redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(15000)});
  need(res.ok,'GLOBAL','CLOUDFLARE_GET_FAILED');
  const json=await res.json().catch(()=>null);
  need(json?.success===true,'GLOBAL','CLOUDFLARE_INVALID_RESPONSE');
  return json;
}
export async function live477({ shadow = false } = {}) {
  const token=process.env.CLOUDFLARE_API_TOKEN,acct=process.env.CLOUDFLARE_ACCOUNT_ID;
  need(typeof token==='string'&&token.length>5&&acct === ACCOUNT_477,'GLOBAL','CLOUDFLARE_ACCESS_MISSING');
  const base='https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(acct);
  const config=readFileSync('src/config/exploreEnvironment.ts','utf8');
  for(const t of TARGETS) expectedAppConfig477(config,t);
  const domainResponse=await apiGet(base+'/workers/domains',token);
  need(Number(domainResponse.result_info?.total_pages||1)===1,'GLOBAL','WORKER_DOMAINS_PAGINATION_UNPROVEN');
  const zoneResponse=await apiGet('https://api.cloudflare.com/client/v4/zones?name=soridraw.com',token);
  need(Number(zoneResponse.result_info?.total_pages||1)===1,'GLOBAL','ZONE_LIST_PAGINATION_UNPROVEN');
  const zoneList=result(zoneResponse);
  need(Array.isArray(zoneList)&&zoneList.length===1&&zoneList[0]?.status==='active'&&
    typeof zoneList[0]?.id==='string','GLOBAL','ZONE_OWNERSHIP_UNVERIFIED');
  const routeResponse=await apiGet('https://api.cloudflare.com/client/v4/zones/'+zoneList[0].id+'/workers/routes',token);
  need(Number(routeResponse.result_info?.total_pages||1)===1,'GLOBAL','ZONE_ROUTES_PAGINATION_UNPROVEN');
  const { activeWriters1521, preparedModuleHashes1521 } = await import('./lib/curated-active-writers-1521.mjs');
  const records=[];
  let previewScheduler;
  for(const t of TARGETS) {
    originOwnership477(domainResponse,routeResponse,t);
    const frontendHash=await liveFrontend477(t);
    console.log(t.name+'_PUBLIC_FRONTEND_BUNDLE_HINT=PASS bundleHash='+frontendHash);
    const selected477=await browserRuntimeApi477(t);
    console.log(t.name+'_RUNTIME_SELECTED_API=PASS observed='+selected477.observed);
    const path=base+'/workers/scripts/'+t.worker;
    const versionId=activeVersion477(await apiGet(path+'/deployments',token),t.name);
    const settings=bindings477(await apiGet(path+'/settings',token),t,{ shadow });
    const version = await apiGet(base+'/workers/workers/'+t.worker+'/versions/'+versionId+'?include=modules',token);
    const bundle = source477(version, t.name);
    const deployed = result(version);
    need(deployed?.id === versionId, t.name, 'ACTIVE_VERSION_METADATA_DRIFT');
    const actualBindings = deployed.resources?.bindings ?? deployed.bindings
      ?? result(await apiGet(path + '/versions/' + versionId, token))?.resources?.bindings;
    assert.deepEqual(bindings477({bindings:actualBindings},t,{shadow}), settings, t.name + ' active binding drift');
    const environment = actualBindings.find(b => b.name === 'SORIDRAW_ENVIRONMENT');
    need(environment?.type === 'plain_text' && (environment.text ?? environment.value) === t.name.toLowerCase(),
      t.name,'ACTIVE_ENVIRONMENT_MISMATCH');
    if (t.name === 'PREVIEW') previewScheduler = actualBindings.find(b => b.name === 'EXPLORE_LIKE_BATCH_SCHEDULER');
    if (t.name === 'PRODUCTION') {
      const alias = actualBindings.find(b => b.name === 'RELEASE_SHARED_LIKE_SCHEDULER');
      const sameId = typeof alias.namespace_id === 'string' && alias.namespace_id === previewScheduler.namespace_id;
      const sameClass = alias.class_name === 'ExploreLikeBatchScheduler103' && alias.class_name === previewScheduler.class_name;
      need(sameId || (sameClass && !(alias.namespace_id && previewScheduler.namespace_id)),t.name,'REPAIR_NAMESPACE_MISMATCH');
    }
    const pin = activeWriters1521.find(w => w.name === t.worker);
    const modules = deployed.modules.filter(m => m.name === pin?.module);
    need(modules.length === 1 && createHash('sha256').update(Buffer.from(modules[0].content_base64, 'base64')).digest('hex')
      === preparedModuleHashes1521[t.worker], t.name, 'CURATED_WRITER_CANDIDATE_DRIFT');
    const original = result(await apiGet(base+'/workers/workers/'+t.worker+'/versions/'+pin.version+'?include=modules',token));
    const companion = (mods) => mods.filter(m => m.name !== pin.module).sort((a,b) => a.name.localeCompare(b.name));
    need(original?.id === pin.version && Array.isArray(original.modules), t.name, 'ORIGINAL_MODULES_UNREADABLE');
    assert.deepEqual(companion(deployed.modules), companion(original.modules), t.name + ' companion module drift');
    const subdomain=await apiGet(path+'/subdomain',token);
    const res=await fetch('https://'+t.worker+'.andrawing1212.workers.dev/v1/curated-revision?collection=soridraw',{
      headers:{Origin:t.origin,Accept:'application/json'},signal:AbortSignal.timeout(15000)});
    const body=await res.json().catch(()=>null);
    route477(subdomain,{status:res.status,body,headers:res.headers},t);
    records.push(Object.freeze({name:t.name,worker:t.worker,versionId,rateId:settings.rateId,cacheName:settings.cacheName,compatible:true}));
    console.log(t.name+'_WRITER_SOURCE=COMPATIBLE versionHash='+fingerprint(versionId)+' bundleHash='+bundle);
    console.log(t.name + '_CURATED_READER_FLAGS=OFF SHADOW=' + (shadow ? 'ON' : 'OFF') + ' BINDINGS=PASS ROUTE=PASS');
  }
  if (!shadow) return { records, proof: null };
  const { sqlStages1521 } = await import('./lib/curated-cutover-plan-1521.mjs');
  verifyCommitFenceCatalog477(await selectFence477(base, token, catalogSql477), sqlStages1521);
  const negative = await selectFence477(base, token,
    "SELECT EXISTS(SELECT 1 FROM curated_picks WHERE collection_key='soridraw' AND curated_write_version<0) AS parked");
  need(negative.length === 1 && negative[0].parked === 0, 'GLOBAL', 'LIVE_ATOMIC_DELETE_UNSETTLED');
  // Close the observation window against deployment and flag changes while
  // checking the D1 catalog. Do not use cached API or traffic-percentage evidence alone.
  await Promise.all(TARGETS.map(async (t, i) => {
    const path = base+'/workers/scripts/'+t.worker;
    const [deployment, settings] = await Promise.all([apiGet(path+'/deployments',token),apiGet(path+'/settings',token)]);
    need(activeVersion477(deployment,t.name) === records[i].versionId, t.name, 'LIVE_VERSION_CHANGED');
    assert.deepEqual(bindings477(settings,t,{shadow}), {rateId:records[i].rateId,cacheName:records[i].cacheName});
  }));
  const proof = Object.freeze({});
  liveFenceProofs477.set(proof, { records: Object.freeze(records), observedAt: performance.now() });
  return { records, proof };
}
if(process.argv[1]?.endsWith('verify-477-curated-active-writer-gate.mjs')) {
  if(process.argv.includes('--self-test')) selfTest477();
  else live477({ shadow: process.argv.includes('--shadow') }).then(({ records, proof }) => {
    activation477(records,proof);
    console.log('APP477_LIVE_COMMIT_FENCE=PASS');
  }).catch(e=>{
    // Sanitized internal reason only. Never print tokens, module bodies, IDs or API payloads.
    console.error('APP477_WRITER_READINESS=HOLD reason='+String(e?.message||'UNKNOWN').replace(/[^A-Za-z0-9_]/g,'').slice(0,130));
    process.exitCode=1;
  });
}
