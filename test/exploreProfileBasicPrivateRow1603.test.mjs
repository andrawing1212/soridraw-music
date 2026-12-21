// #1603: 공개 프로필 미생성/명시적 비공개(is_public=0) 계정은 사진 저장으로 공개 전환되지 않는다(격리 mock, 운영 호출 0).
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const src = readFileSync('src/services/exploreProfileBasicSave.ts', 'utf8')
  .replace(/export type[\s\S]*?\};\n\n/, '')
  .replace(/: \{[\s\S]*?\}\): BasicProfileSavePlan/, ')')
  .replace('export const planBasicProfileSave = (input', 'const planBasicProfileSave = (input');
const planBasicProfileSave = new Function(`${src}; return planBasicProfileSave;`)();

// 서버 모사: 아바타 PUT은 행을 upsert + is_public=1 (preview-worker handleProfileMediaUpload writeMediaRecovery251/upsert 경로).
function makeServer(row) {
  const calls = { avatarPut: 0 };
  return {
    row, calls,
    putAvatar() { calls.avatarPut += 1; this.row = { ...(this.row || { uid: 'u' }), avatar_url: 'x', is_public: 1 }; },
  };
}
const save = (server, hasPublicProfile) => {
  const p = planBasicProfileSave({ hasPublicProfile, nicknameChanged: false, hasAvatarBlob: true });
  if (p.avatarUpload) server.putAvatar();
  return p;
};

test('명시적 비공개 행(is_public=0, 404로 조회) 사진 저장은 PUT을 보내지 않아 비공개 유지', () => {
  const server = makeServer({ uid: 'u', is_public: 0 });
  const p = save(server, false);
  assert.equal(p.avatarUpload, false);
  assert.equal(server.calls.avatarPut, 0);
  assert.equal(server.row.is_public, 0);
});

test('행 없는 미생성 계정도 사진 PUT·행 생성 없음', () => {
  const server = makeServer(null);
  save(server, false);
  assert.equal(server.calls.avatarPut, 0);
  assert.equal(server.row, null);
});

test('공개 프로필이 있는 계정은 기존대로 사진 업로드, 닉네임은 공개 행 있을 때만 쓰기', () => {
  const server = makeServer({ uid: 'u', is_public: 1 });
  const p = save(server, true);
  assert.equal(p.avatarUpload, true);
  assert.equal(server.calls.avatarPut, 1);
  assert.equal(planBasicProfileSave({ hasPublicProfile: false, nicknameChanged: true, hasAvatarBlob: false }).publicNicknameWrite, false);
  assert.equal(planBasicProfileSave({ hasPublicProfile: true, nicknameChanged: true, hasAvatarBlob: false }).publicNicknameWrite, true);
});

test('모달·MyPage가 계획 helper와 404→hasPublicProfile=false 경로를 실제로 사용', () => {
  const modal = readFileSync('src/components/explore/ExploreProfileEditModal.tsx', 'utf8');
  assert.match(modal, /planBasicProfileSave\(/);
  assert.match(modal, /plan\.avatarUpload && avatarBlob/);
  assert.match(modal, /disabled=\{saving \|\| \(basic && !hasPublicProfile\)\}/);
  const my = readFileSync('src/pages/MyPage.tsx', 'utf8');
  assert.match(my, /status !== 404\) throw error;[\s\S]*hasPublicProfile: false/);
});

test('서버 특성 기록: 아바타 PUT 복구 경로는 is_public=1로 전환(클라이언트 차단이 유일한 보호, 서버 변경은 별도 승인 필요)', () => {
  const worker = readFileSync('cloudflare/explore-worker/canonical/preview-worker.js', 'utf8');
  const start = worker.indexOf('async function handleProfileMediaUpload(');
  const body = worker.slice(start, worker.indexOf('async function', start + 10));
  assert.match(body, /SET \$\{column\} = \?, profile_customized = 1, is_public = 1/);
  assert.match(body, /upsertPublicProfileFromFirebase\(/);
});
