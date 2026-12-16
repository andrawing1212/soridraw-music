// Server-side admission for the private lyric fence.
// The publication writers (Explore Worker) do not maintain _musicNoteSongFences, so
// gate visibility is never trusted as proof of privacy. Every eligibility/save call
// re-reads the authoritative production Explore D1 state through the existing public
// track-detail route, which answers 404 NOT_FOUND unless the track row is
// `is_public = 1 AND status = 'published'`. Anything else fails closed.
export const MUSIC_NOTE_EXPLORE_API_PRODUCTION = 'https://soridraw-explore-api.andrawing1212.workers.dev';

type FetchLike = (url: string, init: Record<string, any>) => Promise<{ status: number; json: () => Promise<any> }>;
type Options = { fetchImpl: FetchLike; apiBase?: string; timeoutMs?: number };

const sourceIdOk = (v: string) => v.length > 0 && v.length <= 180 && !v.includes('/') && v !== '.' && v !== '..';

export function musicNoteExploreTrackId(uid: string, sourceId: string): string {
  return `music_note_${uid}_${sourceId}`;
}

export function createMusicNotePrivateLyricAdmissionP0(options: Options) {
  const base = new URL(options.apiBase ?? MUSIC_NOTE_EXPLORE_API_PRODUCTION);
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash || (base.pathname !== '/' && base.pathname !== ''))
    throw Error('music-note-admission-config');
  const origin = base.origin;
  const timeoutMs = Math.max(500, Math.floor(options.timeoutMs ?? 5000));
  return async (uid: string, sourceId: string): Promise<boolean> => {
    if (typeof uid !== 'string' || typeof sourceId !== 'string' || !sourceIdOk(uid) || !sourceIdOk(sourceId)) return false;
    const url = `${origin}/v1/tracks/${encodeURIComponent(musicNoteExploreTrackId(uid, sourceId))}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await options.fetchImpl(url, {
        method: 'GET', redirect: 'error', cache: 'no-store', signal: controller.signal,
        headers: { accept: 'application/json' },
      });
      // 200 = currently public; 5xx/other = unverifiable. Both refuse admission.
      if (response.status !== 404) return false;
      let body: any;
      try { body = await response.json(); } catch { return false; }
      return body?.ok === false && body?.code === 'NOT_FOUND';
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  };
}
