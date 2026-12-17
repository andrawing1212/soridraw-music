import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc } from 'firebase/firestore';

const HOST = '127.0.0.1:8080';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, HOST, 'run only against local demo Firestore emulator');
const projectId = 'demo-soridraw-gemini4-hydrogen';
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const env = await initializeTestEnvironment({
  projectId,
  firestore: { host: '127.0.0.1', port: 8080, rules },
});
const HYDROGEN = 'gemini-4-hydrogen';
const userRecord = (uid) => ({
  uid,
  role: 'free',
  accountStatus: 'active',
  paymentStatus: 'none',
  favoriteCount: 0,
  songGeneratedCount: 0,
});
const byUid = (db, uid) => doc(db, 'users', uid);
const checks = [];
const check = async (label, fn) => { await fn(); checks.push(label); };

try {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(byUid(db, 'owner'), userRecord('owner'));
    await setDoc(byUid(db, 'other'), userRecord('other'));
  });
  const owner = env.authenticatedContext('owner').firestore();
  const other = env.authenticatedContext('other').firestore();
  const ownerDoc = byUid(owner, 'owner');

  await check('Hydrogen legacy single is accepted', () =>
    assertSucceeds(updateDoc(ownerDoc, { generationPreferences: {
      autoModelFallback: false, fixedModel: HYDROGEN,
    } })));
  await check('Hydrogen ordered 1-4 list and legacy mirror accepted', () =>
    assertSucceeds(updateDoc(ownerDoc, { generationPreferences: {
      autoModelFallback: false, fixedModel: HYDROGEN,
      fixedModels: [HYDROGEN, 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.6-flash'],
    } })));
  await check('Hydrogen second in ordered list accepted', () =>
    assertSucceeds(updateDoc(ownerDoc, { generationPreferences: {
      autoModelFallback: false, fixedModel: 'gemini-3.5-flash-lite',
      fixedModels: ['gemini-3.5-flash-lite', HYDROGEN],
    } })));
  await check('existing saved 3.8 legacy remains accepted', () =>
    assertSucceeds(updateDoc(ownerDoc, { generationPreferences: {
      autoModelFallback: false, fixedModel: 'gemini-3.8-flash',
      fixedModels: ['gemini-3.8-flash'],
    } })));
  await check('reject duplicate Hydrogen', () =>
    assertFails(updateDoc(ownerDoc, { generationPreferences: {
      autoModelFallback: false, fixedModel: HYDROGEN,
      fixedModels: [HYDROGEN, HYDROGEN],
    } })));
  await check('reject 5 selected models', () =>
    assertFails(updateDoc(ownerDoc, { generationPreferences: {
      autoModelFallback: false, fixedModel: HYDROGEN,
      fixedModels: [HYDROGEN, 'gemini-3.8-flash','gemini-3.6-flash',
        'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
    } })));
  await check('reject unknown models', () =>
    assertFails(updateDoc(ownerDoc, { generationPreferences: {
      autoModelFallback: false, fixedModel: 'gemini-4-unofficial',
      fixedModels: ['gemini-4-unofficial'],
    } })));
  await check('reject arbitrary new fields', () =>
    assertFails(updateDoc(ownerDoc, { generationPreferences: {
      autoModelFallback: false, fixedModel: HYDROGEN,
      fixedModels: [HYDROGEN], extraRole: 'master',
    } })));
  await check('another user cannot change owner model selection', () =>
    assertFails(updateDoc(byUid(other, 'owner'), { generationPreferences: {
      autoModelFallback: false, fixedModel: HYDROGEN, fixedModels: [HYDROGEN],
    } })));
  assert.equal(checks.length, 9);
  console.log('GEMINI4_HYDROGEN_EMULATOR_PASS=' + checks.length);
} finally {
  await env.cleanup();
}
