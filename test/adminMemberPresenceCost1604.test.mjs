import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createAdminPresenceBatchCursor,createAdminPresenceInitialGate,startAdminPresenceRefresh,createAdminPresenceRequestGate} from '../src/lib/adminPresenceRequest1604.ts';

test('loaded source cohorts are stable, deduplicated and bounded regardless of presentation sort',()=>{
  const cursor=createAdminPresenceBatchCursor();
  const ids=Array.from({length:18},(_,i)=>'u'+i);
  assert.deepEqual(cursor.next([...ids,ids[0]]),[...ids].sort());
  assert.deepEqual(cursor.next([...ids].reverse()),[...ids].sort());
  assert.deepEqual(cursor.next(ids,'u17'),['u17']);
  assert.deepEqual(cursor.next(ids,'not-loaded'),[]);
});
test('over 50 loaded members are visited in one bounded batch per refresh',()=>{
  const cursor=createAdminPresenceBatchCursor();
  const ids=Array.from({length:121},(_,i)=>String(i).padStart(3,'0'));
  const first=cursor.next(ids), second=cursor.next(ids), third=cursor.next(ids);
  assert.deepEqual([first.length,second.length,third.length],[50,50,21]);
  assert.equal(new Set([...first,...second,...third]).size,121);
  assert.deepEqual(cursor.next(ids),first);
  cursor.reset();
  assert.deepEqual(cursor.next(ids,'120'),['120']);
  assert.deepEqual(cursor.next(ids),first);
});
test('initial request occurs once per authorized session; disabled and not-ready do not consume it',()=>{
  const initial=createAdminPresenceInitialGate();
  assert.equal(initial.take(1,false,true),false);
  assert.equal(initial.take(1,true,false),false);
  assert.equal(initial.take(1,true,true),true);
  for(let i=0;i<100;i++)assert.equal(initial.take(1,true,true),false);
  assert.equal(initial.take(2,true,true),true);
});
test('interval changes do not fetch, hidden tabs skip, OFF entirely disables polling',()=>{
  let calls=0, visible=true, nextId=0;
  const callbacks=new Map();
  const timer={setInterval(fn,ms){const id=++nextId;callbacks.set(id,{fn,ms});return id;},clearInterval(id){callbacks.delete(id)}};
  let stop=startAdminPresenceRefresh(0,()=>visible,()=>calls++,timer);
  assert.equal(callbacks.size,0);stop();
  stop=startAdminPresenceRefresh(60_000,()=>visible,()=>calls++,timer);
  assert.equal(calls,0);
  const tick=()=>[...callbacks.values()].forEach(({fn})=>fn());
  tick();assert.equal(calls,1);
  visible=false;tick();assert.equal(calls,1);
  visible=true;assert.equal(calls,1); // visibility itself is not a trigger
  stop();assert.equal(callbacks.size,0);
  stop=startAdminPresenceRefresh(30_000,()=>visible,()=>calls++,timer);
  assert.equal(calls,1);tick();assert.equal(calls,2);stop();
});
test('same admin scope cannot queue additional calls while one request is in flight',async()=>{
  const gate=createAdminPresenceRequestGate();
  let count=0, release;
  const first=gate.request('admin:0',async()=>{count++;await new Promise(r=>release=r);});
  for(let i=0;i<100;i++)await gate.request('admin:0',async()=>{count++});
  release();await first;assert.equal(count,1);
});
test('page wiring separates filters, sorting, date, pagination and visibility from server effects',()=>{
  const src=readFileSync(new URL('../src/pages/AdminUserManagementPage.tsx',import.meta.url),'utf8');
  const start=src.indexOf('const fetchPresence = useCallback');
  const end=src.indexOf('const presenceDisplayMode',start);
  const wiring=src.slice(start,end);
  assert.match(wiring,/presenceBatchCursor\.current\.next\(latestUsers\.current\.map/);
  assert.match(wiring,/\}, \[isAdmin, auth\.currentUser\?\.uid\]\)/);
  assert.match(wiring,/presenceInitialGate\.current\.take/);
  assert.match(wiring,/startAdminPresenceRefresh\(presenceRefreshIntervalMs/);
  assert.doesNotMatch(wiring,/visibleUsers|filteredUsers|filters\.|searchTerm|dateRange|displaySort|pageSize|pageIndex|visibilitychange/);
  assert.match(src,/onClick=\{\(\)=>void fetchPresence\(selectedUser\.uid\)\}/);
});
