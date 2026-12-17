import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const source = fs.readFileSync('src/services/geminiProxyClient.ts', 'utf8');
const extract = s=> {
const chain=s.match(/const INITIAL_SONG_MODEL_CHAIN = \[[\s\S]*?\] as const;/)[0].replace(" as const","");
const active=s.match(/const ACTIVE_INITIAL_SONG_MODEL_CHAIN = [^;]+;/)[0];
const language=s.match(/const LANGUAGE_MIX_MODEL_CHAIN = \[[\s\S]*?\] as const;/)[0].replace(" as const","");
const fun=name=>{const i=s.indexOf("function "+name+"("),end=s.indexOf("\n}\n",i)+2;if(i<0||end<2)throw Error(name);return s.slice(i,end).replace(/: any(?=[,)])/g,"").replace(/: string\[\](?= \{)/g,"").replace(/: string(?=\))/g,"").replace(/: boolean(?= \{)/g,"").replace(/: unknown(?=\))/g,"")};
return [chain,active,language, ...["normalizeRequestedModelChain","isLanguageMixWholeRewriteContext","isInitialSongGenerationContext","resolveLatencyModelChain"].map(fun)].join("\n");
};
const build = new Function('getGeminiModelCooldown', 'isGeminiModelServerAvailable', 'DEFAULT_GEMINI_FIXED_MODEL',
  extract(source) + '\\nreturn resolveLatencyModelChain;'.replace('\\n','\n'));
const ready = model => model !== 'gemini-3.8-flash';
const cases = [
  [
    "initial",
    {},
    [
      "gemini-3.7-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite"
    ],
    "generateSong",
    [
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
      "gemini-3.6-flash"
    ]
  ],
  [
    "v2",
    {},
    [
      "gemini-3.7-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite"
    ],
    "generateSong v2",
    [
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
      "gemini-3.6-flash"
    ]
  ],
  [
    "both lite",
    {
      "gemini-3.8-flash": 20,
      "gemini-3.6-flash": 10
    },
    [
      "gemini-3.7-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite"
    ],
    "generateSong",
    [
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite"
    ]
  ],
  [
    "first cooldown",
    {
      "gemini-3.5-flash-lite": 10
    },
    [
      "gemini-3.7-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite"
    ],
    "generateSong",
    [
      "gemini-3.1-flash-lite",
      "gemini-3.6-flash"
    ]
  ],
  [
    "single",
    {},
    [
      "gemini-3.8-flash"
    ],
    "generateSong",
    [
      "gemini-3.5-flash-lite"
    ]
  ],
  [
    "compact single",
    {},
    [
      "gemini-3.6-flash"
    ],
    "generateSongCompactFallback",
    [
      "gemini-3.6-flash"
    ]
  ],
  [
    "all cooling",
    {
      "gemini-3.5-flash-lite": 40,
      "gemini-3.1-flash-lite": 30,
      "gemini-3.8-flash": 20,
      "gemini-3.6-flash": 10
    },
    [
      "gemini-3.7-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite"
    ],
    "generateSong",
    [
      "gemini-3.6-flash"
    ]
  ],
  [
    "other",
    {},
    [
      "gemini-3.7-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite"
    ],
    "translateLyrics",
    [
      "gemini-3.7-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite"
    ]
  ]
];
for (const [name, cooldowns, requested, context, expected] of cases) {
  test(name, () => {
    const route = build(model => cooldowns[model] ? { remainingMs: cooldowns[model] } : null, ready, 'gemini-3.5-flash-lite');
    assert.deepEqual(route({ context, modelChain: requested }, { model: requested[0] }), expected);
  });
}

test('all four daily quota cooldowns fail closed before a proxy request', () => {
  const route = build(() => ({ remainingMs: 10_000, reason: 'daily_quota_exhausted' }), ready, 'gemini-3.5-flash-lite');
  assert.throws(
    () => route({ context: 'generateSong', modelChain: ['gemini-3.6-flash', 'gemini-3.5-flash-lite'] }, { model: 'gemini-3.6-flash' }),
    (error) => error?.status === 429 && /GEMINI_RATE_LIMITED/.test(error?.message || ''),
  );
});

test('a transient cooldown still permits only the earliest-expiry probe', () => {
  const route = build((model) => ({
    remainingMs: model === 'gemini-3.6-flash' ? 1000 : 20_000,
    reason: model === 'gemini-3.6-flash' ? 'quota_or_rate_limit' : 'daily_quota_exhausted',
  }), ready, 'gemini-3.5-flash-lite');
  assert.deepEqual(
    route({ context: 'generateSong v2', modelChain: ['gemini-3.6-flash', 'gemini-3.5-flash-lite'] }, { model: 'gemini-3.6-flash' }),
    ['gemini-3.6-flash'],
  );
});

test('service rejects all-daily exhaustion before reducing the chain to a singleton', () => {
  const service = fs.readFileSync('src/services/geminiService.ts', 'utf8');
  const start = service.indexOf('  const cooledModels = limitedModelChain');
  const end = service.indexOf('  if (autoFallbackEnabled && cooledModels.length', start);
  assert.ok(start >= 0 && end > start);
  const route = new Function('limitedModelChain', 'getGeminiModelCooldown',
    service.slice(start, end) + '\nreturn runtimeModelChain;');
  const daily = () => ({ reason: 'daily_quota_exhausted', remainingMs: 10000 });
  const models = ['gemini-3.5-flash-lite','gemini-3.1-flash-lite','gemini-3.8-flash','gemini-3.6-flash'];
  for (const chain of [models, [models[0]]]) {
    assert.throws(() => route(chain, daily), error => error.status === 429);
  }
  assert.deepEqual(route(models, model => model === models[0] ? daily() : null), models.slice(1));
});


test('all outgoing automatic models exclude the unavailable 3.8 ID', () => {
  const route = build(() => null, ready, 'gemini-3.5-flash-lite');
  for (const context of ['generateSong','generateSong v2','generateSongCompactFallback','translateLyrics']) {
    const values = route({context,modelChain:['gemini-3.8-flash','gemini-3.6-flash']},{model:'gemini-3.8-flash'});
    assert.ok(values.every(m => m !== 'gemini-3.8-flash'));
  }
  const service = fs.readFileSync('src/services/geminiService.ts', 'utf8');
  const prefs = fs.readFileSync('src/services/geminiModelPreferences.ts', 'utf8');
  assert.ok(service.includes('isGeminiModelServerAvailable("gemini-3.8-flash")'));
  assert.ok(prefs.includes('export const GEMINI_38_SERVER_READY = false;'));
});
