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
console.log('verify-v2-lite-quality: PASS');
