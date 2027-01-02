// One in-flight read and one latest pending target; never retry rejected reads.
export function createAdminPresenceRequestGate() {
  type Request = { key: string; run: () => Promise<void> };
  let active: Request | null = null;
  let pending: Request | null = null;
  return {
    async request(key: string, run: () => Promise<void>): Promise<void> {
      if (active) {
        pending = active.key === key ? null : { key, run };
        return;
      }
      active = { key, run };
      try {
        while (active) {
          try { await active.run(); }
          finally {
            active = pending;
            pending = null;
          }
        }
      } finally {
        active = null;
        pending = null;
      }
    },
    clearPending() { pending = null; },
  };
}

export function getDeviceRecordCounts(devices: { state: string; connectionCount: number }[], total: number, suppressed: boolean) {
  const connected = suppressed ? 0 : devices.filter(d => d.state !== 'offline' && d.connectionCount > 0).length;
  const remaining = Math.max(0, total - devices.length);
  return { connected, remaining, historicalShown: devices.length - connected };
}

// The polling cohort is the loaded member documents, never the filtered,
// sorted, or paginated presentation. Advance only when a read actually starts.
export function createAdminPresenceBatchCursor() {
  let offset = 0;
  return {
    reset() { offset = 0; },
    next(loadedUids: readonly string[], explicitUid?: string): string[] {
      const ids = [...new Set(loadedUids.filter(Boolean))].sort();
      if (explicitUid !== undefined) return ids.includes(explicitUid) ? [explicitUid] : [];
      if (!ids.length) return [];
      if (offset >= ids.length) offset = 0;
      const batch = ids.slice(offset, offset + 50);
      offset = (offset + batch.length) % ids.length;
      return batch;
    },
  };
}

// One initial read per admin session if automatic checking is enabled.
// Member/filter changes or adding pages cannot trigger another initial read.
export function createAdminPresenceInitialGate() {
  let startedEpoch: number | undefined;
  return {
    take(epoch: number, enabled: boolean, ready: boolean): boolean {
      if (!enabled || !ready || startedEpoch === epoch) return false;
      startedEpoch = epoch;
      return true;
    },
  };
}

// No immediate read, visibility listener, or retry on configuration changes.
// The caller owns the single initial read; subsequent reads are clock-driven.
export function startAdminPresenceRefresh(
  intervalMs: number,
  isVisible: () => boolean,
  refresh: () => void,
  timer: { setInterval: (callback: () => void, ms: number) => number; clearInterval: (id: number) => void },
): () => void {
  if (intervalMs <= 0) return () => {};
  const id = timer.setInterval(() => { if (isVisible()) refresh(); }, intervalMs);
  return () => timer.clearInterval(id);
}
