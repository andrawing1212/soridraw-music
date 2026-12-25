// 진단 빌드 전용 정적 서버(같은 Wi-Fi의 휴대폰 접속용). 운영과 무관하며 외부로 중계하지 않는다.
// 사용: node tools/lyrics-flicker-diag/serve.mjs [포트=4430]
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist'), port = +(process.argv[2] || 4430);
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('먼저 빌드: npx vite build --config tools/lyrics-flicker-diag/vite.diag.config.ts'); process.exit(1); }
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const logFile = path.join(os.tmpdir(), 'lyrics-flicker-diag-log.jsonl');
http.createServer((q, w) => {
  const url = decodeURIComponent(q.url.split('?')[0]);
  if (q.method === 'POST' && url === '/__ld-log') {
    let body = ''; q.on('data', (c) => { body += c; if (body.length > 200_000) q.destroy(); });
    q.on('end', () => { fs.appendFileSync(logFile, JSON.stringify({ at: new Date().toISOString(), body }) + '\n'); w.writeHead(204).end(); }); return;
  }
  let f = path.join(dist, url);
  if (!f.startsWith(dist + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html');
  w.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); w.setHeader('cache-control', 'no-store'); fs.createReadStream(f).pipe(w);
}).listen(port, '0.0.0.0', () => {
  for (const a of Object.values(os.networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) console.log(`http://${a.address}:${port}/studio`);
  console.log('기기 기록:', logFile);
});
