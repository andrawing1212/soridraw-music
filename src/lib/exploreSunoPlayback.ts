// Only the public card's selected link and primary link are eligible.
// A publication ID, generation ID or secondary take is not a Suno song ID.
export function sunoTarget(value?: string | null) {
  if (!value || !/^https:\/\/(?:www\.)?suno\.com\//i.test(value)) return null;
  const path = value.split(/[?#]/, 1)[0].replace(/^https:\/\/(?:www\.)?suno\.com/i, '');
  const canonical = /^\/(?:song|embed)\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/?$/i.exec(path);
  if (canonical) {
    const id = canonical[1].toLowerCase();
    return { original: 'https://suno.com/song/' + id, frame: 'https://suno.com/embed/' + id };
  }
  const short = /^\/s\/([A-Za-z0-9_-]{1,128})\/?$/.exec(path);
  return short ? { original: 'https://suno.com/s/' + short[1], frame: null } : null;
}

export function playbackTarget(selected: string, primary?: string | null) {
  const target = sunoTarget(selected);
  if (!target || target.frame) return target;
  const known = sunoTarget(primary);
  return known?.frame ? known : target;
}
