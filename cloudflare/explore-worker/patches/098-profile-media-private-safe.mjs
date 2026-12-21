import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const remoteDir = process.env.SORIDRAW_REMOTE_WORKER_DIR;
if (!remoteDir) throw new Error('SORIDRAW_REMOTE_WORKER_DIR is required.');
const workerPath = join(remoteDir, 'worker.js');
let source = readFileSync(workerPath, 'utf8');

const marker = 'SORIDRAW_PROFILE_MEDIA_PRIVATE_SAFE_098_20261222';
if (source.includes(marker)) {
  console.log('[SORIDRAW Worker] profile media private-safe guard already applied.');
  process.exit(0);
}

// #1603 아바타/배경 사진 단독 저장(PUT /v1/me/profile-media/:kind, PUT /v1/me/profile-media)
//  - 인증·rate limit·입력 검증 이후, R2 put 이전에 본인 공개 프로필 행을 확보한다(거부/실패 시 R2 쓰기 0).
//  - 행이 없는 본인 회원: 기존 UID/Firebase 계정 정보를 재사용해 is_public=0 으로 지연 생성(자동 공개·곡 공개 없음).
//  - UPDATE 는 is_public 컬럼을 건드리지 않아 기존 값을 원자적으로 보존한다(RETURNING 으로 현재 값 확인).
//  - 응답에 호환 추가 필드 isPublic / profileMediaContract 를 싣는다(구 클라이언트는 무시).

const contract = 'private-safe-098';

function replaceOnce(text, anchor, replacement, label) {
  if (text.split(anchor).length !== 2) throw new Error(`098 ${label} anchor missing or ambiguous`);
  return text.replace(anchor, () => replacement);
}

// ---- helper (handleProfileMediaUpload 바로 앞) ----
const helper = `// ${marker}
const PROFILE_MEDIA_CONTRACT_098 = "${contract}";
async function ensureOwnProfileRowForMedia098(env, authContext, now) {
  const uid = String(authContext?.uid || "").trim();
  if (!uid) throwApi("UNAUTHORIZED", "\\uB85C\\uADF8\\uC778\\uC774 \\uD544\\uC694\\uD569\\uB2C8\\uB2E4.", 401);
  const readRow = async () => await env.DB.prepare(
    "SELECT is_public FROM public_profiles WHERE uid = ? LIMIT 1"
  ).bind(uid).first();
  let row = await readRow();
  if (row) return { isPublic: Number(row.is_public || 0) === 1, created: false };
  // 행 없는 본인 회원: 기존 지연 생성 경로(upsertPublicProfileFromFirebase)와 같은 계정 정보를 쓰되 비공개로 만든다.
  const userData = await fetchFirestoreDocument(["users", uid], authContext);
  if (!userData) {
    throwApi("USER_PROFILE_NOT_FOUND", "\\uC0AC\\uC6A9\\uC790 \\uD504\\uB85C\\uD544\\uC744 \\uD655\\uC778\\uD558\\uC9C0 \\uBABB\\uD588\\uC2B5\\uB2C8\\uB2E4.", 409);
  }
  const emailPrefix = String(authContext.email || "").split("@")[0].trim();
  const nickname = firstNonEmptyString(
    userData.nickname,
    userData.displayName,
    authContext.displayName,
    emailPrefix,
    "SORIDRAW \\uC0AC\\uC6A9\\uC790"
  ).slice(0, 80);
  const avatarUrl = firstNonEmptyString(userData.photoURL, authContext.picture).slice(0, 4e3);
  // DO NOTHING: 동시 요청이 먼저 만든(또는 공개로 전환한) 행을 절대 덮어쓰지 않는다.
  await env.DB.prepare(\`
    INSERT INTO public_profiles (uid, nickname, avatar_url, bio, is_public, created_at, updated_at)
    VALUES (?, ?, ?, '', 0, ?, ?)
    ON CONFLICT(uid) DO NOTHING
  \`).bind(uid, nickname, avatarUrl, now, now).run();
  row = await readRow();
  if (!row) throwApi("PROFILE_NOT_FOUND", "\\uD504\\uB85C\\uD544\\uC744 \\uC800\\uC7A5\\uD558\\uC9C0 \\uBABB\\uD588\\uC2B5\\uB2C8\\uB2E4.", 409);
  return { isPublic: Number(row.is_public || 0) === 1, created: true };
}
__name(ensureOwnProfileRowForMedia098, "ensureOwnProfileRowForMedia098");
`;

