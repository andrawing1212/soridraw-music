// Offline only. Execute only synthetic handlers built from the reviewed Git blobs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { rewriteActive } from './explore-profile-active-anchors.mjs';
import { patchActiveCore } from './explore-profile-inactive-stage.mjs';

const blob = id => execFileSync('git', ['cat-file', 'blob', id], { maxBuffer: 4000000, encoding: 'utf8' });
const base = blob('8f800e685b30a035dfc50dabe11db131bf638a22');
const reviewed = blob('95f2d4d774fce2a7ea349fdbda52302e7e673881');
const handlers = ['handleMyProfileUpdate', 'handleProfileMediaUpload', 'handleProfileMediaBatchUpload248', 'handleProfileMediaGet'];
function declaration(source, name) {
  const start = source.indexOf('async function ' + name + '(');
  const end = source.indexOf('\n}', start);
  assert.ok(start >= 0 && end > start);
  return source.slice(start, end + 2);
}

// Reproduce all four lengths and the internal pivot positions without padding
// inside any handler. Gaps are synthetic, including 74 extra name registrations.
const binary = createRequire(import.meta.url).resolve('@esbuild/' + process.platform + '-' + process.arch +
  (process.platform === 'win32' ? '/esbuild.exe' : '/bin/esbuild'));
const built = execFileSync(binary, ['--keep-names', '--format=esm', '--target=es2022'], {
  input: handlers.map(name => declaration(base, name)).join('\n'), encoding: 'utf8',
});
const dependencies = ['throwApi', 'json', 'parseProfileGenres', 'patchPublicProfileBundle245',
  'isExploreR2CatalogEnabled066', 'syncExploreCatalogArtist066', 'invalidatePublicProfileFirstViewEdgeCache',
  'fetchFirestoreDocument', 'firstNonEmptyString', 'requireExploreAuth', 'enforceUserRateLimit',
  'getProfileMediaKey', 'refreshOrPrebuildPublicProfileFirstView'];
const prefix = 'const serverCuratedLike466 = (() => { return 466 })(); // 한글\nvar RATE_LIMITS, __name;\n' +
  dependencies.map(name => 'function ' + name + '(){}').join('\n');
let fixture = prefix;
for (const [i, start] of [792432, 821886, 833041, 837820].entries()) {
  fixture += ' '.repeat(start - Buffer.byteLength(fixture) - 1) + '\n' + declaration(built, handlers[i]) + '\n';
  if (i === 1) {
    for (let j = 0; j < 75; j++) {
      fixture += '__name' + (j || '') + '(handleProfileMediaUpload, "handleProfileMediaUpload");\n';
    }
  }
}
fixture += ' '.repeat(2472603 - Buffer.byteLength(fixture));
const short = fixture.replace(/(?<!\.)\b(request|env|cors|mutation252|authContext|body)\b/g,
  name => name[0].padEnd(name.length));
const candidate = patchActiveCore(short);

test('active offsets, 466 and all intervening registrations survive composition', () => {
  const plain = patchActiveCore(fixture);
  assert.ok(plain.startsWith(prefix));
  assert.ok(plain.endsWith(fixture.slice(fixture.indexOf('async function handleProfileMediaGet('))));
  const gap = fixture.slice(fixture.indexOf('__name(handleProfileMediaUpload'), fixture.indexOf('async function handleProfileMediaBatchUpload248'));
  assert.ok(plain.includes(gap));
  for (const name of handlers.slice(1, 3)) assert.ok(declaration(plain, name) === declaration(reviewed, name));
  assert.ok(candidate.includes('handleMyProfileNicknameOnly097(r, e, c, a, b)'));
});

