// Exact existing genre resolution algorithm; metadata supplied from the existing app constants at build time.
import { GENRE_HIERARCHY, GENRES, MOODS, THEMES, SOUND_STYLES, INSTRUMENT_SOUNDS } from './musicNoteGenreMetadataP0';
const CUSTOM_KEYWORD_PREFIX_RE = /^__custom_(?:genre|style|sound|mood|theme)__:(.*)$/;

const decodeSoridrawCustomKeyword = (value: unknown): string => {
  const raw = String(value || '').trim();
  const match = raw.match(CUSTOM_KEYWORD_PREFIX_RE);
  if (!match) return raw;
  try {
    return decodeURIComponent(match[1] || '').trim();
  } catch {
    return String(match[1] || '').trim();
  }
};

const isSoridrawCustomKeyword = (value: unknown): boolean => CUSTOM_KEYWORD_PREFIX_RE.test(String(value || '').trim());

/**
 * Resolves a label from a raw ID or label string using metadata.
 */
export const getKeywordLabel = (idOrLabel: string): string => {
  if (!idOrLabel) return '';

  const decodedCustom = decodeSoridrawCustomKeyword(idOrLabel);
  if (decodedCustom && decodedCustom !== idOrLabel) return decodedCustom;

  // 1. Check GENRE_HIERARCHY (recursive search for main and sub genres)
  for (const group of GENRE_HIERARCHY) {
    for (const main of group.children) {
      if (main.id === idOrLabel || main.label === idOrLabel) return main.label;
      if (main.children) {
        for (const sub of main.children) {
          if (sub.id === idOrLabel || sub.label === idOrLabel) return sub.label;
        }
      }
    }
  }

  // 2. Check standard flat lists
  const allItems = [...GENRES, ...MOODS, ...THEMES, ...SOUND_STYLES, ...INSTRUMENT_SOUNDS];
  const matched = allItems.find(item => item.id === idOrLabel || item.label === idOrLabel);
  if (matched) return matched.label;

  // 3. Fallback: Format raw string (e.g., "tropical-house" -> "Tropical House")
  return String(idOrLabel)
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
};


const pickPrimaryGenreValue = (value: any): string => {
  if (Array.isArray(value)) {
    const first = value.find((item) => String(item || '').trim());
    return pickPrimaryGenreValue(first || '');
  }

  const text = decodeSoridrawCustomKeyword(value);
  if (!text) return '';

  const bracketMatch = text.match(/^\[([^\]]+)\]/);
  const genreText = bracketMatch?.[1] || text;
  const first = genreText
    .split(/\s*(?:,|·|\+)\s*/)
    .map((part) => part.trim())
    .find(Boolean);

  return first || genreText;
};

export const normalizeDisplayGenreLabel = (label: string): string => {
  const normalized = String(label || '')
    .replace(/^\[|\]$/g, '')
    .replace(/\bRnb\b/gi, 'R&B')
    .replace(/\bR\s*&\s*B\b/gi, 'R&B')
    .replace(/\s+/g, ' ')
    .trim();

  if (/^Contemporary R&B$/i.test(normalized)) return 'R&B';
  return normalized;
};

const normalizeGenreKeywordLabel = (label: string): string => {
  return String(label || '')
    .replace(/^\[|\]$/g, '')
    .replace(/\bRnb\b/gi, 'R&B')
    .replace(/\bR\s*&\s*B\b/gi, 'R&B')
    .replace(/\s+/g, ' ')
    .trim();
};

const stripGenreDescription = (value: string): string => {
  const text = normalizeGenreKeywordLabel(value)
    .replace(/^genre\s*[:：-]\s*/i, '')
    .trim();

  if (!text) return '';

  const primary = text
    .split(/\s*(?:,|·|\+)\s*/)
    .map((part) => part.trim())
    .find(Boolean) || text;

  return primary
    .replace(/\s+(?:with|featuring|feat\.?|blended with|mixed with)\s+.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
};

const extractPromptGenreText = (song: any): string => {
  const promptText = String(song?.prompt || song?.finalPrompt || song?.generatedPrompt || '').trim();
  if (!promptText) return '';

  const genreLineMatch = promptText.match(/^\s*\[Genre\]\s*([^\n\r]+)/im);
  if (genreLineMatch?.[1]) {
    return stripGenreDescription(genreLineMatch[1]);
  }

  const inlineMatch = promptText.match(/\[Genre\]\s*([^\n\r]+)/i);
  return inlineMatch?.[1] ? stripGenreDescription(inlineMatch[1]) : '';
};


export const getResolvedGenre = (song: any): string => {
  if (!song) return 'Song';

  const hasCustomGenreInput = Boolean(
    String(song.appliedKeywords?.customGenreInput || '').trim() ||
    isSoridrawCustomKeyword(song.genre) ||
    (Array.isArray(song.subGenre) && song.subGenre.some(isSoridrawCustomKeyword)) ||
    (Array.isArray(song.appliedKeywords?.subGenre) && song.appliedKeywords.subGenre.some(isSoridrawCustomKeyword))
  );

  const defaultCandidates = [
    song.subGenre,
    song.midGenre,
    song.genre,
    song.appliedKeywords?.subGenre?.[0],
    song.appliedKeywords?.subGenreIds?.[0],
    song.appliedKeywords?.midGenre?.[0],
    song.appliedKeywords?.midGenreIds?.[0],
    song.appliedKeywords?.genre?.[0],
    extractPromptGenreText(song),
  ];

  const rawCandidates = hasCustomGenreInput
    ? [
        extractPromptGenreText(song),
        song.appliedKeywords?.customGenreInput,
        song.subGenre,
        song.genre,
        song.appliedKeywords?.subGenre?.[0],
        song.appliedKeywords?.genre?.[0],
      ]
    : defaultCandidates;

  const raw = rawCandidates
    .map((value) => stripGenreDescription(pickPrimaryGenreValue(value)))
    .find((value) => Boolean(value));

  if (!raw) {
    // Final fallback from title string if keywords are missing (legacy)
    const titleMatch = song.title?.match(/^\[([^\]]+)\]/);
    if (titleMatch?.[1]) {
      const fallbackGenre = pickPrimaryGenreValue(titleMatch[1]);
      return normalizeDisplayGenreLabel(getKeywordLabel(fallbackGenre) || fallbackGenre) || 'Song';
    }
    return 'Song';
  }

  const label = getKeywordLabel(raw);
  return normalizeDisplayGenreLabel(label || raw) || 'Song';
};


