export function defaultMini(_width: number, _path: string) {
  return false; // Never hide official playback on navigation.
}

export function dragMini(current: boolean, dx: number, dy: number) {
  return Math.abs(dy) >= 22 && Math.abs(dy) > Math.abs(dx) ? dy > 0 : current;
}