// ---- 1) handleProfileMediaUpload 본문 교체 ----
const upStart = source.indexOf('async function handleProfileMediaUpload(');
if (upStart < 0 || source.indexOf('async function handleProfileMediaUpload(', upStart + 1) >= 0) throw new Error('098 handleProfileMediaUpload declaration missing or ambiguous');
const upEnd = source.indexOf('\n__name(handleProfileMediaUpload, "handleProfileMediaUpload");', upStart);
if (upEnd < 0) throw new Error('098 handleProfileMediaUpload end missing');
const upOld = source.slice(upStart, upEnd);
for (const needle of ['SORIDRAW_PROFILE_MEDIA_TARGETED_R2_246_20260930', 'writeMediaRecovery251', 'env.PROFILE_MEDIA.put(key, bytes']) {
  if (!upOld.includes(needle)) throw new Error(`098 handleProfileMediaUpload unexpected body: ${needle}`);
}
const headEnd = upOld.indexOf('  const now = Date.now();\n  const key = getProfileMediaKey(authContext.uid, kind);');
if (headEnd < 0) throw new Error('098 handleProfileMediaUpload head anchor missing');
const upHead = upOld.slice(0, headEnd).replace(
  '  // SORIDRAW_PROFILE_MEDIA_TARGETED_R2_246_20260930\n',
  `  // SORIDRAW_PROFILE_MEDIA_TARGETED_R2_246_20260930\n  // ${marker}\n`
);
const upNew = `${upHead}  const now = Date.now();
  // R2 쓰기 이전: 본인 행 확보(없으면 is_public=0 지연 생성). 실패/거부 시 여기서 끝나 R2 쓰기 0.
  await ensureOwnProfileRowForMedia098(env, authContext, now);
  const key = getProfileMediaKey(authContext.uid, kind);
  await env.PROFILE_MEDIA.put(key, bytes, {
    httpMetadata: { contentType: "image/webp", cacheControl: "public, max-age=3600" },
    customMetadata: { uid: authContext.uid, kind, updatedAt: String(now) }
  });

  const origin = new URL(request.url).origin;
  const publicUrl = \`\${origin}/v1/profile-media/\${encodeURIComponent(authContext.uid)}/\${kind}?v=\${now}\`;
  const column = kind === "avatar" ? "avatar_url" : "background_url";

  // is_public 은 SET 에 넣지 않는다: 기존 값(공개/비공개) 원자적 보존. RETURNING 으로 최종 값 확인.
  const writeMedia098 = async () => await env.DB.prepare(\`
    UPDATE public_profiles
    SET \${column} = ?, profile_customized = 1, updated_at = ?
    WHERE uid = ?
    RETURNING is_public
  \`).bind(publicUrl, now, authContext.uid).first();
  let written098 = await writeMedia098();
  if (!written098) {
    await ensureOwnProfileRowForMedia098(env, authContext, now);
    written098 = await writeMedia098();
  }
  if (!written098) throwApi("PROFILE_NOT_FOUND", "\\uD504\\uB85C\\uD544\\uC744 \\uC800\\uC7A5\\uD558\\uC9C0 \\uBABB\\uD588\\uC2B5\\uB2C8\\uB2E4.", 409);
  const isPublic098 = Number(written098.is_public || 0) === 1;

  // 비공개 프로필은 공개 R2 번들/첫 화면 캐시를 만들거나 갱신하지 않는다.
  if (isPublic098) {
    const profilePatch = kind === "avatar"
      ? { avatarUrl: publicUrl, updatedAt: now }
      : { backgroundUrl: publicUrl, updatedAt: now };
    const patchedBundle = await patchPublicProfileBundle245(env, authContext.uid, profilePatch, "", null);
    let refs = [authContext.uid];
    if (patchedBundle) {
      const handle = String(patchedBundle?.body?.data?.profile?.handle || '').trim().replace(/^@+/, '');
      if (handle) refs.push(handle);
    } else {
      // Cold repair only. Normal users with the shared R2 profile never enter this path.
      try { refs = await refreshOrPrebuildPublicProfileFirstView(env, authContext.uid); } catch {}
    }
    await invalidatePublicProfileFirstViewEdgeCache(request, refs);
  }

  return json({ ok: true, data: { kind, url: publicUrl, updatedAt: now, isPublic: isPublic098, profileMediaContract: PROFILE_MEDIA_CONTRACT_098 } }, 200, cors);
}`;
source = source.slice(0, upStart) + helper + upNew + source.slice(upEnd);

