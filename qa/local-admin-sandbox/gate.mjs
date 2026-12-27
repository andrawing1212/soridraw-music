// 앱 서버의 유일한 관문. 모든 HTTP·WebSocket 요청을 여기서 검사하고, Emulator 로는 허용한 것만 전달한다.
//  - 접속 대상: 선택한 LAN subnet(PC 전용은 loopback) + Host/Origin 일치 + LAN 은 실행마다 새 접속 키
//  - 파일: 기본 거부. src·node_modules·public·sandbox 클라이언트 파일만 제공
//  - 규칙 우회: 이 관문을 지나 Auth Emulator 가 발급한 토큰만 전달(`Bearer owner`·위조 토큰 거부)
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { PORTS, PROJECT_ID } from './constants.mjs';

const EMULATOR = '127.0.0.1';
const COOKIE = 'sd_sandbox_key';
const MAX_BODY = 2 * 1024 * 1024;
const CREDENTIAL_PARAM = /^(authorization|access_token|oauth_token|auth)$/i;
const AUTH_ROUTES = {
  '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword': ['email', 'password', 'returnSecureToken', 'clientType'],
  '/identitytoolkit.googleapis.com/v1/accounts:lookup': ['idToken'],
  '/securetoken.googleapis.com/v1/token': ['grant_type', 'refresh_token'],
};
const DOCUMENTS = `/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

export function localGate({ root, host, cidr, key, secure = false }) {
  const lan = host !== '127.0.0.1';
  const scheme = secure ? 'https' : 'http';
  const cookie = secure ? `__Host-${COOKIE}` : COOKIE;
  if (lan && (!key || !cidr)) throw new Error('[LOCAL] LAN 은 start.mjs 로만 실행합니다(접속 키·subnet 없음).');
  const peers = new net.BlockList();
  if (lan) {
    const [network, bits] = cidr.split('/');
    peers.addSubnet(network, Number(bits), 'ipv4');
  } else peers.addAddress('127.0.0.1', 'ipv4');
  const hosts = lan ? [`${host}:${PORTS.app}`] : [`localhost:${PORTS.app}`, `127.0.0.1:${PORTS.app}`];
  const issued = new Set();
  const inside = (dir, file) => file === dir || file.startsWith(dir + path.sep);
  const allowedDirs = ['src', 'node_modules', 'qa/local-admin-sandbox/shims'].map((d) => path.resolve(root, d));
  const allowedFiles = ['index.html', 'qa/local-admin-sandbox/guard.js', 'qa/local-admin-sandbox/control.ts', 'qa/local-admin-sandbox/constants.mjs']
    .map((f) => path.resolve(root, f));

  const deny = (res, status = 403, message = 'LOCAL 격리: 차단') => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ error: { code: status, message } }));
  };
  const peerAllowed = (req) => {
    const address = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
    return net.isIPv4(address) && peers.check(address, 'ipv4')
      && hosts.includes(req.headers.host)
      && (!req.headers.origin || req.headers.origin === `${scheme}://${req.headers.host}`);
  };
  const hasKey = (req) => !lan || (req.headers.cookie || '').split(';').some((part) => part.trim() === `${cookie}=${key}`);

  // 문자열 안의 모든 Authorization 표기(webchannel `$httpHeaders`·`headers`)는 발급한 토큰이어야 한다.
  const bearerOk = (value) => {
    const match = /^Bearer (\S+)$/.exec(value.trim());
    return Boolean(match) && issued.has(match[1]);
  };
  const paramsOk = (params) => [...params].every(([name, value]) => !CREDENTIAL_PARAM.test(name)
    && [...`${name}\n${value}`.matchAll(/authorization\s*:([^\r\n]*)/gi)].every((m) => bearerOk(m[1])));

  const readBody = (req) => new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(new Error('body too large')); req.destroy(); } else chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });

  const forward = (req, res, port, body, onJson) => {
    const headers = { ...req.headers, host: `${EMULATOR}:${port}`, 'content-length': String(body.length) };
    delete headers.cookie;
    delete headers.origin;
    delete headers.referer;
    delete headers['transfer-encoding'];
    delete headers['accept-encoding'];
    const upstream = http.request({ host: EMULATOR, port, method: req.method, path: req.url, headers }, (reply) => {
      res.writeHead(reply.statusCode || 502, reply.headers);
      if (onJson) {
        const chunks = [];
        reply.on('data', (chunk) => chunks.push(chunk));
        reply.on('end', () => {
          const data = Buffer.concat(chunks);
          try { onJson(JSON.parse(data.toString('utf8'))); } catch { /* 토큰이 없는 응답 */ }
          res.end(data);
        });
      } else reply.pipe(res);
    });
    upstream.on('error', () => { if (!res.headersSent) deny(res, 502, 'LOCAL Emulator 연결 실패'); else res.end(); });
    res.on('close', () => upstream.destroy());
    upstream.end(body);
  };

  const emulatorRequest = async (req, res, pathname, query) => {
    const { authorization } = req.headers;
    if ((authorization && !bearerOk(authorization)) || !paramsOk(query)) return deny(res);
    const raw = await readBody(req);
    if (Object.hasOwn(AUTH_ROUTES, pathname)) {
      if (req.method !== 'POST') return deny(res);
      // 허용 필드만 남겨 다시 직렬화한다(중복 키 등 해석 차이 방지).
      const form = /x-www-form-urlencoded/.test(req.headers['content-type'] || '');
      const input = form ? Object.fromEntries(new URLSearchParams(raw.toString('utf8'))) : JSON.parse(raw.toString('utf8'));
      const data = Object.fromEntries(Object.entries(input).filter(([name]) => AUTH_ROUTES[pathname].includes(name)));
      const token = data.idToken ?? data.refresh_token;
      if ((pathname.endsWith(':lookup') || pathname.endsWith('/token')) && !issued.has(token)) return deny(res, 400, 'TOKEN_EXPIRED');
      const body = Buffer.from(form ? new URLSearchParams(data).toString() : JSON.stringify(data));
      return forward(req, res, PORTS.auth, body, (reply) => {
        for (const name of ['idToken', 'id_token', 'access_token', 'refreshToken', 'refresh_token']) {
          if (typeof reply[name] === 'string') issued.add(reply[name]);
        }
      });
    }
    if (pathname.startsWith('/google.firestore.v1.Firestore/') && !paramsOk(new URLSearchParams(raw.toString('utf8')))) return deny(res);
    return forward(req, res, PORTS.firestore, raw);
  };

  // 모든 HTTP 요청이 분기 전에 거친다. 뒤의 처리기(Vite)가 다르게 해석할 수 있는 경로(`..`·인코딩된 점/구분자·
  // 이중 인코딩·백슬래시·dot 항목)는 거부하고, 통과하면 디코딩한 경로를 돌려준다.
  const normalize = (pathname) => {
    let decoded;
    try { decoded = decodeURIComponent(pathname); } catch { return null; }
    if (/%2e|%2f|%5c/i.test(pathname) || /[\\\0]|%[0-9a-f]{2}/i.test(decoded)) return null;
    const segments = decoded.split('/');
    const dotted = segments.some((s, i) => s.startsWith('.') && !(s === '.vite-local-sandbox' && segments[i - 1] === 'node_modules'));
    return dotted ? null : decoded;
  };

  // 링크가 허용 범위 밖을 가리키면 거부한다.
  const linkedInside = (file, roots) => {
    const real = fs.realpathSync(file);
    return roots.some((d) => fs.existsSync(d) && inside(fs.realpathSync(d), real));
  };

  // 허용이면 Vite 로 넘길 URL, 아니면 null. decoded 는 normalize 를 통과한 값.
  const fileUrl = (url, decoded) => {
    if (/~\d/.test(decoded)) return null;
    const fsMatch = /^\/@fs\/(.*)$/.exec(decoded);
    const segments = (fsMatch ? fsMatch[1].replace(/^[A-Za-z]:/, '') : decoded).split('/').filter(Boolean);
    if (segments.some((s) => s.includes(':') || /[. ]$/.test(s))) return null;
    if (decoded === '/@react-refresh' || decoded === '/@vite/client' || decoded === '/@vite/env' || decoded.startsWith('/@id/__x00__')) return url;
    if (/^\/(@id|@fs|@vite)(\/|$)/i.test(decoded) && !fsMatch) return null;
    const file = fsMatch ? path.resolve(fsMatch[1]) : path.join(root, decoded);
    if (allowedDirs.some((dir) => inside(dir, file)) || allowedFiles.includes(file)) {
      return !fs.existsSync(file) || linkedInside(file, [...allowedDirs, ...allowedFiles]) ? url : null;
    }
    if (fsMatch) return null;
    if (/^\/(v1|emulator|google\.)/i.test(decoded)) return null; // 관문이 전달하지 않는 Emulator 경로
    const published = path.join(root, 'public', decoded);
    if (fs.existsSync(published) && fs.statSync(published).isFile()) return linkedInside(published, [path.join(root, 'public')]) ? url : null;
    // 확장자 없는 앱 화면 주소는 index.html 만 돌려준다(Vite 의 확장자 추측 해석 차단).
    return path.extname(decoded) || decoded.startsWith('/__') ? null : '/index.html';
  };

  const onRequest = async (req, res, next) => {
    if (!peerAllowed(req) || !req.url.startsWith('/')) return deny(res);
    const url = new URL(`http://local${req.url}`);
    const pathname = req.url.split(/[?#]/)[0];
    if (lan && url.searchParams.get('sandbox_key') === key) {
      url.searchParams.delete('sandbox_key');
      res.writeHead(302, { 'Set-Cookie': `${cookie}=${key}; Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`, Location: url.pathname.replace(/^\/+/, '/') + url.search, 'Cache-Control': 'no-store' });
      return res.end();
    }
    if (!hasKey(req)) return deny(res, 403, 'LOCAL 격리: 접속 키가 필요합니다. PC 콘솔의 주소를 그대로 여세요.');
    const decoded = normalize(pathname);
    if (decoded === null) return deny(res);
    if (Object.hasOwn(AUTH_ROUTES, pathname) || pathname.startsWith('/google.firestore.v1.Firestore/')
      || pathname === DOCUMENTS || pathname.startsWith(`${DOCUMENTS}/`) || pathname.startsWith(`${DOCUMENTS}:`)) {
      return emulatorRequest(req, res, pathname, url.searchParams);
    }
    // mockBackend.ts 가 끝까지 처리하는 경로만 통과시킨다(Vite 파일 제공으로 넘어가지 않는다).
    if (pathname === '/__mock/log' || pathname === '/__mock/track' || pathname.startsWith('/__mock/ext/')
      || pathname.startsWith(`/${PROJECT_ID}/`)) return next();
    if (req.method !== 'GET' && req.method !== 'HEAD') return deny(res);
    const allowed = fileUrl(req.url, decoded);
    if (!allowed) return deny(res);
    req.url = allowed;
    return next();
  };

  // RTDB websocket: 클라이언트 → Emulator 메시지를 해석해 auth 명령의 토큰을 검사한 뒤 다시 직렬화해 보낸다.
  const frame = (opcode, payload) => {
    const length = payload.length;
    const head = length < 126 ? Buffer.from([0x80 | opcode, 0x80 | length]) : length < 65536
      ? Buffer.from([0x80 | opcode, 0x80 | 126, length >> 8, length & 255])
      : Buffer.from([0x80 | opcode, 0x80 | 127, 0, 0, 0, 0, (length >>> 24) & 255, (length >>> 16) & 255, (length >>> 8) & 255, length & 255]);
    return Buffer.concat([head, Buffer.alloc(4), payload]); // mask 0 → payload 그대로
  };
  const inspector = (send, reject) => {
    let buffer = Buffer.alloc(0);
    let fragments = [];
    let parts = [];
    let expected = 0;
    const sendText = (text) => send(frame(1, Buffer.from(text)));
    const message = (text) => {
      if (!expected && /^\d{1,6}$/.test(text)) { expected = Number(text); if (!expected) sendText(text); return; }
      parts.push(text);
      if (expected && parts.length < expected) return;
      const data = JSON.parse(parts.join(''));
      parts = [];
      expected = 0;
      if (data?.t === 'd' && /auth/i.test(String(data.d?.a)) && data.d.a !== 'unauth' && !issued.has(data.d.b?.cred)) throw new Error('credential');
      const chunks = JSON.stringify(data).match(/[\s\S]{1,16384}/g);
      if (chunks.length > 1) sendText(String(chunks.length));
      chunks.forEach(sendText);
    };
    return (incoming) => {
      try {
        buffer = Buffer.concat([buffer, incoming]);
        while (buffer.length >= 2) {
          const opcode = buffer[0] & 15;
          let length = buffer[1] & 127;
          let offset = 2;
          if (!(buffer[1] & 0x80) || (buffer[0] & 0x70)) throw new Error('frame');
          if (length === 126) { if (buffer.length < 4) return; length = buffer.readUInt16BE(2); offset = 4; }
          else if (length === 127) { if (buffer.length < 10) return; length = Number(buffer.readBigUInt64BE(2)); offset = 10; }
          if (length > MAX_BODY) throw new Error('size');
          if (buffer.length < offset + 4 + length) return;
          const mask = buffer.subarray(offset, offset + 4);
          const payload = Buffer.from(buffer.subarray(offset + 4, offset + 4 + length));
          for (let i = 0; i < payload.length; i += 1) payload[i] ^= mask[i % 4];
          const fin = Boolean(buffer[0] & 0x80);
          buffer = buffer.subarray(offset + 4 + length);
          if (opcode >= 8) { send(frame(opcode, payload)); continue; }
          if (opcode !== (fragments.length ? 0 : 1)) throw new Error('opcode');
          fragments.push(payload);
          if (fragments.reduce((sum, f) => sum + f.length, 0) > MAX_BODY) throw new Error('size');
          if (fin) { const text = Buffer.concat(fragments).toString('utf8'); fragments = []; message(text); }
        }
      } catch { reject(); }
    };
  };

  const onUpgrade = (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    const url = new URL(`http://local${req.url.startsWith('/') ? req.url : '/'}`);
    if (!peerAllowed(req) || !hasKey(req) || url.pathname !== '/.ws' || req.headers.authorization) return socket.destroy();
    const query = new URLSearchParams([...url.searchParams].filter(([name]) => ['v', 'p', 's', 'ls'].includes(name)));
    query.set('ns', `${PROJECT_ID}-default-rtdb`); // 다른 namespace 는 규칙 없이 열리므로 앱 값으로 고정한다.
    const upstream = net.connect(PORTS.database, EMULATOR, () => {
      upstream.write(`GET /.ws?${query} HTTP/1.1\r\nHost: ${req.headers.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n`
        + `Sec-WebSocket-Version: ${req.headers['sec-websocket-version']}\r\nSec-WebSocket-Key: ${req.headers['sec-websocket-key']}\r\n\r\n`);
      const read = inspector((data) => upstream.write(data), () => { socket.destroy(); upstream.destroy(); });
      if (head.length) read(head);
      socket.on('data', read);
      upstream.pipe(socket);
    });
    upstream.on('error', () => socket.destroy());
    upstream.on('close', () => socket.destroy());
    socket.on('close', () => upstream.destroy());
  };

  return {
    name: 'local-gate',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        onRequest(req, res, next).catch(() => { if (!res.headersSent) deny(res); else res.end(); });
      });
      // websocket 은 Vite 의 다른 handler 보다 먼저, 이 관문만 처리한다.
      const emit = server.httpServer.emit.bind(server.httpServer);
      server.httpServer.emit = (event, ...args) => {
        if (event !== 'upgrade') return emit(event, ...args);
        onUpgrade(...args);
        return true;
      };
    },
  };
}
