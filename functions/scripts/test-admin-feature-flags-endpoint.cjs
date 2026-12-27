// #1603: 빌드된 함수의 배포 명세에 전용 실행 계정이 들어가는지 확인한다(네트워크·Firebase 연결 없음).
// 실행: cd functions && npm run build && node --test scripts/test-admin-feature-flags-endpoint.cjs
const assert = require('node:assert/strict');
const test = require('node:test');
const { FEATURE_FLAG_SERVICE_ACCOUNT_ID } = require('../lib/adminFeatureFlagsCore.js');
const entry = require('../lib/adminFeatureFlags.js');

test('배포 명세: 전용 계정 지정, 기본 계정 아님, 함수 1개', () => {
  assert.deepEqual(Object.keys(entry), ['adminSetFeatureFlags']);
  const endpoint = entry.adminSetFeatureFlags.__endpoint;
  // firebase-tools 는 값이 비면 기본 계정으로 배포하므로 정확한 값을 고정한다.
  assert.equal(endpoint.serviceAccountEmail, 'soridraw-flags-runtime@');
  assert.deepEqual(endpoint.region, ['us-central1']);
  assert.equal(endpoint.maxInstances, 1);
});

test('계정 ID: Google 서비스 계정 ID 형식', () => {
  assert.match(FEATURE_FLAG_SERVICE_ACCOUNT_ID, /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/);
});
