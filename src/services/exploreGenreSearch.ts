import { GENRES, GENRE_HIERARCHY } from '../constants';

// #1604 Explore 장르 검색.
// 서버 검색 색인의 장르 조회는 "곡에 저장된 대표 장르값"과의 정확 일치다(대소문자·연속 공백만 무시).
// 저장값은 대부분 장르 id(neo_soul, g_funk, piano-ballad)이고 일부는 영문 라벨이므로,
// 검색어(한글/영문, 부분 검색 포함)를 그 저장 형태들로 바꿔 genre 인자에 담는다.
// 요청 수는 그대로 1회이며 서버는 검색어 + 인자 7개까지만 사용한다.
const MAX_GENRE_PARAMS = 7;

type GenreEntry = { id: string; label: string; labelKo: string };

const GENRE_ENTRIES: GenreEntry[] = (() => {
  const entries: GenreEntry[] = [];
  const seen = new Set<string>();
  const visit = (node: any) => {
    const id = String(node?.id || '').trim();
    if (id && !id.startsWith('group_') && !seen.has(id)) {
      seen.add(id);
      entries.push({ id, label: String(node.label || ''), labelKo: String(node.labelKo || '') });
    }
    if (Array.isArray(node?.children)) node.children.forEach(visit);
  };
  // 계층(현재 선택기 id)을 먼저, 평면 목록(이전 id)을 뒤에 둔다.
  (GENRE_HIERARCHY as any[]).forEach(visit);
  (GENRES as any[]).forEach(visit);
  return entries;
})();

// 서버 색인과 같은 정규화. 중복 제거에만 쓴다(_, - 는 서로 다른 저장값이다).
const wireKey = (value: unknown) => String(value ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
// R&B 표기(r&b, 알앤비)는 비교할 때 rnb 하나로 본다. 보내는 저장값은 원문 그대로다.
const words = (value: unknown) => wireKey(value).replace(/r\s*&\s*b|알앤비/g, 'rnb').replace(/[\s_&-]+/g, ' ').trim().split(' ').filter(Boolean);
const compact = (value: unknown) => words(value).join('');

const KOREAN_FAMILY_ALIASES: Array<[RegExp, string[]]> = [
  [/발라드/, ['Ballad']],
  [/시티\s*팝/, ['City Pop']],
  [/힙합/, ['Hip-hop']],
  [/(?:알앤비|r&b|rnb)/i, ['R&B']],
  [/재즈/, ['Jazz']],
  [/트로트/, ['Trot']],
  [/(?:록|락)/, ['Rock']],
  [/메탈/, ['Metal']],
  [/하우스/, ['House']],
  [/테크노/, ['Techno']],
  [/트랜스/, ['Trance']],
  [/(?:앰비언트|엠비언트)/, ['Ambient']],
  [/로파이/, ['Lo-fi']],
  [/포크/, ['Folk']],
  [/컨트리/, ['Country']],
  [/소울/, ['Soul']],
  [/펑크/, ['Funk', 'Punk']],
  [/클래식/, ['Classical']],
];

// 계열의 저장 형태가 7개를 넘는 검색어. 현재 선택기 id와 과거 라벨 저장값을 함께 담도록 순서를 정한다.
const CITY_POP_VALUES = ['City Pop', 'city_pop', 'citypop', 'j_city_pop', 'k_city_pop', 'modern_city_pop', 'J-City Pop', 'K-City Pop'];
const RNB_VALUES = ['R&B', 'rnb', 'contemporary_rnb', 'alternative_rnb', 'Contemporary R&B', 'PBR&B', 'acoustic_rnb', 'city_rnb'];
const PRIORITY_VALUES: Record<string, string[]> = {
  citypop: CITY_POP_VALUES,
  시티팝: CITY_POP_VALUES,
  rnb: RNB_VALUES,
};

const matchesExactly = (entry: GenreEntry, key: string) =>
  [entry.id, entry.label, entry.labelKo].some((value) => compact(value) === key);

// 한글은 2자 이상 부분 일치. 영문은 단어 시작에서 온전한 단어(soul, city pop)와 같거나
// 4자 이상 앞부분(ball → ballad)일 때만 허용한다.
// (the → theme 처럼 제목 검색어가 장르에 우연히 걸리지 않도록.)
const matchesPartially = (entry: GenreEntry, key: string) => {
  if (/[가-힣]/.test(key)) {
    const ko = compact(entry.labelKo);
    return key.length >= 2 && ko.length >= 2 && (ko.includes(key) || key.includes(ko));
  }
  if (key.length < 3) return false;
  if (key === 'rnb') return compact(entry.label).includes('rnb'); // Contemporary R&B, PBR&B
  return [entry.id, entry.label].some((value) => {
    const parts = words(value);
    return parts.some((_, start) => {
      const rest = parts.slice(start);
      if (!rest.join('').startsWith(key)) return false;
      return key.length >= 4 || rest.some((__, end) => rest.slice(0, end + 1).join('') === key);
    });
  });
};

export const getExploreGenreAliases337 = (query: string): string[] => {
  const key = compact(query);
  if (!key) return [];

  const familyValues = KOREAN_FAMILY_ALIASES
    .filter(([pattern]) => pattern.test(wireKey(query)))
    .flatMap(([, values]) => values);
  const exact = GENRE_ENTRIES.filter((entry) => matchesExactly(entry, key));
  const family = GENRE_ENTRIES.filter((entry) => familyValues.some((value) => matchesExactly(entry, compact(value))));
  const partial = GENRE_ENTRIES.filter((entry) => matchesPartially(entry, key));

  // 우선순위: 검색어와 같은 장르 → 한글 계열 별칭 → 부분 일치. 각 단계는 id가 라벨보다 먼저다.
  const candidates = [
    ...(PRIORITY_VALUES[key] || []),
    ...exact.map((entry) => entry.id),
    ...exact.map((entry) => entry.label),
    ...familyValues,
    ...family.map((entry) => entry.id),
    ...partial.map((entry) => entry.id),
    ...family.map((entry) => entry.label),
    ...partial.map((entry) => entry.label),
  ];

  const seen = new Set<string>([wireKey(query)]); // 검색어 자체는 서버가 이미 조회한다.
  const aliases: string[] = [];
  for (const candidate of candidates) {
    const wire = wireKey(candidate);
    if (!wire || seen.has(wire)) continue;
    seen.add(wire);
    aliases.push(candidate);
    if (aliases.length >= MAX_GENRE_PARAMS) break;
  }
  return aliases;
};
