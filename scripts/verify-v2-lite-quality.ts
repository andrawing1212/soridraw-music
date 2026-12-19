import assert from 'node:assert/strict';
import { recoverV2HardBanCard } from '../src/services/generation/v2/lyricHardBanV2';
import { findLyricHardBanViolations } from '../src/constants/lyricClicheGuard';
import { generateSongV2, parseV2SongResponseText } from '../src/services/generation/v2/songEngineV2';

// #1603 / 7862478865 성공 기록의 제목과 V2 형식만 재사용. 본문은 합성 mock.
const song = {
  title: '우산 두 개가 엇갈린 날',
  productionPrompt: '[Genre] Soul\n[Sound] brushed snare\n[Mood] quiet\n[Vocals] close\n[Production] slow swing\n[Audio quality improved to masterpiece]',
  lyrics: { korean: '[Verse 1]\n둘 다 우산을 접었어', english: '[Verse 1]\nWe both closed our umbrellas' },
};
const json = JSON.stringify(song);
const literal = 'a ```b``` c';
assert.equal(parseV2SongResponseText('{} {"note":"ok"} ' + json).title, song.title);
assert.equal(parseV2SongResponseText('```json\n' + JSON.stringify({ ...song, lyrics: literal }) + '\n```').lyrics.korean, literal);
for (const raw of [json.slice(0, -1), json.slice(0, -1) + ',}']) {
  assert.throws(() => parseV2SongResponseText(raw), /JSON parse 오류/);
}

const models = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
async function mock(params: object, text: string | Error, chain = models) {
  let calls = 0;
  try {
    return await generateSongV2(params, {
      getAI: () => ({}),
      modelChain: chain,
      generateContentWithModelFallback: async (_, request, context, order) => {
        calls++;
        assert.equal(context, 'generateSong v2 clean-room');
        assert.deepEqual(order, chain);
        assert.equal(request.model, chain[0]);
        assert.deepEqual(request.config.responseSchema.required, ['title', 'productionPrompt', 'lyrics']);
        assert.match(request.config.systemInstruction, /playing technique/);
        if (text instanceof Error) throw text;
        return { text };
      },
    });
  } finally {
    assert.equal(calls, 1);
  }
}

for (const chain of [models, models.slice(1)]) {
  const result = await mock({ lyricLanguages: ['ko', 'en'] }, json, chain);
  assert.deepEqual(result.lyrics, song.lyrics);
  assert.equal(result.prompt, song.productionPrompt);
}
const fallback = await mock({
  customGenreInput: 'soul', pointSounds: ['soft_bell'], customMoodInput: 'quiet',
  customThemeInput: 'reunion', includeLyrics: false,
}, JSON.stringify({ ...song, productionPrompt: '' }));
assert.match(fallback.prompt, /\[Genre\] soul/);
assert.match(fallback.prompt, /\[Sound\] Soft Bell/);
assert.match(fallback.prompt, /\[Mood\] quiet, reunion/);
assert.match(fallback.prompt, /\[Vocals\] Instrumental only/);
assert.deepEqual(fallback.lyrics, { korean: '', english: '' });
await assert.rejects(mock({}, new Error('429')), /429/);
await assert.rejects(mock({}, 'malformed'), /JSON parse 오류/);
assert.equal(recoverV2HardBanCard(song.lyrics.korean, {}), song.lyrics.korean);
const params = { userLyricClicheGuard: { hardBanTerms: ['빨간 우산'] } };
const original = '[Verse 1]\n네온사인 아래 기다려\n같이 걷자\n빨간 우산\n[Chorus 1]\n미로\n[Verse 2]\n늦은 건\n너 때문이야\n한 발 더';
const recovered = recoverV2HardBanCard(original, params);
assert.deepEqual(findLyricHardBanViolations(recovered, params), []);
assert.equal(recovered.split('\n').length, original.split('\n').length);
assert.ok(recovered.startsWith('[Verse 1]\n간판 불빛 아래 기다려\n같이 걷자\n같이 걷자'));
assert.match(recovered, /\[Chorus 1\]\n[^\[]/);
assert.equal(recoverV2HardBanCard('[Verse 1]\nUnder neon signs', {}), '[Verse 1]\nUnder shop lights');
const pair = recoverV2HardBanCard('[Verse 1]\n내가 웃은 건\n미로\n비가 와서\n둘이 걸어', {});
assert.deepEqual(findLyricHardBanViolations(pair, {}), []);
assert.throws(() => recoverV2HardBanCard('[Verse 1]\n미로', {}), /보존할 수 있는/);
// 실제 공개 진입점을 번들한다. 마지막 검사만 복구 함수에 결함을 주입한다.
const { build } = await import('esbuild');
const bundle = await build({
  entryPoints: ['src/services/geminiService.ts'],
  bundle: true, write: false, platform: 'browser', format: 'cjs',
  plugins: [{
    name: 'offline-generation',
    setup(builder) {
      builder.onResolve({ filter: /^(\.\.\/firebase|\.\/geminiProxyClient|\.\/generation\/v2\/lyricHardBanV2)$/ }, ({ path }) => ({ path, namespace: 'mock' }));
      builder.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({
        contents: `export const db = null;
          export const recoverV2HardBanCard = recoverCard;
          export const auth = { currentUser: { uid: "offline" } };
          export const createGeminiServerProxy = () => ({ models: { generateContent: offlineRequest } });`,
      }));
    },
  }],
});
const calls: string[] = [];
let input = song;
let correction = '{}';
let bypassRecovery = false;
const recoverCard = (source: string, params: unknown) =>
  bypassRecovery ? source : recoverV2HardBanCard(source, params);
