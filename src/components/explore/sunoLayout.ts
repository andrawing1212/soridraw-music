export function defaultMini(width: number, path: string) {
  return width >= 1100 && path !== '/explore';
}

export function dragMini(current: boolean, dx: number, dy: number) {
  return Math.abs(dy) >= 22 && Math.abs(dy) > Math.abs(dx) ? dy > 0 : current;
}