// ---- 2) 배치 업로드(PUT /v1/me/profile-media) ----
const batchStart = source.indexOf('async function handleProfileMediaBatchUpload248(');
if (batchStart < 0) throw new Error('098 batch declaration missing');
const batchEnd = source.indexOf('\nasync function handleProfileMediaGet(', batchStart);
if (batchEnd < 0) throw new Error('098 batch end missing');
let batch = source.slice(batchStart, batchEnd);
batch = replaceOnce(
  batch,
  '  const now = Date.now();\n  const origin = new URL(request.url).origin;\n  const avatarUrl =',
  `  const now = Date.now();\n  // ${marker}: R2 쓰기 이전 본인 행 확보(없으면 is_public=0), 거부 시 R2 쓰기 0.\n  await ensureOwnProfileRowForMedia098(env, authContext, now);\n  const origin = new URL(request.url).origin;\n  const avatarUrl =`,
  'batch pre-R2'
);
const tailStart = batch.indexOf('  let baselineBatch251 = null;');
const tailEnd = batch.lastIndexOf('  return json({ ok: true, data: { avatarUrl, backgroundUrl, updatedAt: now } }, 200, cors);');
if (tailStart < 0 || tailEnd < tailStart) throw new Error('098 batch tail anchor missing');
const tailEndFull = tailEnd + '  return json({ ok: true, data: { avatarUrl, backgroundUrl, updatedAt: now } }, 200, cors);'.length;
const batchTail = `  const writeProfileBatch098 = async () => await env.DB.prepare(\`
    UPDATE public_profiles
    SET avatar_url = ?, background_url = ?, profile_customized = 1, updated_at = ?
    WHERE uid = ?
    RETURNING is_public
  \`).bind(avatarUrl, backgroundUrl, now, authContext.uid).first();
  let written098 = await writeProfileBatch098();
  if (!written098) {
    await ensureOwnProfileRowForMedia098(env, authContext, now);
    written098 = await writeProfileBatch098();
  }
  if (!written098) {
    throwApi("PROFILE_NOT_FOUND", "\\uD504\\uB85C\\uD544\\uC744 \\uC800\\uC7A5\\uD558\\uC9C0 \\uBABB\\uD588\\uC2B5\\uB2C8\\uB2E4.", 409);
  }
  const isPublic098 = Number(written098.is_public || 0) === 1;

  if (isPublic098) {
    const patchedBundle = await patchPublicProfileBundle245(env, authContext.uid, {
      avatarUrl,
      backgroundUrl,
      updatedAt: now,
    }, "", null);
    let refs = [authContext.uid];
    if (patchedBundle) {
      const handle = String(patchedBundle?.body?.data?.profile?.handle || "").trim().replace(/^@+/, "");
      if (handle) refs.push(handle);
    } else {
      try { refs = await refreshOrPrebuildPublicProfileFirstView(env, authContext.uid); } catch {}
    }
    await invalidatePublicProfileFirstViewEdgeCache(request, refs);
  }

  return json({ ok: true, data: { avatarUrl, backgroundUrl, updatedAt: now, isPublic: isPublic098, profileMediaContract: PROFILE_MEDIA_CONTRACT_098 } }, 200, cors);`;
batch = batch.slice(0, tailStart) + batchTail + batch.slice(tailEndFull);
source = source.slice(0, batchStart) + batch + source.slice(batchEnd);

// ---- 3) 097 nickname_only: 행 없는 본인 회원도 공개 전환 없이(is_public=0) 지연 생성 ----
{
  const nStart = source.indexOf('async function handleMyProfileNicknameOnly097(');
  if (nStart < 0) throw new Error('098 requires 097 handleMyProfileNicknameOnly097');
  const nEnd = source.indexOf('\n__name(handleMyProfileNicknameOnly097', nStart);
  if (nEnd < 0) throw new Error('098 097 handler end missing');
  const nOld = source.slice(nStart, nEnd);
  const upsertCall = '    await upsertPublicProfileFromFirebase(env, authContext, now);';
  if (nOld.split(upsertCall).length !== 2) throw new Error('098 097 upsert anchor missing or ambiguous');
  const nNew = nOld.replace(upsertCall, () => `    // ${marker}: 외부 공개 자격이 불명확하므로 is_public=0 으로 생성(공개 전환은 사용자의 별도 동작).\n    await ensureOwnProfileRowForMedia098(env, authContext, now);`);
  source = source.slice(0, nStart) + nNew + source.slice(nEnd);
}

for (const needle of [marker, 'ensureOwnProfileRowForMedia098(env, authContext, now)', 'RETURNING is_public']) {
  if (!source.includes(needle)) throw new Error(`098 verification failed: ${needle}`);
}
writeFileSync(workerPath, source);
console.log('[SORIDRAW Worker] profile media private-safe guard applied.');
