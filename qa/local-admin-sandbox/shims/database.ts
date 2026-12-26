import { connectDatabaseEmulator, getDatabase as realGet } from '@firebase/database';
export * from '@firebase/database';
const connected = new WeakSet<object>();
export const getDatabase: typeof realGet = (...args) => {
  const db = realGet(...args);
  if (!connected.has(db)) {
    connected.add(db);
    connectDatabaseEmulator(db, window.location.hostname, Number(window.location.port));
  }
  return db;
};
