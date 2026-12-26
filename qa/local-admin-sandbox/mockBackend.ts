// Cloudflare Worker·Functions 대체 mock. 합성 데이터만 있고 쓰기는 모두 거절한다.
import type { Plugin } from 'vite';
import { PROJECT_ID } from './constants.mjs';

// 기본 곡 ID 는 존재하지 않는 값이다. 실제 재생 확인은 SANDBOX_SUNO_URL(공개·링크 공개 곡)을 줄 때만 가능.
const FAKE = 'https://suno.com/song/00000000-0000-4000-8000-00000000000';

export function mockBackend(): Plugin {
  const states: Record<string, 'public' | 'private' | 'deleted'> = { 'local-track-1': 'public', 'local-track-2': 'public' };
  let log: string[] = [];
  let revision = 1;
  const rows = () => [1, 2].filter((n) => states[`local-track-${n}`] === 'public').map((n) => ({
    id: `local-track-${n}`, ownerUid: 'local-synthetic-owner', ownerNickname: 'LOCAL 합성 창작자', ownerHandle: 'local',
    title: `합성 곡 ${n}`, sunoUrlPrimary: (n === 1 && process.env.SANDBOX_SUNO_URL) || FAKE + n,
    likeCount: 0, publishedAt: 1_700_000_000_000 + n,
  }));
  return {
    name: 'local-mock-backend',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url || '/', 'http://local');
        const json = (status: number, body: unknown, headers: Record<string, string> = {}) => {
          res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
          res.end(JSON.stringify(body));
        };
        if (url.pathname === '/__mock/log') {
          const current = log;
          if (url.searchParams.has('reset')) log = [];
          return json(200, current);
        }
        if (url.pathname === '/__mock/track') {
          const id = url.searchParams.get('id') || '';
          const state = url.searchParams.get('state') as 'public' | 'private' | 'deleted';
          if (!(id in states) || !['public', 'private', 'deleted'].includes(state)) return json(400, { ok: false });
          states[id] = state;
          revision += 1;
          return json(200, states);
        }
        if (url.pathname.startsWith(`/${PROJECT_ID}/`)) {
          log.push(`${req.method} functions ${url.pathname}`);
          return json(503, { error: { status: 'UNAVAILABLE', message: 'LOCAL mock: Functions 비활성' } });
        }
        if (!url.pathname.startsWith('/__mock/ext/')) return next();
        log.push(`${req.method} ${url.pathname.slice('/__mock/ext/'.length)}`);
        if (req.method !== 'GET') return json(503, { ok: false, error: 'LOCAL mock: 쓰기 비활성' });
        const rev = `local-${revision}`;
        if (/\/v1\/feed-revision$/.test(url.pathname)) return json(200, { ok: true, data: { revision: rev } });
        if (/\/v1\/(feed|search)$/.test(url.pathname)) {
          return json(200, { ok: true, data: { items: rows(), nextCursor: null, revision: rev } }, { 'X-SORIDRAW-Feed-Revision': rev });
        }
        return json(200, { ok: true, data: { items: [], nextCursor: null, revision: rev } });
      });
    },
  };
}
