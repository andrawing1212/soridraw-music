// 사용: node qa/local-admin-sandbox/start.mjs   (같은 Wi-Fi 모바일 시험은 SANDBOX_LAN=1 또는 SANDBOX_LAN=<PC 사설 IP>)
// 필요: Java 21(JAVA_HOME), firebase CLI. 유료 자원·운영 로그인 불필요.
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveCa } from './caServer.mjs';
import { PORTS, PROJECT_ID } from './constants.mjs';
import { readHttpsFiles } from './httpsFiles.mjs';
import { selectLanAddress } from './lanAddress.mjs';
import { seed } from './seed.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const host = '127.0.0.1';
// 주소 선택과 포트 확인은 아무것도 띄우기 전에 한다. 하나라도 실패하면 실행하지 않는다.
const lan = process.env.SANDBOX_LAN ? selectLanAddress(process.env.SANDBOX_LAN) : null;
const certDir = process.env.SANDBOX_HTTPS_CERTS;
if (certDir && !lan) throw new Error('[LOCAL] SANDBOX_HTTPS_CERTS 는 SANDBOX_LAN 과 함께만 씁니다.');
const https = certDir ? readHttpsFiles(certDir, { root, address: lan.address }) : null;
const connects = (port, address) => new Promise((resolve) => {
  const socket = net.connect({ port, host: address, timeout: 1500 }, () => { socket.destroy(); resolve(true); });
  socket.on('error', () => resolve(false));
  socket.on('timeout', () => { socket.destroy(); resolve(false); });
});
for (const port of Object.values(PORTS)) {
  if (await connects(port, host) || (lan && await connects(port, lan.address))) throw new Error(`[LOCAL] 포트 ${port} 를 다른 프로세스가 사용 중입니다.`);
}
const caPort = PORTS.app + 1;
if (https && await connects(caPort, lan.address)) throw new Error(`[LOCAL] 포트 ${caPort} 를 다른 프로세스가 사용 중입니다.`);

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-local-sandbox-'));
for (const file of ['firestore.rules', 'database.rules.json']) fs.copyFileSync(path.join(root, file), path.join(work, file));
fs.writeFileSync(path.join(work, 'firebase.json'), JSON.stringify({
  firestore: { rules: 'firestore.rules' },
  database: { rules: 'database.rules.json' },
  emulators: {
    auth: { host, port: PORTS.auth },
    firestore: { host, port: PORTS.firestore, websocketPort: PORTS.firestoreWs },
    database: { host, port: PORTS.database },
    hub: { host, port: PORTS.hub },
    logging: { host, port: PORTS.logging },
    ui: { enabled: false },
  },
}));

// 운영 자격증명 차단: CLI 로그인 저장소를 빈 폴더로 돌리고 관련 환경변수를 지운다.
const env = { ...process.env, XDG_CONFIG_HOME: path.join(work, 'config') };
for (const key of Object.keys(env)) if (/^(GOOGLE_|GCLOUD_|FIREBASE_|VITE_|(https?|all|no)_proxy$)/i.test(key)) delete env[key];
for (const key of Object.keys(process.env)) if (/^VITE_/.test(key)) delete process.env[key];
// CLI 의 MOTD·업데이트 확인을 끄고, 그래도 남는 외부 HTTP 요청은 닫힌 로컬 포트 proxy 로 보내 실패시킨다.
fs.mkdirSync(path.join(env.XDG_CONFIG_HOME, 'configstore'), { recursive: true });
fs.writeFileSync(path.join(env.XDG_CONFIG_HOME, 'configstore', 'firebase-tools.json'), JSON.stringify({ usage: false, motd: { fetched: Date.now() } }));
Object.assign(env, {
  NO_UPDATE_NOTIFIER: '1',
  HTTP_PROXY: 'http://127.0.0.1:9',
  HTTPS_PROXY: 'http://127.0.0.1:9',
  NO_PROXY: '127.0.0.1,localhost,::1',
  JAVA_TOOL_OPTIONS: '-Dhttp.proxyHost=127.0.0.1 -Dhttp.proxyPort=9 -Dhttps.proxyHost=127.0.0.1 -Dhttps.proxyPort=9 -Dhttp.nonProxyHosts=localhost|127.*',
});
if (env.JAVA_HOME) {
  const pathKey = Object.keys(env).find((key) => key.toUpperCase() === 'PATH') || 'PATH';
  env[pathKey] = path.join(env.JAVA_HOME, 'bin') + path.delimiter + env[pathKey];
}

const emulators = spawn(`firebase emulators:start --project ${PROJECT_ID} --only auth,firestore,database`, { cwd: work, env, shell: true, stdio: 'inherit' });
// 실패하면 Emulator 자식 프로세스까지 함께 끝낸다.
let stopping = false;
const stop = (code) => {
  if (stopping) return;
  stopping = true;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(emulators.pid), '/t', '/f'], { stdio: 'ignore' });
  else emulators.kill('SIGINT');
  process.exit(code);
};
const fail = (error) => { console.error(error.message || error); stop(1); };
process.on('uncaughtException', fail);
process.on('unhandledRejection', fail);
emulators.on('exit', (code) => { console.error(`[LOCAL] Emulator 종료(code ${code})`); stop(code || 1); });

const started = Date.now();
for (const port of [PORTS.auth, PORTS.firestore, PORTS.database]) {
  while (!(await connects(port, host))) {
    if (Date.now() - started > 120_000) throw new Error(`Emulator port ${port} 대기 시간 초과`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
await new Promise((resolve) => setTimeout(resolve, 3000));
if (lan) {
  for (const [name, port] of Object.entries(PORTS)) {
    if (name !== 'app' && await connects(port, lan.address)) throw new Error(`[LOCAL] Emulator 포트 ${port} 가 LAN 에 열려 있어 중단합니다.`);
  }
}
await seed();

process.env.SANDBOX_HOST = lan?.address ?? host;
process.env.SANDBOX_CIDR = lan?.cidr ?? '';
process.env.SANDBOX_KEY = lan ? crypto.randomBytes(16).toString('hex') : '';
const { createServer } = await import('vite');
const server = await createServer({ configFile: path.join(here, 'vite.config.ts') });
await server.listen();
const bound = server.httpServer.address();
if (bound.address !== process.env.SANDBOX_HOST) throw new Error(`[LOCAL] 예상과 다른 주소(${bound.address})에 바인딩되어 중단합니다.`);
if (https) {
  console.log(`[LOCAL] CA 공개 인증서(휴대폰 설치용): ${await serveCa({ host: lan.address, port: caPort, cidr: lan.cidr, ca: https.ca })}`);
  console.log(`[LOCAL] 설치 전 대조할 CA SHA-256 지문: ${https.fingerprint}`);
}
if (lan) console.log(`[LOCAL] 준비 완료(${lan.name} 만): ${https ? 'https' : 'http'}://${lan.address}:${PORTS.app}/explore?sandbox_key=${process.env.SANDBOX_KEY}`);
else console.log(`[LOCAL] 준비 완료: http://localhost:${PORTS.app}/explore`);
