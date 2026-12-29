export function defaultMini(_width: number, _path: string) {
  return false; // Never hide official playback on navigation.
}

export function dragMini(current: boolean, dx: number, dy: number) {
  return Math.abs(dy) >= 22 && Math.abs(dy) > Math.abs(dx) ? dy > 0 : current;
}

type LayoutRect = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

// A document footer may be painted above a fixed dock by the existing Studio
// Black stacking contract. Give it the same lower visible boundary as the
// scroll viewport would have, without changing its flow, z-index or scroll host.
export function footerViewportOcclusion(footer: LayoutRect, dock: LayoutRect) {
  if (footer.right <= dock.left || footer.left >= dock.right) return 0;
  return Math.max(0, Math.min(footer.bottom - footer.top, footer.bottom - dock.top));
}