const service = { exports: {} as typeof import('../src/services/geminiService') };
new Function('module', 'recoverCard', 'offlineRequest', bundle.outputFiles[0].text)(service, recoverCard, async (request: any) => {
  const context = request.__soridrawMeta.context;
  calls.push(context);
  if (context === 'generateSong v2 clean-room') return { text: JSON.stringify(input) };
  assert.equal(context, 'rewriteLyricHardBanCards');
  return { text: correction };
});
const generate = () => {
  calls.length = 0;
  return service.exports.generateSong({ generationEngineVersion: 'v2', lyricLanguages: ['ko', 'en'] } as any);
};
const normal = await generate();
assert.deepEqual(normal.lyrics, song.lyrics);
assert.deepEqual(calls, ['generateSong v2 clean-room']);
input = { ...song, lyrics: {
  korean: '[Verse 1]\n둘 다 우산을 접었어\n미로 속에 미로\n[Chorus 1]\n미로',
  english: '[Verse 1]\nWe both closed our umbrellas\n[Chorus 1]\nUnder neon signs',
} };
const failed = await generate();
assert.deepEqual(calls, ['generateSong v2 clean-room', 'rewriteLyricHardBanCards']);
assert.equal(failed.lyrics.korean, '[Verse 1]\n둘 다 우산을 접었어\n둘 다 우산을 접었어\n[Chorus 1]\n둘 다 우산을 접었어');
assert.equal(failed.lyrics.english, '[Verse 1]\nWe both closed our umbrellas\n[Chorus 1]\nUnder shop lights');
assert.ok('lyricsByLanguage' in failed.appliedKeywords);
assert.deepEqual(failed.appliedKeywords.lyricsByLanguage, { ko: failed.lyrics.korean, en: failed.lyrics.english });
correction = JSON.stringify({ cards: [
  { key: 'korean', replacements: [{ lineNumber: 3, text: '비를 맞고 걸어' }, { lineNumber: 5, text: '이대로 걷자' }] },
  { key: 'secondary', replacements: [{ lineNumber: 4, text: 'Walk with me' }] },
] });
const fixed = await generate();
assert.match(fixed.lyrics.korean, /비를 맞고 걸어\n\[Chorus 1\]\n이대로 걷자/);
assert.match(fixed.lyrics.english, /Walk with me$/);
assert.deepEqual(calls, ['generateSong v2 clean-room', 'rewriteLyricHardBanCards']);
correction = '{}';
bypassRecovery = true;
await assert.rejects(generate(), /금지어가 최종 결과에 남아/);
assert.deepEqual(calls, ['generateSong v2 clean-room', 'rewriteLyricHardBanCards']);
console.log('verify-v2-lite-quality: PASS');
