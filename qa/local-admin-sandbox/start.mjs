// 사용: node qa/local-admin-sandbox/start.mjs   (같은 Wi-Fi 모바일 시험은 SANDBOX_LAN=1)
// 필요: Java 21(JAVA_HOME), firebase CLI. 유료 자원·운영 로그인 불필요.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PORTS, PROJECT_ID } from './constants.mjs';
import { seed } from './seed.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-local-sandbox-'));
for (const file of ['firestore.rules', 'database.rules.json']) fs.copyFileSync(path.join(root, file), path.join(work, file));
const host = '127.0.0.1';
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
for (const key of Object.keys(env)) if (/^(GOOGLE_|GCLOUD_|FIREBASE_|VITE_)/i.test(key)) delete env[key];
for (const key of Object.keys(process.env)) if (/^VITE_/.test(key)) delete process.env[key];
if (env.JAVA_HOME) {
  const pathKey = Object.keys(env).find((key) => key.toUpperCase() === 'PATH') || 'PATH';
  env[pathKey] = path.join(env.JAVA_HOME, 'bin') + path.delimiter + env[pathKey];
}

const emulators = spawn(`firebase emulators:start --project ${PROJECT_ID} --only auth,firestore,database`, { cwd: work, env, shell: true, stdio: 'inherit' });
emulators.on('exit', (code) => { console.error(`[LOCAL] Emulator 종료(code ${code})`); process.exit(code ?? 1); });

const listening = (port) => new Promise((resolve) => {
  const socket = net.connect(port, host, () => { socket.end(); resolve(true); });
  socket.on('error', () => resolve(false));
});
const started = Date.now();
for (const port of [PORTS.auth, PORTS.firestore, PORTS.database]) {
  while (!(await listening(port))) {
    if (Date.now() - started > 120_000) throw new Error(`Emulator port ${port} 대기 시간 초과`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
await new Promise((resolve) => setTimeout(resolve, 3000));
await seed();

const { createServer } = await import('vite');
const server = await createServer({ configFile: path.join(here, 'vite.config.ts') });
await server.listen();
console.log(`[LOCAL] 준비 완료: http://localhost:${PORTS.app}/explore`);
if (process.env.SANDBOX_LAN === '1') {
  for (const item of Object.values(os.networkInterfaces()).flat()) {
    if (item?.family === 'IPv4' && !item.internal) console.log(`[LOCAL] 같은 네트워크: http://${item.address}:${PORTS.app}/explore`);
  }
}
