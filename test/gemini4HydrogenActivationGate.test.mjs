import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = (relativePath) => readFileSync(new URL('../' + relativePath, import.meta.url), 'utf8');
const app = source('src/pages/MyPage.tsx');
const preferences = source('src/services/geminiModelPreferences.ts');
const proxy = source('src/services/geminiProxyClient.ts');
const service = source('src/services/geminiService.ts');
const functions = source('functions/src/index.ts');
const rules = source('firestore.rules');

const MODEL = 'gemini-4-hydrogen';
const block = (text, start, end) => {
  const i = text.indexOf(start);
  assert.notEqual(i, -1, 'missing contract anchor: ' + start);
  const j = text.indexOf(end, i + start.length);
  assert.notEqual(j, -1, 'missing contract end: ' + end);
  return text.slice(i, j);
};

const option = app.match(/\{\s*id:\s*'gemini-4-hydrogen',\s*name:\s*'([^']+)',\s*ready:\s*(true|false)\s*\}/);
const models = block(preferences, 'export const GEMINI_FIXED_MODEL_IDS = [', '] as const');
const allowed = block(functions, 'const GEMINI_ALLOWED_MODELS = new Set([', ']);');
const route = block(functions, 'const callGeminiGenerateContent = async', 'const config =');
const ruleSingle = block(rules, "(!('fixedModel' in request.resource.data.generationPreferences)", "(!('fixedModels' in request.resource.data.generationPreferences)");
const ruleList = block(rules, "(!('fixedModels' in request.resource.data.generationPreferences)", '// Tiny per-feature cache');
const autoChain = block(service, 'const GEMINI_TEXT_MODEL_CHAIN = [', '];');
const initialChain = block(proxy, 'const INITIAL_SONG_MODEL_CHAIN = [', '] as const;');
const languageMix = block(proxy, 'const LANGUAGE_MIX_MODEL_CHAIN = [', '] as const;');
const fastRepair = block(proxy, 'const FAST_REPAIR_MODEL_CHAIN = [', '] as const;');

test('Gemini 4 means official Gemini 4 Hydrogen ID, not an invented 4.0 alias', () => {
  assert.ok(option, 'Hydrogen must have an explicit, gated entry in MyPage');
  assert.match(option[1], /Hydrogen/);
  assert.equal(MODEL, 'gemini-4-hydrogen');
});

test('never activate a model in UI unless Firestore and backend source both accept it', () => {
  const isReady = option?.[2] === 'true';
  if (isReady) {
    assert.ok(models.includes(MODEL), 'Hydrogen must be selectable as a normalized local model ID');
    assert.ok(ruleSingle.includes(MODEL), 'legacy fixedModel must be writable');
    assert.ok(ruleList.includes(MODEL), 'ordered fixedModels must be writable');
    assert.ok(allowed.includes(MODEL), 'Cloud Function request guard must explicitly allow Hydrogen');
    assert.ok(route.includes(MODEL) && route.includes('callGeminiInteraction'),
      'Hydrogen must route through the Interactions API, not the legacy GenerateContent branch');
    assert.ok(functions.includes('response_format'), 'schema-constrained JSON must be forwarded');
    assert.ok(functions.includes('thinking_level'), 'Gemini 4 thinking level must be handled');
    assert.ok(functions.includes('store: false'), 'privacy-preserving stateless Interactions policy must remain');
  } else {
    assert.ok(!models.includes(MODEL), 'disabled UI model must not be accepted into new saved model intents');
  }
});

test('Gemini 4 remains manual opt-in, without unexpectedly changing any automatic/fixup order', () => {
  for (const [name, list] of [
    ['automatic', autoChain],
    ['initial song', initialChain],
    ['language mix', languageMix],
    ['repair', fastRepair],
  ]) {
    assert.ok(!list.includes(MODEL), name + ' chain must not silently spend a more expensive model');
  }
  assert.match(rules, /fixedModels\.size\(\) <= 4/, 'selection count must stay capped at 4');
});

test('the existing Gemini Interactions transport retains bounded output and JSON schema support', () => {
  const interaction = block(functions, 'const callGeminiInteraction = async', 'const callGeminiGenerateContent = async');
  assert.match(interaction, /generation_config/);
  assert.match(interaction, /generationConfig\.max_output_tokens/);
  assert.match(interaction, /response_format/);
  assert.match(interaction, /stream: true/);
  assert.match(interaction, /store: false/);
});

// This checks repository source only. Actual activation additionally requires:
// 1. independently approved Firestore Rules release + active readback,
// 2. exact, independently approved Functions revision containing Hydrogen,
// 3. a dedicated authorized key/API schema smoke check (no user data),
// 4. only THEN changing MyPage ready to true and Hosting rollout.
// Passing this offline test alone never establishes real API availability.
