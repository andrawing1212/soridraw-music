// #1604 Explore 장르 검색: 클라이언트 genre 인자를 실제 canonical 워커의 색인 키 생성·R2 검색 함수에 그대로 넣어 검증.
// 격리 메모리 데이터만 사용(네트워크·D1·운영 계정 없음).
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const bundled = (await build({ entryPoints: ['src/services/exploreGenreSearch.ts'], bundle: true, write: false, format: 'esm', platform: 'node' })).outputFiles[0].text;
const { getExploreGenreAliases337: aliases } = await import(`data:text/javascript;base64,${Buffer.from(bundled).toString('base64')}`);

const worker = readFileSync('cloudflare/explore-worker/canonical/preview-worker.js', 'utf8');
const cut = (from, to) => {
  const a = worker.indexOf(from);
  const b = worker.indexOf(to, a);
  assert.ok(a >= 0 && b > a, `워커 구간 없음: ${from}`);
  return worker.slice(a, b);
};
const server = new Function(`
  const EXPLORE_R2_CATALOG_ROOT_066 = 'c', EXPLORE_R2_CATALOG_TITLE_TOKEN_LIMIT_066 = 12;
  let db;
  ${cut('function normalizeCatalogText066', 'function catalogMarkerDiff066')}
  ${cut('function catalogListPrefix066', 'function catalogCursorPayload066')}
  ${cut('async function handleCatalogSearch066', 'async function publicationReadProfileR2024Core066')}
  const listCatalogPrefixIds066 = async (env, prefix) => db.keys.filter((k) => k.startsWith(prefix))
    .map((k) => decodeURIComponent(k.split('/').pop().slice(0, -5)));
  const listCatalogArtistUids066 = async (env, kind, q) => (kind === 'name' && db.creators[q]) || [];
  const readSharedTrackCard062 = async (env, id) => db.cards[id];
  const readExploreSharedProfile060 = async () => null;
  const getPageSize = () => 40;
  const json = (x) => x, withCatalogDiagnostics066 = (x) => x;
  return {
    keysOf: catalogMarkerKeys066,
    search: async (data, url) => { db = data; return (await handleCatalogSearch066(url, {}, {})).data.items.map((i) => i.id); },
  };
`)();

const makeDb = (rows, creators = {}) => {
  const cards = rows.map(([id, primaryGenre, title = `밤 산책 ${id}`, ownerUid = 'u1'], i) => ({ id, primaryGenre, title, ownerUid, publishedAt: i + 1 }));
  const keys = cards.flatMap((card) => server.keysOf(card));
  // 크리에이터의 곡 목록 키(profile/uid/)는 keysOf 가 함께 만든다.
  return { keys, cards: Object.fromEntries(cards.map((c) => [c.id, c])), creators };
};
const search = (db, q) => {
  const params = new URLSearchParams({ q });
  aliases(q).forEach((genre) => params.append('genre', genre)); // ExplorePage requestUrl 과 같은 조립
  return server.search(db, new URL(`https://x.test/v1/search?${params}`));
};

const db = makeDb([
  ['neo', 'neo_soul'], ['gfunk', 'g_funk'], ['city', 'city_pop'], ['jcity', 'j_city_pop'],
  ['oldcity', 'citypop'], ['lofi', 'lofi'], ['piano', 'piano-ballad'], ['label', 'City Pop'], ['trap', 'trap'],
]);

test('제목·크리에이터에 장르 단어가 없어도 저장된 장르값으로 검색된다', async () => {
  for (const [q, expected] of [
    ['Neo Soul', ['neo']], ['네오 소울', ['neo']], ['네오소울', ['neo']],
    ['G-Funk', ['gfunk']], ['g funk', ['gfunk']], ['Lo-fi', ['lofi']], ['로파이', ['lofi']],
    ['피아노 발라드', ['piano']], ['트랩', ['trap']],
  ]) {
    assert.deepEqual(await search(db, q), expected, q);
  }
});

test('시티팝 / City Pop: 계열 장르(id·라벨) 전부', async () => {
  for (const q of ['시티팝', '시티 팝', 'City Pop']) {
    assert.deepEqual((await search(db, q)).sort(), ['city', 'jcity', 'label', 'oldcity'], q);
  }
});

test('라벨로 저장된 계열 곡도 계속 검색된다(J-City Pop, K-City Pop)', async () => {
  const labels = makeDb([['j', 'J-City Pop'], ['k', 'k_city_pop'], ['jid', 'j_city_pop'], ['flat', 'citypop']]);
  for (const q of ['시티팝', 'City Pop']) {
    const found = await search(labels, q);
    for (const id of ['j', 'k', 'jid', 'flat']) assert.ok(found.includes(id), `${q}: ${id}`);
  }
});

test('R&B / rnb / 알앤비: 계열의 id·라벨 저장 곡', async () => {
  const rnb = makeDb([
    ['base', 'rnb'], ['label', 'R&B'], ['cid', 'contemporary_rnb'], ['clabel', 'Contemporary R&B'],
    ['pb', 'PBR&B'], ['alt', 'alternative_rnb'], ['ac', 'acoustic_rnb'],
  ]);
  for (const q of ['R&B', 'r&b', 'rnb', '알앤비']) {
    assert.deepEqual((await search(rnb, q)).sort(), ['ac', 'alt', 'base', 'cid', 'clabel', 'label', 'pb'], q);
  }
});

test('부분 검색: soul, 네오', async () => {
  assert.deepEqual(await search(db, 'soul'), ['neo']);
  assert.deepEqual(await search(db, '네오'), ['neo']);
});

test('제목·크리에이터 검색은 그대로, 일반 단어는 장르로 번지지 않는다', async () => {
  for (const q of ['love', 'the', '밤', 'my song', '홍길동']) assert.deepEqual(aliases(q), [], q);
  const titled = makeDb([['a', 'trap', 'Love Letter'], ['b', '', '다른 곡', 'u9']], { 홍길동: ['u9'] });
  assert.deepEqual(await search(titled, 'love'), ['a']);
  assert.deepEqual(await search(titled, '홍길동'), ['b']);
});

test('genre 인자는 7개 이하(서버가 검색어 포함 8개만 사용), 검색어 자체는 중복해서 보내지 않는다', () => {
  for (const q of ['시티팝', '힙합', '발라드', 'pop', 'rock', 'jazz', '팝', 'R&B', 'rnb', '알앤비', 'City Pop']) {
    const list = aliases(q);
    assert.ok(list.length <= 7, q);
    assert.equal(new Set(list.map((v) => v.toLowerCase())).size, list.length, q);
    assert.ok(!list.some((v) => v.toLowerCase() === q.toLowerCase()), q);
  }
});
