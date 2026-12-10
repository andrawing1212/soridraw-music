// Exact search-token rules extracted from App.tsx at 5acb8f6; shared with Functions.
// The genre resolver is passed explicitly so the browser and server use the same metadata.
export function createFavoriteSearchTokenBuilder(getResolvedGenre:(song:any)=>string) {
const normalizeFavoriteSearchValue = (value: unknown) => String(value ?? '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^0-9a-zA-Zㄱ-ㅎㅏ-ㅣ가-힣\s-]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const addFavoriteSearchToken = (tokens: Set<string>, value: unknown, includePrefixes = false) => {
    const normalized = normalizeFavoriteSearchValue(value);
    if (!normalized || normalized.length < 2) return;

    tokens.add(normalized.slice(0, 80));
    normalized.split(/\s+/).forEach((rawPart) => {
      const part = rawPart.trim();
      if (part.length < 2) return;
      tokens.add(part.slice(0, 50));
      if (includePrefixes) {
        const maxPrefixLength = Math.min(part.length, 14);
        for (let length = 2; length <= maxPrefixLength; length += 1) {
          tokens.add(part.slice(0, length));
        }
      }
    });
  };

  const collectFavoriteKeywordValues = (song: any): string[] => {
    const values: string[] = [];
    const pushValue = (value: unknown) => {
      if (!value) return;
      if (typeof value === 'string' || typeof value === 'number') {
        const text = String(value).trim();
        if (text) values.push(text);
        return;
      }
      if (Array.isArray(value)) {
        value.forEach(pushValue);
        return;
      }
      if (typeof value === 'object') {
        const item = value as Record<string, unknown>;
        ['labelKo', 'label', 'value', 'name', 'title', 'id'].forEach((key) => pushValue(item[key]));
      }
    };

    const keywords = song?.appliedKeywords || {};
    ['genre', 'genres', 'style', 'styles', 'sound', 'sounds', 'instrumentSounds', 'mood', 'moods', 'theme', 'themes', 'tags', 'keywords'].forEach((key) => {
      pushValue(keywords[key]);
    });
    return values;
  };

  const buildFavoriteSearchTokens = (song: any): string[] => {
    const tokens = new Set<string>();

    // 서버 검색은 비용을 줄이기 위해 제목/장르/키워드/짧은 요약만 색인한다. 가사와 전체 프롬프트는 캐시 검색 전용으로 둔다.
    [
      song?.title,
      song?.koreanTitle,
      song?.englishTitle,
      song?.displayGenre,
      song?.genre,
      getResolvedGenre(song),
      song?.situationSummary,
    ].forEach((value) => addFavoriteSearchToken(tokens, value, true));

    collectFavoriteKeywordValues(song).forEach((value) => addFavoriteSearchToken(tokens, value, true));

    return Array.from(tokens)
      .filter((token) => token.length >= 2)
      .slice(0, 120);
  };
return buildFavoriteSearchTokens;
}
