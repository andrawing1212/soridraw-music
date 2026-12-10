// Isolated-only import replacement for PR #1757's exact product service.
// This file is never loaded by the normal SORIDRAW app or its production build.
import { initializeApp } from 'firebase/app';
import { getDatabase, connectDatabaseEmulator } from 'firebase/database';
import { getAuth, connectAuthEmulator } from 'firebase/auth';

const qaApp = initializeApp({
  apiKey: 'demo-emulator-only-no-credential',
  authDomain: 'demo-soridraw-follow-1757.firebaseapp.com',
  projectId: 'demo-soridraw-follow-1757',
  appId: '1:111111111111:web:qa1757emulatoronly',
  databaseURL: 'https://demo-soridraw-follow-1757-default-rtdb.firebaseio.com',
}, 'qa1757-isolated');
export const realtimeDb = getDatabase(qaApp);
connectDatabaseEmulator(realtimeDb, '127.0.0.1', 9000);
export const qaAuth1757 = getAuth(qaApp);
connectAuthEmulator(qaAuth1757, 'http://127.0.0.1:9099', { disableWarnings: true });
