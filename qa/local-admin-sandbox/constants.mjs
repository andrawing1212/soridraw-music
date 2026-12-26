// LOCAL 격리 샌드박스 공통 값. 전부 가상 값이며 운영 프로젝트·키와 무관하다.
export const PROJECT_ID = 'demo-soridraw-local';
export const API_KEY = 'demo-local-api-key';
export const PORTS = { app: 5199, auth: 9199, firestore: 8185, database: 9105, hub: 4410, logging: 4510, firestoreWs: 9155 };
export const ACCOUNTS = {
  admin: { email: 'admin@local.test', password: 'local-sandbox-only', name: 'LOCAL 관리자', role: 'admin' },
  user: { email: 'user@local.test', password: 'local-sandbox-only', name: 'LOCAL 일반', role: 'free' },
};
