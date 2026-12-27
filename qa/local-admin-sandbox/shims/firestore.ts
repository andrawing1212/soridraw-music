import { connectFirestoreEmulator, getFirestore as realGet, initializeFirestore as realInit } from '@firebase/firestore';
export * from '@firebase/firestore';
const connected = new WeakSet<object>();
const connect = <T extends object>(db: T): T => {
  if (!connected.has(db)) {
    connected.add(db);
    try {
      connectFirestoreEmulator(db as never, window.location.hostname, Number(window.location.port));
      // connectFirestoreEmulator 는 ssl 을 끈다. HTTPS 화면에서는 다시 켠다.
      const internal = db as unknown as { _getSettings(): object; _setSettings(next: object): void };
      if (window.location.protocol === 'https:') internal._setSettings({ ...internal._getSettings(), ssl: true });
    }
    catch (error) { console.error('[LOCAL] Firestore emulator 연결 실패', error); throw error; }
  }
  return db;
};
export const initializeFirestore: typeof realInit = (...args) => connect(realInit(...args));
export const getFirestore = ((...args: unknown[]) => connect((realGet as (...a: unknown[]) => object)(...args))) as typeof realGet;
