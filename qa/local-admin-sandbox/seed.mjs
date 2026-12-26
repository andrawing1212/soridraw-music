// Emulator 에 합성 계정·사용자 문서를 넣는다(127.0.0.1 전용).
import { ACCOUNTS, API_KEY, PORTS, PROJECT_ID } from './constants.mjs';

const call = async (url, method, body) => {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(`${method} ${url} → ${response.status} ${JSON.stringify(data)}`);
  return data;
};
const value = (v) => typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: v };

export async function seed() {
  const auth = `http://127.0.0.1:${PORTS.auth}/identitytoolkit.googleapis.com/v1`;
  const docs = `http://127.0.0.1:${PORTS.firestore}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
  for (const account of Object.values(ACCOUNTS)) {
    const { localId } = await call(`${auth}/accounts:signUp?key=${API_KEY}`, 'POST', { email: account.email, password: account.password });
    await call(`${auth}/projects/${PROJECT_ID}/accounts:update`, 'POST', { localId, emailVerified: true, displayName: account.name });
    const now = Date.now();
    const data = { uid: localId, email: account.email, displayName: account.name, role: account.role, accountStatus: 'active', paymentStatus: 'none', createdAt: now, lastLoginAt: now, favoriteCount: 0, songGeneratedCount: 0 };
    await call(`${docs}/users/${localId}`, 'PATCH', { fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, value(v)])) });
  }
}
