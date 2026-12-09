const SORIDRAW_CHUNK_LOAD_RECOVERY_047 = true;
const RECOVERY_STORAGE_KEY = 'soridraw_chunk_load_recovery_v1';
const RECOVERY_COOLDOWN_MS = 60_000;
let installed = false;
let reloadStarted = false;

const errorMessage = (value: unknown): string => {
  if (value instanceof Error) return String(value.message || value.name || '');
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'message' in value) {
    return String((value as { message?: unknown }).message || '');
  }
  return '';
};

export const isStaleChunkLoadError = (value: unknown): boolean => {
  const message = errorMessage(value).toLowerCase();
  if (!message) return false;
  return message.includes('failed to fetch dynamically imported module')
    || message.includes('error loading dynamically imported module')
    || message.includes('importing a module script failed')
    || message.includes('chunkloaderror')
    // Vite CSS preload of a lazy page whose hashed CSS was replaced by a
    // newer deploy while this tab still runs the previous index.html.
    || message.includes('unable to preload css')
    || (/loading chunk\s+.+\s+failed/.test(message));
};

const recoverySignature = (value: unknown): string => errorMessage(value).trim().slice(0, 800);

// Render a neutral update state only while a single safe reload is eligible.
// Any second stale-asset failure inside 60 seconds must reveal the error,
// even if a different lazy chunk failed.
export const shouldShowStaleChunkRecovery = (value: unknown): boolean => {
  if (typeof window === 'undefined' || !isStaleChunkLoadError(value)) return false;
  if (reloadStarted) return true;
  try {
    const raw = window.sessionStorage.getItem(RECOVERY_STORAGE_KEY);
    if (raw) {
      const previous = JSON.parse(raw) as { at?: number };
      const age = Date.now() - Number(previous?.at || 0);
      if (age >= 0 && age < RECOVERY_COOLDOWN_MS) return false;
    }
  } catch {
    // Without persistent tab storage there is no cross-reload guard.
    return false;
  }
  return true;
};

export const recoverFromStaleChunkError = (value: unknown): boolean => {
  if (reloadStarted) return isStaleChunkLoadError(value);
  if (!shouldShowStaleChunkRecovery(value)) return false;
  const signature = recoverySignature(value);
  try {
    const marker = JSON.stringify({ signature, at: Date.now() });
    window.sessionStorage.setItem(RECOVERY_STORAGE_KEY, marker);
    if (window.sessionStorage.getItem(RECOVERY_STORAGE_KEY) !== marker) return false;
  } catch {
    // Never auto-reload without a persisted guard or clear user data.
    return false;
  }
  reloadStarted = true;
  try {
    window.location.reload();
  } catch {
    reloadStarted = false;
    return false;
  }
  return true;
};

export const installChunkLoadRecovery = (): void => {
  if (typeof window === 'undefined' || installed) return;
  installed = true;
  window.addEventListener('unhandledrejection', (event) => {
    void recoverFromStaleChunkError(event.reason);
  });
  window.addEventListener('error', (event) => {
    const errorEvent = event as ErrorEvent;
    void recoverFromStaleChunkError(errorEvent.error || errorEvent.message);
  });
  // Vite reports failed JS/CSS preloads here before rethrowing. Only a stale
  // asset that starts the one guarded reload is swallowed; anything else is
  // rethrown unchanged by Vite.
  window.addEventListener('vite:preloadError', (event) => {
    if (recoverFromStaleChunkError((event as Event & { payload?: unknown }).payload)) event.preventDefault();
  });
};

void SORIDRAW_CHUNK_LOAD_RECOVERY_047;
