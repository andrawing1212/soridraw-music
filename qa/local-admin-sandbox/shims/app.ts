import { initializeApp as realInitializeApp } from '@firebase/app';
import { API_KEY, PROJECT_ID } from '../constants.mjs';
export * from '@firebase/app';
// 호출부가 넘긴 설정은 버린다(운영 값 사용 금지).
export const initializeApp = () => realInitializeApp({
  apiKey: API_KEY,
  projectId: PROJECT_ID,
  authDomain: `${PROJECT_ID}.firebaseapp.com`,
  appId: '1:000000000000:web:0000000000000000',
  databaseURL: `https://${PROJECT_ID}-default-rtdb.firebaseio.com`,
});