test('offset, count, dependency, writer, syntax and double-application failures hold', () => {
  for (const name of ['delegatedAuth252', 'media252', 'nickname', 'baseline251', 'writeMediaWarm251',
    'writeMediaRecovery251', 'baselineBatch251', 'writeProfile248', 'writeProfileRecovery251']) {
    const changed = fixture.replace(new RegExp('^(  (?:const|let) )' + name + ' =', 'm'), '$1_' + name.slice(1) + ' =');
    assert.throws(() => patchActiveCore(changed), /ACTIVE_PIVOT/, name);
  }
  assert.throws(() => patchActiveCore(' ' + fixture), /ACTIVE_FUNCTION_BOUNDARY/);
  assert.throws(() => patchActiveCore(fixture + 'function handleProfileMediaUpload2(){}'), /ACTIVE_FUNCTION_COUNT/);
  assert.throws(() => patchActiveCore(fixture + '// const serverCuratedLike466 = (() => {'), /ANCHOR/);
  assert.throws(() => patchActiveCore(fixture.replace('let publicProfile = null;', 'let baseline251 = null;  ')), /ACTIVE_PIVOT_baseline251/);
  assert.throws(() => patchActiveCore(fixture.replace('function json(', 'function xxxx(')), /ACTIVE_DEPENDENCY/);
  assert.throws(() => patchActiveCore(fixture.replaceAll('is_public = 1', 'is_public = 0')), /ACTIVE_WRITERS/);
  assert.throws(() => patchActiveCore(fixture + 'const = ;'), /CORE_SYNTAX/);
  assert.throws(() => patchActiveCore(fixture + 'var PROFILE_MEDIA_CONTRACT_098;'), /CORE_SYNTAX/);
  assert.throws(() => patchActiveCore(candidate), /ALREADY_PATCHED/);
});

// Keep all four handler ranges and the total byte length unchanged. The
// statement-level checks must reject these even without the inventory pin.
function mutate(before, after) {
  assert.ok(fixture.includes(before) && after.length <= before.length);
  const changed = fixture.replace(before, () => after.padEnd(before.length));
  assert.equal(Buffer.byteLength(changed), Buffer.byteLength(fixture));
  return changed;
}

test('nested pivot shadows in the owning handler or another handler hold', () => {
  const known = 'const knownPublic251 = validExploreProfileR2Bundle020(baseline251);';
  assert.throws(() => patchActiveCore(mutate(known, '{ let baseline251 = null; }')), /ACTIVE_PIVOT_baseline251/);
  assert.throws(() => patchActiveCore(mutate(known, '{ const {writeMediaWarm251} = {}; }')), /ACTIVE_PIVOT_writeMediaWarm251/);
  assert.throws(() => patchActiveCore(mutate(known, '{ let writeProfileRecovery251; }')), /ACTIVE_PIVOT_writeProfileRecovery251/);
});

test('same handler length with changed pivot end, length or position holds', () => {
  assert.throws(() => patchActiveCore(mutate('let baseline251 = null;\n  try', 'let baseline251 = null ;\n try')), /ACTIVE_PIVOT_baseline251/);
  assert.throws(() => patchActiveCore(mutate('"writeMediaWarm251");\n  const', '"writeMediaWarm251") ;\n const')), /ACTIVE_PIVOT_writeMediaWarm251/);
  assert.throws(() => patchActiveCore(mutate('  const writeMediaRecovery251 =', '   const writeMediaRecovery251=')), /ACTIVE_PIVOT_writeMediaRecovery251/);
});

test('same-length writer changes to SQL, bindings and terminal call hold', () => {
  const sql = 'SET ${column} = ?, profile_customized = 1';
  const bind = '.bind(publicUrl, now, authContext.uid).run()';
  assert.throws(() => patchActiveCore(mutate(sql, sql.replace('= 1', '= 0'))), /ACTIVE_WRITERS/);
  assert.throws(() => patchActiveCore(mutate(bind, '.bind(now, publicUrl, authContext.uid).run()')), /ACTIVE_WRITERS/);
  assert.throws(() => patchActiveCore(mutate(bind, bind.replace('.run()', '.all()'))), /ACTIVE_WRITERS/);
});

