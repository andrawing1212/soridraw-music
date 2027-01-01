// Per-detail request scope. No timers, retry loops, or additional database reads.
export type DetailScope = { callerUid: string; targetUid: string; epoch: number };
export function createMemberDetailReadSession() {
  let epoch = 0;
  let sequence = 0;
  let scope: DetailScope | null = null;
  let inFlight: number | null = null;
  return {
    open(callerUid: string, targetUid: string): DetailScope | null {
      if (scope?.callerUid === callerUid && scope.targetUid === targetUid) return null;
      scope = { callerUid, targetUid, epoch: ++epoch };
      inFlight = null;
      return scope;
    },
    current() { return scope; },
    matches(candidate: DetailScope | null) { return !!candidate && scope === candidate; },
    begin(candidate: DetailScope) {
      if (scope !== candidate || inFlight !== null) return null;
      inFlight = ++sequence;
      return inFlight;
    },
    accepts(candidate: DetailScope, ticket: number) { return scope === candidate && inFlight === ticket; },
    finish(candidate: DetailScope, ticket: number) {
      if (scope === candidate && inFlight === ticket) inFlight = null;
    },
    close() { scope = null; inFlight = null; },
  };
}

export function replaceSelectedMember<T extends { uid: string }>(rows: T[], fresh: T): T[] {
  return rows.map(row => row.uid === fresh.uid ? fresh : row);
}
export function recordedJoinDate(value: number | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}
