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
