import { connectDatabaseEmulator, getDatabase as realGet } from '@firebase/database';
import { PROJECT_ID } from '../constants.mjs';
export * from '@firebase/database';
const connected = new WeakSet<object>();
export const getDatabase: typeof realGet = (...args) => {
  // HTTPS 화면에서 connectDatabaseEmulator 는 ws:// 로만 붙어 차단된다. 같은 origin 의 https URL 을 주면 wss:// 가 된다.
  if (window.location.protocol === 'https:') return realGet(args[0], `${window.location.origin}?ns=${PROJECT_ID}-default-rtdb`);
  const db = realGet(...args);
  if (!connected.has(db)) {
    connected.add(db);
    connectDatabaseEmulator(db, window.location.hostname, Number(window.location.port));
  }
  return db;
};