// Exercise anchor validation directly, without weakening the stage's Git pins.
function rejectsReference(changed) {
  assert.ok(changed !== reviewed);
  const check = (ok, code) => { if (!ok) throw Error(code); };
  assert.throws(() => rewriteActive(fixture, changed, check), /REFERENCE_BOUNDARY/);
}

test('097 requires exactly one mode and nickname boundary inside update', () => {
  const update = declaration(reviewed, handlers[0]);
  const marker = '// SORIDRAW_PROFILE_NICKNAME_ONLY_097_20261222';
  const replaceUpdate = code => reviewed.replace(update, () => code);
  rejectsReference(reviewed + '\n// const nickname = ');
  rejectsReference(replaceUpdate(update.replace('const nickname = ', 'let nickname = ')) + '\n// const nickname = ');
  rejectsReference(replaceUpdate(update.replace(marker, marker + '\n  ' + marker)));
  rejectsReference(replaceUpdate(update.replace(marker, '')) + '\n' + marker);
  rejectsReference(replaceUpdate(update.replace('const bio = ', '{ const nickname = "shadow"; }\n  const bio = ')));
});

test('098 rejects duplicate, misplaced or non-adjacent contract and handler boundaries', () => {
  const contract = '// SORIDRAW_PROFILE_MEDIA_PRIVATE_SAFE_098_20261222\nconst PROFILE_MEDIA_CONTRACT_098';
  rejectsReference(reviewed + '\n/* ' + contract + ' */');
  rejectsReference(reviewed.replace(contract, 'const PROFILE_MEDIA_CONTRACT_098') + '\n/* ' + contract + ' */');
  rejectsReference(reviewed + '\n// __name(handleProfileMediaUpload,');
  rejectsReference(reviewed + '\n// async function handleProfileMediaBatchUpload248(');
  rejectsReference(reviewed.replace('async function handleProfileMediaGet(', 'void 0;\nasync function handleProfileMediaGet('));
});

function program(source) {
  return ['handleMyProfileNicknameOnly097', 'ensureOwnProfileRowForMedia098', ...handlers.slice(0, 3)]
    .map(name => declaration(source, name)).join('\n') + '\n' +
    source.match(/const PROFILE_MEDIA_CONTRACT_098 = "[^"]+";/)[0] +
    '\n[handleMyProfileUpdate, handleProfileMediaUpload, handleProfileMediaBatchUpload248]';
}
const programs = [reviewed, candidate].map(program);

