// media Worker 라우트의 Origin·App Check·CORS 검사. jose 는 대역으로 바꿔 묶는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const jose = `export const createRemoteJWKSet = () => ({});
export const importX509 = async () => ({});
export const decodeProtectedHeader = token => ({ alg: 'RS256', typ: token.startsWith('ok') ? 'JWT' : 'no' });
export const jwtVerify = async () => ({ payload: { sub: 'web-app' } });`;

const built = await build({
  entryPoints: [fileURLToPath(new URL('../cloudflare/media-worker/src/index.js', import.meta.url))],
  bundle: true, write: false, format: 'esm', platform: 'neutral',
  plugins: [{ name: 'jose-stub', setup(b) {
    b.onResolve({ filter: /^jose$/ }, () => ({ path: 'jose', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: jose, loader: 'js' }));
  } }],
});
const worker = (await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'))).default;

const origin = 'https://preview.soridraw.com';
const env = { ALLOWED_ORIGINS: origin, FIREBASE_PROJECT_NUMBER: '1', FIREBASE_WEB_APP_ID: 'web-app' };
const id = '00000000-1111-4222-8333-444444444444';
const call = (headers, path = '/v1/suno-share/exampleCode123', method = 'GET') =>
  worker.fetch(new Request('https://worker.example' + path, { method, headers }), env, {});

test('route requires an allowed origin and a valid App Check token', async t => {
  const upstream = t.mock.method(globalThis, 'fetch', async () =>
    new Response(null, { status: 307, headers: { Location: '/song/' + id } }));
  assert.equal((await call({ 'X-Firebase-AppCheck': 'ok' })).status, 403);
  assert.equal((await call({ Origin: 'https://evil.example', 'X-Firebase-AppCheck': 'ok' })).status, 403);
  assert.equal((await call({ Origin: origin })).status, 401);
  assert.equal((await call({ Origin: origin, 'X-Firebase-AppCheck': 'bad' })).status, 401);
  assert.equal(upstream.mock.callCount(), 0);

  const preflight = await call({ Origin: origin }, undefined, 'OPTIONS');
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /X-Firebase-AppCheck/);

  const ok = await call({ Origin: origin, 'X-Firebase-AppCheck': 'ok' });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), origin);
  assert.deepEqual(await ok.json(), { ok: true, songId: id });
  assert.equal((await call({ Origin: origin, 'X-Firebase-AppCheck': 'ok' }, '/v1/suno-share/a%2F..%2Fb')).status, 400);
  assert.equal(upstream.mock.callCount(), 1);
});
