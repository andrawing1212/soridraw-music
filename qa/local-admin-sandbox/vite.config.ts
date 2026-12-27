// LOCAL 관리자 시험 전용. 정식 build/배포에 쓰지 않는다. 실행은 start.mjs 로만 한다.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig, type Plugin } from 'vite';
import base from '../../vite.config';
import { API_KEY, PORTS, PROJECT_ID } from './constants.mjs';
import { localGate } from './gate.mjs';
import { readHttpsFiles } from './httpsFiles.mjs';
import { mockBackend } from './mockBackend';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const SHIMMED = ['app', 'app-check', 'auth', 'database', 'firestore', 'functions', 'remote-config'];

const CSP = [
  "default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:", "font-src 'self' data:", "media-src 'self' blob:", "connect-src 'self'",
  "frame-src 'self' https://suno.com", "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
].join('; ');

// 소스 파일은 그대로 두고, 제공되는 코드에서만 운영 식별자를 가상 값으로 바꾼다.
function isolateSource(): Plugin {
  const replacements: [RegExp, string][] = [
    [/soridraw-app-866a5/g, PROJECT_ID],
    [/AIza[0-9A-Za-z_-]{35}/g, API_KEY],
    [/1:91309780603:web:[0-9a-f]+/g, '1:000000000000:web:0000000000000000'],
    [/91309780603/g, '000000000000'],
    [/6Le6bGEtAAAAA[0-9A-Za-z_-]+/g, 'local-disabled-site-key'],
    [/@import url\("https:\/\/fonts\.googleapis\.com[^)]*\);/g, ''],
  ];
  return {
    name: 'local-isolate-source',
    enforce: 'pre',
    resolveId(id) {
      if (/^firebase(\/|$)/.test(id)) {
        const name = id.slice('firebase/'.length);
        if (!SHIMMED.includes(name)) this.error(`[LOCAL] 격리 shim 없는 Firebase 모듈: ${id}`);
        return path.join(here, 'shims', `${name}.ts`);
      }
      return null;
    },
    transform(code, id) {
      const file = id.split('?')[0].replace(/\\/g, '/');
      if (!file.startsWith(root.replace(/\\/g, '/') + '/src/')) return null;
      let next = code;
      for (const [pattern, value] of replacements) next = next.replace(pattern, value);
      // localhost·LAN 주소에는 flag 환경이 없으므로 LOCAL 에서만 'test' 로 고정한다.
      if (file.endsWith('/src/services/featureFlagService.ts')) {
        const marker = 'return getSplitFrameEnvironment() ??';
        if (!next.includes(marker)) this.error('[LOCAL] featureFlagService 환경 판별 위치가 바뀌었습니다.');
        next = next.replace(marker, "return 'test'; return getSplitFrameEnvironment() ??");
      }
      return next === code ? null : { code: next, map: null };
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const external = /<script src="https:\/\/[^"]+"><\/script>/g;
        return {
          html: html.replace(external, ''),
          tags: [
            { tag: 'script', attrs: { src: '/qa/local-admin-sandbox/guard.js' }, injectTo: 'head-prepend' },
            { tag: 'script', attrs: { type: 'module', src: '/qa/local-admin-sandbox/control.ts' }, injectTo: 'body' },
          ],
        };
      },
    },
  };
}

// Emulator 연결은 Vite proxy 를 쓰지 않고 gate 가 검사해 전달한다. 주소·키는 start.mjs 가 검증해 넘긴다.
const host = process.env.SANDBOX_HOST || '127.0.0.1';
const certDir = process.env.SANDBOX_HTTPS_CERTS;
const https = certDir ? readHttpsFiles(certDir, { root, address: host }) : null;
const gate = localGate({ root, host, cidr: process.env.SANDBOX_CIDR, key: process.env.SANDBOX_KEY, secure: Boolean(https) });

const config = mergeConfig(base, {
  root,
  envDir: here, // 저장소의 .env* 를 읽지 않는다.
  cacheDir: path.join(root, 'node_modules/.vite-local-sandbox'),
  plugins: [gate, isolateSource(), mockBackend()],
  optimizeDeps: { exclude: SHIMMED.map((name) => `firebase/${name}`), include: SHIMMED.filter((n) => !['remote-config', 'app-check'].includes(n)).map((n) => `@firebase/${n}`) },
  server: {
    port: PORTS.app,
    strictPort: true,
    headers: { 'Content-Security-Policy': CSP },
    cors: false,
    // 1차 차단은 gate 의 allowlist, 이 설정은 Vite 내부 해석에 대한 2차 차단이다.
    fs: {
      strict: true,
      allow: ['src', 'public', 'node_modules', 'qa/local-admin-sandbox', 'index.html'].map((item) => path.join(root, item)),
      deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '*service-account*.json', 'firebase-applet-config.json'],
    },
  },
});
config.server.hmr = false;
config.server.host = host;
// HTTPS 에서 proxy 가 없으면 Vite 가 HTTP/2 서버를 만든다. gate 는 HTTP/1.1(Host 헤더·upgrade) 기준이라 빈 객체로 HTTP/1.1 을 고정한다.
config.server.proxy = https ? {} : undefined;
config.server.https = https ? { cert: https.cert, key: https.key, minVersion: 'TLSv1.2' } : undefined;

export default defineConfig(config);
