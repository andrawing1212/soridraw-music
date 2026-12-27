// LOCAL 격리 샌드박스 공통 값. 전부 가상 값이며 운영 프로젝트·키와 무관하다.
export const PROJECT_ID = 'demo-soridraw-local';
export const API_KEY = 'demo-local-api-key';
// HTTPS 모드는 PC 의 http://localhost 서버와 동시에 띄울 수 있게 모든 포트를 1000 올린다(Node 전용, 브라우저 코드는 PORTS 를 쓰지 않는다).
const OFFSET = globalThis.process?.env?.SANDBOX_HTTPS_CERTS ? 1000 : 0;
export const PORTS = Object.fromEntries(Object.entries({ app: 5199, auth: 9199, firestore: 8185, database: 9105, hub: 4410, logging: 4510, firestoreWs: 9155 })
  .map(([name, port]) => [name, port + OFFSET]));
export const ACCOUNTS = {
  admin: { email: 'admin@local.test', password: 'local-sandbox-only', name: 'LOCAL 관리자', role: 'admin' },
  user: { email: 'user@local.test', password: 'local-sandbox-only', name: 'LOCAL 일반', role: 'free' },
};