async function exercise(code, { index = 0, body, delegated, visibility = 0, denied, oldName = 'old' }) {
  const db = new DatabaseSync(':memory:');
  const events = [];
  try {
    db.exec(`CREATE TABLE public_profiles (uid TEXT PRIMARY KEY, nickname, avatar_url, background_url, bio,
      handle, genre_override, spotify_url, instagram_url, tiktok_url, created_at, updated_at, profile_customized, is_public);
      CREATE TABLE profile_search_fts (uid, nickname, bio);`);
    if (visibility !== null) db.prepare("INSERT INTO public_profiles (uid,nickname,bio,is_public) VALUES ('u',?,'keep',?)").run(oldName, visibility);
    const env = {
      DB: {
        prepare(sql) {
          const stmt = db.prepare(sql);
          return { bind: (...args) => ({
            first() { events.push(sql.trim().split(/\s/)[0]); return stmt.get(...args); },
            run() { events.push('write'); return stmt.run(...args); },
          }) };
        },
        batch: statements => statements.map(s => s.run()),
      },
      PROFILE_MEDIA: { put(key) { events.push('put:' + key); } },
    };
    const authContext = { uid: 'u' };
    const api = runInNewContext(code, {
      URL, Date: { now: () => 123 }, RATE_LIMITS: {}, __name: fn => fn,
      requireExploreAuth() { if (denied === 'auth') throw Error('UNAUTHORIZED'); return authContext; },
      enforceUserRateLimit() { events.push('rate'); }, readJsonBody: () => body,
      json: value => value.data, throwApi(code) { throw Error(code); },
      parseProfileGenres: () => [], isExploreR2CatalogEnabled066: () => false,
      patchPublicProfileBundle245() { events.push('bundle'); return {}; },
      invalidatePublicProfileFirstViewEdgeCache() { events.push('invalidate'); },
      getProfileMediaKey: (_, kind) => kind, firstNonEmptyString: (...args) => args.find(Boolean) || '',
      fetchFirestoreDocument: () => denied === 'row' ? null : { nickname: 'member' },
    });
    const image = { type: 'image/webp', arrayBuffer: () => new ArrayBuffer(8) };
    const req = { method: 'PUT', url: 'https://example.invalid/', arrayBuffer: image.arrayBuffer,
      headers: { get: key => key === 'Content-Type' ? image.type : null }, formData: () => ({ get: () => image }) };
    let result;
    try {
      result = await api[index](req, env, {}, index === 1 ? 'avatar' : delegated ? { body, authContext } : null);
    } catch (error) {
      result = { error: error.message };
    }
    return { result: JSON.parse(JSON.stringify(result)), events, row: db.prepare('SELECT * FROM public_profiles').get() };
  } finally {
    db.close();
  }
}
async function compare(input) {
  const [reference, actual] = await Promise.all(programs.map(code => exercise(code, input)));
  assert.deepEqual(actual, reference);
  return actual;
}

test('097 partial edit, 20-character limit, legacy unchanged and delegated/full path', async () => {
  const edit = { mode: 'nickname_only', nickname: '가'.repeat(20), bio: 'x'.repeat(201) };
  const saved = await compare({ body: edit });
  assert.equal(saved.result.profile.nickname, edit.nickname);
  assert.equal(saved.row.bio, 'keep');
  assert.equal(saved.row.is_public, 0);
  const long = { ...edit, nickname: edit.nickname + '나' };
  assert.equal((await compare({ body: long })).result.error, 'INVALID_NICKNAME');
  const same = await compare({ body: long, oldName: long.nickname });
  assert.equal(same.result.profile.nickname, long.nickname);
  assert.deepEqual(same.events, ['rate', 'SELECT']);
  assert.equal((await compare({ body: { mode: 'bad' } })).result.error, 'INVALID_PROFILE_MODE');
  assert.equal((await compare({ body: long, delegated: true })).result.error, 'INVALID_BIO');
  assert.equal((await compare({ body: { nickname: long.nickname, bio: edit.bio } })).result.error, 'INVALID_BIO');
});

for (const index of [1, 2]) {
  test('098 ' + handlers[index] + ' visibility, eligibility before R2 and contract', async () => {
    for (const visibility of [0, 1, null]) {
      const { result, events, row } = await compare({ index, visibility });
      assert.equal(row.is_public, visibility ?? 0);
      assert.equal(result.isPublic, visibility === 1);
      assert.equal(result.profileMediaContract, 'private-safe-098');
      assert.equal(result.url ?? result.avatarUrl, row.avatar_url);
      assert.ok(events.indexOf('SELECT') >= 0 && events.indexOf('SELECT') < events.indexOf('put:avatar'));
      assert.equal(events.filter(e => e.startsWith('put:')).length, index);
      assert.equal(events.includes('bundle'), visibility === 1);
      assert.equal(events.includes('invalidate'), visibility === 1);
    }
    for (const denied of ['auth', 'row']) {
      const { result, events } = await compare({ index, visibility: null, denied });
      assert.equal(result.error, denied === 'auth' ? 'UNAUTHORIZED' : 'USER_PROFILE_NOT_FOUND');
      assert.equal(events.filter(e => e.startsWith('put:')).length, 0);
    }
  });
}
