// LOCAL 전용 조작 막대: 합성 계정 로그인, flag 값, 합성 곡 상태.
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../../src/firebase';
import { ingestFeatureFlagValue, readFeatureFlagSnapshot } from '../../src/services/featureFlagService';
import { ACCOUNTS } from './constants.mjs';

const box = document.createElement('details');
box.id = 'local-sandbox-bar';
box.style.cssText = 'position:fixed;left:8px;top:72px;z-index:2147483647;background:#111;color:#fff;border:1px solid #f59e0b;border-radius:8px;padding:4px 8px;font:12px system-ui;max-width:92vw';
box.innerHTML = '<summary>LOCAL 격리</summary>';
const status = document.createElement('div');
const paint = () => {
  status.textContent = `계정: ${auth.currentUser?.email ?? '비로그인'} · Suno flag: ${readFeatureFlagSnapshot()?.flags['explore.sunoEmbedPlayback'] ?? 'off(기본)'}`;
};
const row = (label: string, items: [string, () => unknown][]) => {
  const line = document.createElement('div');
  line.append(label + ' ');
  for (const [text, run] of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.style.cssText = 'margin:2px;padding:4px 8px;border:1px solid #666;border-radius:6px;background:#222;color:#fff';
    button.onclick = () => { void Promise.resolve(run()).then(paint, (error) => { status.textContent = String(error); }); };
    line.append(button);
  }
  box.append(line);
};
const login = (kind: 'admin' | 'user') => signInWithEmailAndPassword(auth, ACCOUNTS[kind].email, ACCOUNTS[kind].password);
const flag = (value: string) => ingestFeatureFlagValue({ v: 1, rev: Date.now(), flags: { 'explore.sunoEmbedPlayback': value } });
// 관리자 재확인(passive 방식)과 Explore 피드 캐시 때문에, 새 기기처럼 보려면 flag 외 저장 값을 지워야 한다.
const reset = async () => {
  await signOut(auth);
  for (const key of Object.keys(localStorage)) if (!key.startsWith('soridraw_feature_flags_')) localStorage.removeItem(key);
  sessionStorage.clear();
  window.location.reload();
};
const track = async (state: string) => { await fetch('/__mock/track?id=local-track-2&state=' + state); await reset(); };
row('계정', [['관리자', () => login('admin')], ['일반', () => login('user')], ['로그아웃', () => signOut(auth)]]);
row('flag', ['off', 'admin', 'member', 'public'].map((value) => [value, () => flag(value)] as [string, () => unknown]));
row('곡2', [['공개', () => track('public')], ['비공개', () => track('private')], ['삭제', () => track('deleted')]]);
row('초기화', [['새 기기처럼(로그아웃+저장 값 삭제)', reset]]);
box.append(status);
document.body.append(box);
auth.onAuthStateChanged(paint);
