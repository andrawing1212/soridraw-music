import { EXPLORE_API_BASE } from '../config/exploreEnvironment';

const exploreMediaOrigins = new Set([
  'https://soridraw-explore-api.andrawing1212.workers.dev',
  'https://soridraw-explore-preview.andrawing1212.workers.dev',
  'https://soridraw-explore-test.andrawing1212.workers.dev',
]);

export const resolveExploreProfileMediaUrl = (source: string): string => {
  let url: URL;
  try {
    url = new URL(source);
  } catch {
    return source;
  }
  if (url.username || url.password || !exploreMediaOrigins.has(url.origin)
    || !/^\/v1\/profile-media\/[^/]+\/(avatar|background)$/.test(url.pathname)) {
    return source;
  }

  // Shared profile records can retain the Worker URL of the upload environment.
  return `${EXPLORE_API_BASE}${url.pathname}${url.search}${url.hash}`;
};
