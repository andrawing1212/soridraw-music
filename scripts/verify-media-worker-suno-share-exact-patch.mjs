// 사용: node scripts/verify-media-worker-suno-share-exact-patch.mjs <활성 모듈> <패치 결과>
// 패치 전/후 운영 번들을 그대로 import 해 비교 (외부 네트워크 0 — fetch 전부 대역).
import assert from 'node:assert/strict';
import { generateKeyPairSync, createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [oldPath, newPath] = process.argv.slice(2);
const load = async (p, tag) => (await import('data:text/javascript;base64,' + Buffer.from(readFileSync(p, 'utf8') + `\n//${tag}`).toString('base64'))).default;

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (sub) => {
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: 'RS256', typ: 'JWT', kid: 'k1' })}.${b64({ sub, aud: ['projects/1'], iss: 'https://firebaseappcheck.googleapis.com/1', iat: now, exp: now + 600 })}`;
  return `${body}.${createSign('RSA-SHA256').update(body).sign(privateKey).toString('base64url')}`;
};

const songId = '00000000-1111-4222-8333-444444444444';
const upstreamCalls = [];
let location = `/song/${songId}`;
globalThis.fetch = async (input) => {
  const url = String(input?.url ?? input);
  if (url.startsWith('https://firebaseappcheck.googleapis.com/')) return Response.json({ keys: [jwk] });
  upstreamCalls.push(url);
  return new Response(null, { status: 307, headers: { Location: location } });
};

const origin = 'https://soridraw.com';
const env = { ALLOWED_ORIGINS: origin, FIREBASE_PROJECT_ID: 'p', FIREBASE_PROJECT_NUMBER: '1', FIREBASE_WEB_APP_ID: 'web-app', ARCHIVE_MIN_AGE_DAYS: '14' };
const snap = async (worker, method, path, headers = {}) => {
  const res = await worker.fetch(new Request('https://w.example' + path, { method, headers }), env, { waitUntil() {} });
  return { status: res.status, headers: [...res.headers].sort(), body: await res.text() };
};

const before = await load(oldPath, 'old');
const after = await load(newPath, 'new');

// 1) 기존 라우트 응답 동일
const same = [
  ['GET', '/health', { Origin: origin }], ['GET', '/health', {}], ['OPTIONS', '/health', { Origin: origin }],
  ['GET', '/health', { Origin: 'https://evil.example' }], ['GET', '/v1/catalog/musicNote', {}], ['GET', '/v1/catalog/musicNote', { Origin: origin }],
  ['POST', '/v1/archive/resolve', { Origin: origin }], ['GET', '/v1/media/x', { Origin: origin }], ['HEAD', '/v1/media/x', {}],
  ['GET', '/nope', { Origin: origin }], ['POST', '/v1/suno-share/abc', { Origin: origin }],
];
for (const [m, p, h] of same) assert.deepEqual(await snap(after, m, p, h), await snap(before, m, p, h), `${m} ${p}`);
console.log(`PASS 기존 라우트 ${same.length}건 응답 동일`);

// 2) 새 라우트
const good = jwt('web-app');
const call = (headers, path = '/v1/suno-share/exampleCode123', method = 'GET') => snap(after, method, path, headers);
assert.equal((await snap(before, 'GET', '/v1/suno-share/exampleCode123', { Origin: origin })).status, 404);
assert.equal((await call({ 'X-Firebase-AppCheck': good })).status, 403);
assert.equal((await call({ Origin: 'https://evil.example', 'X-Firebase-AppCheck': good })).status, 403);
assert.equal((await call({ Origin: origin })).status, 401);
assert.equal((await call({ Origin: origin, 'X-Firebase-AppCheck': 'bad' })).status, 401);
assert.equal((await call({ Origin: origin, 'X-Firebase-AppCheck': jwt('other-app') })).status, 401);
assert.equal(upstreamCalls.length, 0);
const preflight = await call({ Origin: origin }, undefined, 'OPTIONS');
assert.equal(preflight.status, 204);
assert.match(Object.fromEntries(preflight.headers)['access-control-allow-headers'], /X-Firebase-AppCheck/);
const ok = await call({ Origin: origin, 'X-Firebase-AppCheck': good });
assert.equal(ok.status, 200);
assert.deepEqual(JSON.parse(ok.body), { ok: true, songId });
assert.equal(Object.fromEntries(ok.headers)['access-control-allow-origin'], origin);
assert.equal(Object.fromEntries(ok.headers)['cache-control'], 'no-store');
assert.equal((await call({ Origin: origin, 'X-Firebase-AppCheck': good }, '/v1/suno-share/a%2F..%2Fb')).status, 400);
assert.deepEqual(upstreamCalls, ['https://suno.com/s/exampleCode123']);
console.log('PASS 새 라우트 403/401/204/200/400, 외부 요청 1건(suno.com/s/ 고정)');

// 상대 경로는 /s/ 아래로 해석되고 대문자 경로는 거부, 절대 주소는 허용
for (const [i, [value, status]] of [[`song/${songId}`, 404], [`embed/${songId}`, 404], [`https://suno.com/SONG/${songId}`, 404],
  [`https://suno.com/song/${songId}`, 200], [`https://suno.com/embed/${songId}`, 200]].entries()) {
  location = value;
  assert.equal((await call({ Origin: origin, 'X-Firebase-AppCheck': good }, `/v1/suno-share/location${i}`)).status, status, value);
}
console.log('PASS Location 해석 실패 3건·정상 2건');

// 3) 추가된 라우트 판정은 1개뿐
const routes = (p) => readFileSync(p, 'utf8').match(/url\.pathname(?:\.startsWith\([^)]*\)| === "[^"]*")/g);
const added = routes(newPath).filter((r) => !routes(oldPath).includes(r));
assert.deepEqual(added, ['url.pathname.startsWith("/v1/suno-share/")']);
assert.equal(routes(newPath).length, routes(oldPath).length + 1);
console.log('PASS 추가 라우트 1개');
