// 저장소 소스와 기록된 SHA 로 운영 활성 모듈을 오프라인 재현한다(네트워크·배포 없음).
// 사용: node scripts/reconstruct-media-worker-suno-share-base.mjs <작업 폴더> — DOCS/SUNO_SHARE_EXACT_PATCH.md
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { patchCatalogFields, sha256 } from '../.deploy/media-worker-title-revision-exact-patch.mjs';
const W = process.argv[2];
const dir = join(W, 'src390/cloudflare/media-worker');
const src = JSON.parse(readFileSync(join(dir, 'wrangler.jsonc'), 'utf8'));
const prod = src.env.production;
const rel = join(dir, '.release-system/production');
rmSync(rel, { recursive: true, force: true }); mkdirSync(rel, { recursive: true });
writeFileSync(join(rel, 'wrangler.jsonc'), JSON.stringify({ name: 'soridraw-media', main: '../../src/index.js',
  compatibility_date: String(src.compatibility_date).slice(0, 10), keep_vars: true, vars: prod.vars,
  r2_buckets: prod.r2_buckets.map(({ binding, bucket_name }) => ({ binding, bucket_name })) }, null, 2) + '\n');
const env = { ...process.env, HOME: join(W, 'home'), USERPROFILE: join(W, 'home'), APPDATA: join(W, 'home'), XDG_CONFIG_HOME: join(W, 'home'), WRANGLER_SEND_METRICS: 'false' };
const r = spawnSync(process.execPath, [join(dir, 'node_modules/wrangler/bin/wrangler.js'), 'deploy', '--config', join(rel, 'wrangler.jsonc'), '--dry-run', '--outdir', join(rel, 'bundle')], { cwd: dir, env, encoding: 'utf8' });
if (r.status !== 0) { console.log(r.stdout, r.stderr); process.exit(1); }
const b = readFileSync(join(rel, 'bundle/index.js'));
console.log('BUNDLE_390', b.length, sha256(b));
assert.equal(sha256(b), 'cf6c86115676cafdcc45a768fbe5fb447d09b9daf698654c8f60f55268c9f775', '390aa307 번들 SHA 불일치');
// app380 3필드 패치 (80a6cdd20/510d46606 워크플로와 동일한 치환)
const allow = /(?:const|var|let) MUSIC_NOTE_CATALOG_FIELDS\s*=\s*\[[\s\S]*?\];/g;
let s = b.toString('utf8'); const m = [...s.matchAll(allow)]; if (m.length !== 1) throw new Error('allowlist ' + m.length);
let a = m[0][0];
for (const [from, to] of [['musicNoteFolderIds','noteFolderIds'],['noteFolderId','noteFolderUpdatedAt'],['sharedNoteFolderId','sharedNoteFolderUpdatedAt']]) {
  const rx = new RegExp(`(['"])${from}\\1`, 'g'); if ([...a.matchAll(rx)].length !== 1) throw new Error('anchor ' + from);
  a = a.replace(rx, (_, q) => q + from + q + ', ' + q + to + q);
}
s = s.replace(m[0][0], a);
console.log('APP380', Buffer.byteLength(s), sha256(Buffer.from(s)));
assert.equal(sha256(Buffer.from(s)), 'e1fff3ade71001c94eea74eef44490dd4cf0b7131981065463ab9b511e118138', 'app380 SHA 불일치');
const { patched } = patchCatalogFields(s);
console.log('TITLEREV', Buffer.byteLength(patched), sha256(Buffer.from(patched)));
assert.equal(sha256(Buffer.from(patched)), '8f1032cb689926b351db713cb60d7f196c5db6b9f010bf050169fe78b9c7a322', '활성 모듈 SHA 불일치');
writeFileSync(join(W, 'active-reconstructed.js'), patched);
