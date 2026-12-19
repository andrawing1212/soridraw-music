import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

// Execute the exact outbound proxy function with synthetic Auth, AppCheck and
// Fetch boundaries: never invoke a live endpoint or charge a model request.
const source = fs.readFileSync('src/services/geminiProxyClient.ts', 'utf8');
const start = source.indexOf('async function generateContentViaFirebase(params: any): Promise<any> {');
const end = source.indexOf('\n}\n', start) + 2;
assert.ok(start >= 0 && end > start, 'outbound proxy function must be located');
const functionSource = source.slice(start, end)
  .replace('async function generateContentViaFirebase(params: any): Promise<any>', 'async function generateContentViaFirebase(params)')
  .replace(/\(error as any\)/g, 'error');

// 실제 관리자 시험 모듈(의존성 없음)을 그대로 실행한다.
const adminTrial = (() => { const m = { exports: {} }; new Function('module', 'exports', ts.transpileModule(fs.readFileSync('src/services/geminiAdminTrial.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m, m.exports); return m.exports; })();
const SUSPENDED = ['gemini-4-hydrogen', 'gemini-3.8-flash'];
const dependencies = [
  'console', 'auth', 'getFirebaseAppCheckToken', 'normalizeModelRequest',
  'readGeminiAutoModelFallback', 'readGeminiFixedModels',
  'normalizeRequestedModelChain', 'getPreFilteredCooldownSkips',
  'resolveAdaptiveSmallRepair', 'resolveLatencyModelChain', 'getGeminiModelCooldown',
  'avoidConcurrentModelProbe', 'dedupeModelSkips', 'recordGeminiAuditModelSkips',
  'acquireClientModelInFlight', 'fetch', 'CLOUD_FUNCTIONS_BASE_URL',
  'resolveGeminiFunctionName', 'GEMINI_LATENCY_POLICY', 'GEMINI_THINKING_POLICY',
  'getServerCooldownSkips', 'recordSessionModelOutcomes',
  'recordSlowSuccessModels', 'normalizeProxyError',
  'filterGeminiGeneralModels', 'INITIAL_SONG_MODEL_CHAIN', 'takeGeminiTrial', 'captureGeminiDiagBody', 'resolveAdminTrialModels', 'readGeminiRawFixedModels',
];
const factory = new Function(...dependencies, functionSource + '\nreturn generateContentViaFirebase;');

// 기존 순서 보존 검증은 정책과 무관한 메커니즘이므로 항등 필터를 쓰고, 정지 정책은 아래 전용 테스트가 실제 정책으로 검증한다.
const identityFilter = (models) => [...models];
async function runCase({ suspend = false, filteredFixed = null, auto, fixed = ['gemini-3.8-flash'], context = 'generateSong', cooldown = null, primary = 'gemini-3.7-flash' }) {
  const outbound = [];
  const boundary = {
    console: { info() {}, warn() {} },
    auth: { currentUser: { uid: 'synthetic-user', async getIdToken() { return 'fake-token'; } } },
    async getFirebaseAppCheckToken() { return null; },
    normalizeModelRequest: (params) => ({ ...params }),
    readGeminiAutoModelFallback: () => auto,
    readGeminiFixedModels: () => filteredFixed || (suspend ? fixed.filter((m) => !SUSPENDED.includes(m)) : fixed),
    normalizeRequestedModelChain: (meta, params) => [params.model, ...(meta.modelChain || [])],
    getPreFilteredCooldownSkips: () => [],
    resolveAdaptiveSmallRepair: () => null,
    resolveLatencyModelChain: (meta, params) => [params.model, ...(meta.modelChain || [])],
    getGeminiModelCooldown: (model) => typeof cooldown === 'function' ? cooldown(model) : cooldown,
    avoidConcurrentModelProbe: (models) => ({ modelChain: models, skips: [] }),
    dedupeModelSkips: (skips) => skips,
    recordGeminiAuditModelSkips() {},
    acquireClientModelInFlight: () => () => {},
    async fetch(url, options) {
      assert.equal(url, 'https://example.invalid/mock-function');
      outbound.push(JSON.parse(options.body));
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        async json() { return { ok: true, text: '{}' }; },
      };
    },
    CLOUD_FUNCTIONS_BASE_URL: 'https://example.invalid',
    resolveGeminiFunctionName: () => 'mock-function',
    GEMINI_LATENCY_POLICY: 'bounded-v1',
    GEMINI_THINKING_POLICY: 'synthetic-only',
    getServerCooldownSkips: () => [],
    recordSessionModelOutcomes() {},
    recordSlowSuccessModels() {},
    normalizeProxyError: () => new Error('unexpected proxy failure'),
    filterGeminiGeneralModels: suspend ? (models) => models.filter((m) => !SUSPENDED.includes(m)) : identityFilter,
    INITIAL_SONG_MODEL_CHAIN: ['gemini-3.5-flash-lite'],
    takeGeminiTrial: adminTrial.takeGeminiTrial,
    captureGeminiDiagBody: adminTrial.captureGeminiDiagBody,
    resolveAdminTrialModels: adminTrial.resolveAdminTrialModels,
    readGeminiRawFixedModels: () => fixed,
  };
  const generate = factory(...dependencies.map((key) => boundary[key]));
  const params = {
    model: primary,
    __soridrawMeta: {
      context,
      modelChain: ['gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'],
    },
  };
  return { outbound, promise: generate(params) };
}

for (const context of [
  'generateSong', 'generateSong v2', 'generateSongCompactFallback',
  'languageMixLockedWholeRewrite', 'smallRepair',
]) {
  test('manual singleton is authoritative for ' + context, async () => {
    const { outbound, promise } = await runCase({ auto: false, context });
    await promise;
    assert.equal(outbound.length, 1);
    assert.deepEqual(outbound[0].modelChain, ['gemini-3.8-flash']);
    assert.equal(outbound[0].request.model, 'gemini-3.8-flash');
  });
}

test('fixed-model daily exhaustion makes zero outbound calls', async () => {
  const { outbound, promise } = await runCase({
    auto: false,
    cooldown: { reason: 'daily_quota_exhausted', remainingMs: 60_000 },
  });
  await assert.rejects(promise, (error) => error.status === 429 && /GEMINI_RATE_LIMITED/.test(error.message));
  assert.equal(outbound.length, 0);
});

test('automatic mode does not inherit the remembered manual model', async () => {
  const { outbound, promise } = await runCase({ auto: true });
  await promise;
  assert.equal(outbound.length, 1);
  assert.equal(outbound[0].request.model, 'gemini-3.7-flash');
  assert.ok(outbound[0].modelChain.length > 1);
});

test('ordered manual selection is authoritative across all paths', async () => {
  const fixed = ['gemini-3.1-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash'];
  for (const context of ['generateSong', 'generateSong v2', 'generateSongCompactFallback', 'languageMixLockedWholeRewrite', 'smallRepair']) {
    const { outbound, promise } = await runCase({ auto: false, fixed, context });
    await promise;
    assert.equal(outbound.length, 1);
    assert.deepEqual(outbound[0].modelChain, fixed);
    assert.equal(outbound[0].request.model, fixed[0]);
  }
});
test('manual daily exhausted model skips to the next selected model only', async () => {
  const fixed = ['gemini-3.1-flash-lite', 'gemini-3.6-flash'];
  const { outbound, promise } = await runCase({ auto: false, fixed, cooldown: model => model === fixed[0] ? {reason:'daily_quota_exhausted'} : null });
  await promise;
  assert.deepEqual(outbound[0].modelChain, [fixed[1]]);
  assert.equal(outbound[0].request.model, fixed[1]);
});
test('all ordered manual models exhausted makes zero outbound calls', async () => {
  const { outbound, promise } = await runCase({ auto:false, fixed:['gemini-3.1-flash-lite','gemini-3.6-flash'], cooldown:{reason:'daily_quota_exhausted'} });
  await assert.rejects(promise, error => error.status === 429);
  assert.equal(outbound.length,0);
});
test('profile hydration and UI keep ordered local selection and manual Hydrogen', () => {
  const prefs = fs.readFileSync('src/services/geminiModelPreferences.ts', 'utf8');
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  const myPage = fs.readFileSync('src/pages/MyPage.tsx', 'utf8');
  assert.ok(prefs.includes("'generationPreferences.fixedModels': entry.target.models"));
  assert.ok(app.includes('hydrateGeminiSelection(currentUser.uid, data.generationPreferences, isServerSnapshot && !docSnap.metadata.hasPendingWrites)'));
  assert.ok(app.includes('hydrateGeminiSelection(currentUser.uid, cachedUserProfileForRefresh.generationPreferences, false)'));
  assert.ok(myPage.includes('toggleGeminiSelectionModel(current, value)'));
  assert.ok(myPage.includes('API 생성 적용 순서'));
  assert.ok(myPage.includes('적용 불가'));
  assert.ok(myPage.includes('isGeminiGeneralModelAvailable(option.id)'));
  assert.ok(!myPage.includes('설정 저장 중…'));
});


// Execute the actual TypeScript preference authority with only local storage,
// auth, event and Firestore write boundaries mocked. No network.
const prefSource = fs.readFileSync('src/services/geminiModelPreferences.ts','utf8');
const js = ts.transpileModule(prefSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const first='gemini-3.5-flash-lite', second='gemini-3.1-flash-lite', third='gemini-3.8-flash', fourth='gemini-3.6-flash';
const uid='synthetic-user';
const selection=(auto,...models)=>({auto,models});
const profile=v=>({autoModelFallback:v.auto,fixedModel:v.models[0],fixedModels:v.models});
const availability = (()=>{const m={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync('src/services/geminiModelAvailability.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);return m.exports;})();
function preferenceHarness(storage=new Map(), options={}) {
  const writes=[], events=[], deferred=[];
  const auth={currentUser:{uid}};
  const localStorage={
    getItem:k=>storage.get(k)??null,
    setItem:(k,v)=>storage.set(k,v),
    removeItem:k=>storage.delete(k),
  };
  const window={localStorage,dispatchEvent:e=>events.push(e.type)};
  const module={exports:{}};
  function require(name) {
    if(name==='../firebase') return {auth,db:{}};
    if(name==='./geminiModelAvailability') return options.realPolicy ? availability : {filterGeminiGeneralModels:m=>[...m],isGeminiGeneralModelAvailable:()=>true,GEMINI_MANUAL_MODEL_MAX:4};
    if(name==='../lib/firestoreMeasured') return {
      doc:(_,collection,id)=>({collection,id}),
      updateDoc:(ref,data)=>{
        writes.push({ref,data});
        if(options.defer) return new Promise((resolve,reject)=>deferred.push({resolve,reject}));
        if(options.fail) return Promise.reject(new Error('mock denied'));
        return Promise.resolve();
      },
    };
    throw Error('unexpected dependency '+name);
  }
  new Function('require','module','exports','window','CustomEvent','console',js)(
    require,module,module.exports,window,class {constructor(type,opts){this.type=type;this.detail=opts.detail;}},{error(){},warn(){}});
  return {api:module.exports,auth,writes,events,deferred,storage};
}
test('ordered toggle appends, removes, reappends, keeps one and caps four',()=>{
  const {api}=preferenceHarness();
  const toggle=api.toggleGeminiSelectionModel;
  let v=selection(false,second);
  v=toggle(v,fourth); v=toggle(v,third); v=toggle(v,fourth); v=toggle(v,fourth);
  assert.deepEqual(v,selection(false,second,third,fourth));
  assert.deepEqual(toggle(selection(false,second),second),selection(false,second));
  v = toggle(v,'gemini-4-hydrogen');
  assert.deepEqual(v,selection(false,second,third,fourth,'gemini-4-hydrogen'));
  assert.deepEqual(toggle(v,first),v);
  assert.deepEqual(toggle(v,'gemini-unknown'),v);
  assert.deepEqual(toggle(selection(true,second),third),selection(true,second));
});
test('legacy single value, malformed list, mirror mismatch and ordered list hydration',()=>{
  const {api}=preferenceHarness();
  assert.deepEqual(api.normalizeGeminiSelection({autoModelFallback:false,fixedModel:fourth}),selection(false,fourth));
  assert.deepEqual(api.normalizeGeminiSelection({autoModelFallback:false,fixedModel:second,fixedModels:[second,third,second]}),selection(false,second));
  assert.deepEqual(api.normalizeGeminiSelection({autoModelFallback:false,fixedModel:fourth,fixedModels:[second,third]}),selection(false,fourth));
  assert.deepEqual(api.normalizeGeminiSelection(profile(selection(false,second,fourth,third))),selection(false,second,fourth,third));
});
test('ten clicks cost W0; one dirty lifecycle flush writes the complete final selection W1',async()=>{
  const {api,writes}=preferenceHarness();
  api.hydrateGeminiSelection(uid,profile(selection(true,first)),true);
  api.stageGeminiSelection(uid,selection(false,first));
  for(let i=0;i<10;i++) api.stageGeminiSelection(uid,selection(false,...(i%2?[second,fourth]:[third,first])));
  assert.deepEqual(api.readGeminiFixedModels(uid),[second,fourth]);
  assert.equal(writes.length,0);
  await Promise.all([api.flushGeminiSelection(uid),api.flushGeminiSelection(uid)]);
  assert.equal(writes.length,1);
  assert.deepEqual(writes[0].data['generationPreferences.fixedModels'],[second,fourth]);
  assert.equal(writes[0].data['generationPreferences.fixedModel'],second);
  assert.equal(writes[0].data['generationPreferences.autoModelFallback'],false);
  api.hydrateGeminiSelection(uid,profile(selection(false,second,fourth)),true);
  await api.flushGeminiSelection(uid);
  assert.equal(writes.length,1);
});
test('unchanged navigation and revert to confirmed selection cost W0',async()=>{
  const {api,writes}=preferenceHarness();
  const old=selection(false,second,fourth);
  api.hydrateGeminiSelection(uid,profile(old),true);
  await api.flushGeminiSelection(uid);
  api.stageGeminiSelection(uid,selection(true,third));
  api.stageGeminiSelection(uid,old);
  await api.flushGeminiSelection(uid);
  assert.equal(writes.length,0);
});
test('unverified exit requests existing authority; server confirmation flushes once',async()=>{
  const {api,writes,events}=preferenceHarness();
  api.stageGeminiSelection(uid,selection(false,second));
  await api.flushGeminiSelection(uid);
  assert.equal(writes.length,0);
  assert.ok(events.includes(api.GEMINI_SELECTION_VERIFY_EVENT));
  api.hydrateGeminiSelection(uid,profile(selection(true,first)),true);
  await Promise.resolve();
  assert.equal(writes.length,1);
});
test('reload recovers dirty intent only if server base unchanged; confirmed target costs W0',async()=>{
  const storage=new Map();
  const a=preferenceHarness(storage);
  const base=selection(false,first), target=selection(false,second,fourth);
  a.api.hydrateGeminiSelection(uid,profile(base),true);
  a.api.stageGeminiSelection(uid,target);
  const b=preferenceHarness(new Map(storage));
  b.api.hydrateGeminiSelection(uid,profile(target),true);
  await Promise.resolve();
  assert.equal(b.writes.length,0);
  const c=preferenceHarness(storage);
  assert.deepEqual(c.api.readGeminiSelection(uid),target);
  c.api.hydrateGeminiSelection(uid,profile(base),true);
  await Promise.resolve();
  assert.equal(c.writes.length,1);
});
test('stale offline draft cannot overwrite a changed verified server value',async()=>{
  const a=preferenceHarness();
  a.api.hydrateGeminiSelection(uid,profile(selection(false,first)),true);
  a.api.stageGeminiSelection(uid,selection(false,second));
  const b=preferenceHarness(a.storage);
  b.api.hydrateGeminiSelection(uid,profile(selection(false,fourth)),true);
  await b.api.flushGeminiSelection(uid);
  assert.equal(b.writes.length,0);
  assert.deepEqual(b.api.readGeminiSelection(uid),selection(false,fourth));
  assert.ok(b.api.readGeminiSelectionError(uid));
});
test('cached and optimistic snapshots do not erase a newer dirty selection',()=>{
  const {api,writes}=preferenceHarness();
  api.hydrateGeminiSelection(uid,profile(selection(false,first)),true);
  api.stageGeminiSelection(uid,selection(false,second,third));
  api.hydrateGeminiSelection(uid,profile(selection(true,fourth)),false);
  assert.deepEqual(api.readGeminiSelection(uid),selection(false,second,third));
  assert.equal(writes.length,0);
});
test('older acknowledgement does not clear newer intent; duplicate boundary suppressed',async()=>{
  const {api,writes,deferred}=preferenceHarness(new Map(),{defer:true});
  api.hydrateGeminiSelection(uid,profile(selection(false,first)),true);
  api.stageGeminiSelection(uid,selection(false,second));
  const pending=api.flushGeminiSelection(uid);
  api.stageGeminiSelection(uid,selection(false,third,fourth));
  await api.flushGeminiSelection(uid);
  assert.equal(writes.length,1);
  api.hydrateGeminiSelection(uid,profile(selection(false,second)),true);
  deferred[0].resolve(); await pending; await Promise.resolve();
  assert.equal(writes.length,2);
  assert.deepEqual(api.readGeminiSelection(uid),selection(false,third,fourth));
  api.hydrateGeminiSelection(uid,profile(selection(false,third,fourth)),true);
  deferred[1].resolve(); await Promise.resolve();
  await api.flushGeminiSelection(uid);
  assert.equal(writes.length,2);
});
test('failed write keeps intent; no automatic retry from ordinary snapshot',async()=>{
  const {api,writes}=preferenceHarness(new Map(),{fail:true});
  api.hydrateGeminiSelection(uid,profile(selection(false,first)),true);
  api.stageGeminiSelection(uid,selection(false,second));
  await api.flushGeminiSelection(uid);
  api.hydrateGeminiSelection(uid,profile(selection(false,first)),true);
  assert.equal(writes.length,1);
  assert.deepEqual(api.readGeminiSelection(uid),selection(false,second));
  assert.ok(api.readGeminiSelectionError(uid));
});
test('stale tab token cannot write or clear a newer tab draft; wrong UID is blocked',async()=>{
  const a=preferenceHarness();
  a.api.hydrateGeminiSelection(uid,profile(selection(false,first)),true);
  a.api.stageGeminiSelection(uid,selection(false,second));
  const b=preferenceHarness(a.storage);
  b.api.stageGeminiSelection(uid,selection(false,third));
  await a.api.flushGeminiSelection(uid);
  assert.equal(a.writes.length,0);
  b.auth.currentUser={uid:'another-user'};
  await b.api.flushGeminiSelection(uid);
  assert.equal(b.writes.length,0);
  assert.deepEqual(b.api.readGeminiSelection(uid),selection(false,third));
});

const hydrogen='gemini-4-hydrogen';
test('Hydrogen manual singleton and ordered chain are authoritative; auto never inherits it',async()=>{
  for(const context of ['generateSong','languageMixLockedWholeRewrite','smallRepair']){
    const one=await runCase({auto:false,fixed:[hydrogen],context});
    await one.promise;
    assert.deepEqual(one.outbound[0].modelChain,[hydrogen]);
    assert.equal(one.outbound[0].request.model,hydrogen);
    const ordered=await runCase({auto:false,fixed:[second,hydrogen],context});
    await ordered.promise;
    assert.deepEqual(ordered.outbound[0].modelChain,[second,hydrogen]);
    const auto=await runCase({auto:true,fixed:[hydrogen],context});
    await auto.promise;
    assert.ok(!auto.outbound[0].modelChain.includes(hydrogen));
  }
  const exhausted=await runCase({auto:false,fixed:[hydrogen],cooldown:{reason:'daily_quota_exhausted'}});
  await assert.rejects(exhausted.promise,e=>e.status===429);
  assert.equal(exhausted.outbound.length,0);
});
test('Hydrogen preference clicks W0, flush W1, reload and revert W0',async()=>{
  const {api,writes,storage}=preferenceHarness();
  const base=selection(false,first), target=selection(false,hydrogen,second);
  api.hydrateGeminiSelection(uid,profile(base),true);
  api.stageGeminiSelection(uid,target);
  api.stageGeminiSelection(uid,base);
  await api.flushGeminiSelection(uid);
  assert.equal(writes.length,0);
  api.stageGeminiSelection(uid,target);
  assert.equal(writes.length,0);
  await api.flushGeminiSelection(uid);
  assert.equal(writes.length,1);
  assert.deepEqual(writes[0].data['generationPreferences.fixedModels'],target.models);
  api.hydrateGeminiSelection(uid,profile(target),true);
  const reload=preferenceHarness(storage);
  assert.deepEqual(reload.api.readGeminiSelection(uid),target);
  reload.api.hydrateGeminiSelection(uid,profile(target),true);
  await reload.api.flushGeminiSelection(uid);
  assert.equal(reload.writes.length,0);
});
test('Hydrogen request config removes unsupported sampling and thinking budget without losing schema',()=>{
  const i=source.indexOf('function normalizeModelRequest('), j=source.indexOf('\n}\n',i)+2;
  const compiled=ts.transpileModule(source.slice(i,j),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const normalize=new Function(compiled+'\nreturn normalizeModelRequest;')();
  const config={temperature:0.7,topP:0.9,topK:20,thinkingConfig:{thinkingLevel:'MINIMAL',thinkingBudget:100},responseSchema:{type:'OBJECT'}};
  const result=normalize({model:hydrogen,config});
  assert.deepEqual(result.config,{thinkingConfig:{thinkingLevel:'MEDIUM'},responseSchema:{type:'OBJECT'}});
  assert.equal(config.thinkingConfig.thinkingBudget,100);
  assert.equal(normalize({model:hydrogen,config:{thinkingConfig:{thinkingLevel:'LOW'}}}).config.thinkingConfig.thinkingLevel,'LOW');
});

test('automatic mode replaces a stale Hydrogen/3.8 primary with the default model at the send boundary',async()=>{
  for (const stale of [hydrogen,'gemini-3.8-flash']) {
    const c=await runCase({auto:true,primary:stale,suspend:true});
    await c.promise;
    assert.equal(c.outbound[0].request.model,'gemini-3.5-flash-lite');
  }
});
test('automatic requested chain excludes stale Hydrogen entries',()=>{
  const i=source.indexOf('function normalizeRequestedModelChain('), j=source.indexOf('\n}\n',i)+2;
  const compiled=ts.transpileModule(source.slice(i,j),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const normalize=new Function('filterGeminiGeneralModels',compiled+'\nreturn normalizeRequestedModelChain;')(availability.filterGeminiGeneralModels);
  assert.deepEqual(normalize({modelChain:[hydrogen,'gemini-3.8-flash',second]},{model:first}),[first,second]);
});

test('suspended models: stale order keeps the rest, all-suspended falls back to default, no Firestore write on read',()=>{
  const storage=new Map();
  storage.set('soridraw.geminiSelection.v2.'+uid,JSON.stringify(selection(false,'gemini-4-hydrogen',second,'gemini-3.8-flash',fourth)));
  const {api,writes}=preferenceHarness(storage,{realPolicy:true});
  assert.deepEqual(api.readGeminiSelection(uid),selection(false,second,fourth));
  assert.deepEqual(api.readGeminiFixedModels(uid),[second,fourth]);
  storage.set('soridraw.geminiSelection.v2.'+uid,JSON.stringify(selection(false,'gemini-4-hydrogen','gemini-3.8-flash')));
  const h2=preferenceHarness(storage,{realPolicy:true});
  assert.deepEqual(h2.api.readGeminiSelection(uid),selection(false,first));
  assert.equal(writes.length+h2.writes.length,0);
});
test('suspended models cannot be toggled on and manual cap is three',()=>{
  const {api}=preferenceHarness(new Map(),{realPolicy:true});
  const toggle=api.toggleGeminiSelectionModel;
  const v=selection(false,first);
  assert.deepEqual(toggle(v,'gemini-4-hydrogen'),v);
  assert.deepEqual(toggle(v,'gemini-3.8-flash'),v);
  assert.deepEqual(toggle(toggle(v,second),fourth),selection(false,first,second,fourth));
});

test('admin trial token keeps a suspended manual single; ordinary requests still filter it', async () => {
  for (const model of ['gemini-4-hydrogen', 'gemini-3.8-flash']) {
    adminTrial.setGeminiTrial('synthetic-user', true);
    const trial = await runCase({ auto: false, fixed: [model], suspend: true });
    await trial.promise;
    assert.deepEqual(trial.outbound[0].modelChain, [model]);
    assert.equal(trial.outbound[0].request.model, model);
    assert.equal(trial.outbound[0].adminSongTrial, true);
    adminTrial.setGeminiTrial('synthetic-user', false);
    // 토큰 없는 일반 요청: 필터 목록(boundary가 정책 필터를 적용)만 사용되며 정지 모델은 전송되지 않는다.
    const ordinary = await runCase({ auto: false, fixed: [model], suspend: true, filteredFixed: ['gemini-3.5-flash-lite'] });
    await ordinary.promise;
    assert.deepEqual(ordinary.outbound[0].modelChain, ['gemini-3.5-flash-lite']);
    assert.equal(ordinary.outbound[0].adminSongTrial, undefined);
  }
});
test('admin trial bypass is limited to song contexts, single model and valid token; auto mode never bypasses', async () => {
  adminTrial.setGeminiTrial('synthetic-user', true);
  const repair = await runCase({ auto: false, fixed: ['gemini-4-hydrogen'], suspend: true, context: 'smallRepair', filteredFixed: ['gemini-3.5-flash-lite'] });
  await repair.promise;
  assert.deepEqual(repair.outbound[0].modelChain, ['gemini-3.5-flash-lite']);
  const multi = await runCase({ auto: false, fixed: ['gemini-4-hydrogen', 'gemini-3.6-flash'], suspend: true, filteredFixed: ['gemini-3.6-flash'] });
  await multi.promise;
  assert.deepEqual(multi.outbound[0].modelChain, ['gemini-3.6-flash']);
  adminTrial.setGeminiTrial('synthetic-user', false);
  const expired = await runCase({ auto: false, fixed: ['gemini-4-hydrogen'], suspend: true, filteredFixed: ['gemini-3.5-flash-lite'] });
  await expired.promise;
  assert.deepEqual(expired.outbound[0].modelChain, ['gemini-3.5-flash-lite']);
  adminTrial.setGeminiTrial('synthetic-user', true);
  const auto = await runCase({ auto: true, fixed: ['gemini-4-hydrogen'], primary: 'gemini-4-hydrogen', suspend: true });
  await auto.promise;
  assert.equal(auto.outbound[0].request.model, 'gemini-3.5-flash-lite');
  adminTrial.setGeminiTrial('synthetic-user', false);
});
test('diagnostic capture arming also keeps the suspended manual single for the captured request', async () => {
  adminTrial.armGeminiDiagCapture('synthetic-user', true);
  const c = await runCase({ auto: false, fixed: ['gemini-3.8-flash'], suspend: true });
  await c.promise;
  assert.equal(c.outbound[0].request.model, 'gemini-3.8-flash');
  assert.equal(adminTrial.readGeminiDiagCapture('synthetic-user')?.model, 'gemini-3.8-flash');
  adminTrial.armGeminiDiagCapture('synthetic-user', false);
});
test('only the proxy admin gate calls the raw selection reader', () => {
  for (const f of fs.readdirSync('src', { recursive: true }).filter((x) => /.(ts|tsx)$/.test(x) && fs.statSync('src/' + x).isFile())) {
    const text = fs.readFileSync('src/' + f, 'utf8');
    if (!text.includes('readGeminiRawFixedModels')) continue;
    assert.ok(/geminiModelPreferences.ts$|geminiProxyClient.ts$/.test(f), f);
  }
});
