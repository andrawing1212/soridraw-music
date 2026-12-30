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
