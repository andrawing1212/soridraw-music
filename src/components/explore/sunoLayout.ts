export function defaultMini(_width: number, _path: string) {
  return false; // Never hide official playback on navigation.
}

export function dragMini(current: boolean, dx: number, dy: number) {
  return Math.abs(dy) >= 22 && Math.abs(dy) > Math.abs(dx) ? dy > 0 : current;
}

// The embed is cross-origin, so its title can only be estimated from the song
// title. 108px: official thumbnail column. 160px: room for a "[Genre] " prefix.
export function fitsIntegratedToolbar(width: number, title: string, handle: boolean) {
  let text = 0;
  for (const char of title) text += char.codePointAt(0)! >= 0x1100 ? 15 : 10.5;
  return width >= 500 && width >= 108 + text + 160 + (handle ? 260 : 216) + 12;
}

type LayoutRect = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

// A document footer may be painted above a fixed dock by the existing Studio
// Black stacking contract. Give it the same lower visible boundary as the
// scroll viewport would have, without changing its flow, z-index or scroll host.
export function footerViewportOcclusion(footer: LayoutRect, dock: LayoutRect) {
  if (footer.right <= dock.left || footer.left >= dock.right) return 0;
  return Math.max(0, Math.min(footer.bottom - footer.top, footer.bottom - dock.top));
}

const WORKSPACE_PATHS = ['/studio', '/history', '/suno-library'];

// Route-entry default on phones: true = collapse, false = expand, null = keep
// the user's choice. Moves inside Workspace are not a new entry.
export function routeEntryMini(from: string, to: string): boolean | null {
  if (from === to) return null;
  if (to === '/explore') return false;
  return WORKSPACE_PATHS.includes(to) && !WORKSPACE_PATHS.includes(from) ? true : null;
}

// Studio bottom dock. Only a side-by-side split keeps the player inside the
// result pane; every other layout uses everything between the visible rails.
export function studioDockInsets(
  viewportWidth: number,
  pane: LayoutRect | null | undefined,
  builder: LayoutRect | null | undefined,
  splitter: LayoutRect | null | undefined,
  leftRail: LayoutRect | null | undefined,
  rightRail: LayoutRect | null | undefined,
) {
  const width = (rect?: LayoutRect | null) => rect ? rect.right - rect.left : 0;
  if (pane && width(pane) >= 288 && builder && width(builder) > 0 && pane.left >= builder.right - 1) {
    const hit = width(splitter) > 0 && splitter!.left < pane.right && splitter!.right > pane.left;
    return {
      left: Math.max(0, pane.left, hit ? splitter!.right : 0),
      right: Math.max(0, viewportWidth - pane.right),
    };
  }
  // A rail touches its own edge; an off-screen or full-width drawer is not one.
  const rail = (rect?: LayoutRect | null) => width(rect) > 0 && width(rect) < viewportWidth / 2;
  return {
    left: rail(leftRail) && leftRail!.left <= 1 ? Math.max(0, leftRail!.right) : 0,
    right: rail(rightRail) && Math.abs(viewportWidth - rightRail!.right) <= 16
      ? Math.max(0, viewportWidth - rightRail!.left) : 0,
  };
}

// Desktop Studio's actual right rail is the only anchor; no center fallback.
// The normal 292px rail leaves 280px for the card (6px side margins).
export function studioRailDockBounds(rail: LayoutRect, viewportWidth: number, viewportHeight: number) {
  const start = Math.max(0, rail.left);
  const end = Math.min(viewportWidth, rail.right);
  const width = Math.max(0, end - start);
  const thumbOnly = width >= 48 && width < 100;
  const gap = thumbOnly ? (width - 48) / 2 : 6;
  return {
    left: start + gap,
    right: Math.max(0, viewportWidth - end + gap),
    bottom: Math.max(0, viewportHeight - rail.bottom) + 6,
    width: Math.max(0, width - gap * 2),
    thumbOnly,
  };
}
