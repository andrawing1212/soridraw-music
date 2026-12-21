import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const remoteDir = process.env.SORIDRAW_REMOTE_WORKER_DIR;
if (!remoteDir) throw new Error('SORIDRAW_REMOTE_WORKER_DIR is required.');
const workerPath = join(remoteDir, 'worker.js');
let source = readFileSync(workerPath, 'utf8');

const marker = 'SORIDRAW_PROFILE_NICKNAME_ONLY_097_20261222';
if (source.includes(marker)) {
  console.log('[SORIDRAW Worker] profile nickname-only mode already applied.');
  process.exit(0);
}

// 1) PATCH /v1/me/profile {mode:'nickname_only'} dispatch. 인증·rate limit·body 읽기 이후,
//    기존 전체 저장 검증(닉네임 40자/핸들 필수 등)에 들어가기 전에 분리한다.
const bodyAnchor = `  const media252 = mutation252?.media && typeof mutation252.media === "object"
    ? mutation252.media
    : null;
  const nickname = String(body.nickname || "").trim().replace(/\\s+/g, " ");`;
if (source.split(bodyAnchor).length !== 2) throw new Error('097 handleMyProfileUpdate anchor missing or ambiguous');
const dispatch = `  const media252 = mutation252?.media && typeof mutation252.media === "object"
    ? mutation252.media
    : null;
  // ${marker}
  if (!mutation252 && body && Object.prototype.hasOwnProperty.call(body, "mode")) {
    if (body.mode === "nickname_only") {
      return await handleMyProfileNicknameOnly097(request, env, cors, authContext, body);
    }
    throwApi("INVALID_PROFILE_MODE", "\\uC9C0\\uC6D0\\uD558\\uC9C0 \\uC54A\\uB294 \\uD504\\uB85C\\uD544 \\uC800\\uC7A5 \\uBAA8\\uB4DC\\uC785\\uB2C8\\uB2E4.", 400);
  }
  const nickname = String(body.nickname || "").trim().replace(/\\s+/g, " ");`;
source = source.replace(bodyAnchor, () => dispatch);

// 2) 신규 handler. handleMyProfileUpdate 바로 앞에 정의(함수 선언 hoisting).
const fnAnchor = 'async function handleMyProfileUpdate(request, env, cors, mutation252 = null) {';
if (source.split(fnAnchor).length !== 2) throw new Error('097 handleMyProfileUpdate declaration ambiguous');
const handler = `// ${marker}
// 닉네임만 원자적으로 갱신한다. 소개/배경/아바타/장르/SNS/핸들/공개 여부는 건드리지 않는다.
// 신규 닉네임은 20자 이하(부분 수정 모드에만 적용). 기존 전체 저장(40자)과 기존 21~40자 닉네임은 미변경 시 그대로 보존한다.
// R2 번들은 요청 초반 baseline이 아니라 UPDATE ... RETURNING 으로 받은 최신 D1 행 기준으로 재구성하고,
// 번들 자체도 patch 시점에 새로 읽어(baseline=null) 오래된 번들로 다른 필드를 덮어쓰지 않는다.
async function handleMyProfileNicknameOnly097(request, env, cors, authContext, body) {
  const uid = authContext.uid;
  const nickname = String(body.nickname || "").trim().replace(/\\s+/g, " ");
  if (!nickname) {
    throwApi("INVALID_NICKNAME", "\\uB2C9\\uB124\\uC784\\uC744 \\uC785\\uB825\\uD574\\uC8FC\\uC138\\uC694.", 400);
  }
  const now = Date.now();
  const COLS = "uid, nickname, avatar_url, background_url, bio, handle, genre_override, spotify_url, instagram_url, tiktok_url, created_at, updated_at";
  const tooLong = nickname.length > 20;

  const readRow = async () => await env.DB.prepare(\`SELECT \${COLS} FROM public_profiles WHERE uid = ? LIMIT 1\`).bind(uid).first();
  // 닉네임이 실제로 다를 때만 쓴다(WHERE nickname <> ?). profile_customized=1 이어야 이후 Firebase upsert가 덮어쓰지 않는다(비인덱스 컬럼).
  const updateRow = async () => await env.DB.prepare(
    \`UPDATE public_profiles SET nickname = ?, profile_customized = 1, updated_at = ? WHERE uid = ? AND nickname <> ? RETURNING \${COLS}\`
  ).bind(nickname, now, uid, nickname).first();

  const profileFromRow = (row) => ({
    uid,
    nickname: String(row?.nickname || ""),
    avatarUrl: String(row?.avatar_url || ""),
    backgroundUrl: String(row?.background_url || ""),
    bio: String(row?.bio || ""),
    handle: String(row?.handle || ""),
    genres: parseProfileGenres(row?.genre_override),
    socialLinks: {
      spotify: String(row?.spotify_url || ""),
      instagram: String(row?.instagram_url || ""),
      tiktok: String(row?.tiktok_url || ""),
    },
    createdAt: Number(row?.created_at || now),
    updatedAt: Number(row?.updated_at || now),
  });

  let changedRow = null;
  let currentRow = null;
  if (!tooLong) {
    changedRow = await updateRow();
    if (!changedRow) currentRow = await readRow();
  } else {
    currentRow = await readRow();
    if (currentRow && String(currentRow.nickname || "") !== nickname) {
      throwApi("INVALID_NICKNAME", "\\uB2C9\\uB124\\uC784\\uC740 1~20\\uC790\\uB85C \\uC785\\uB825\\uD574\\uC8FC\\uC138\\uC694.", 400);
    }
  }
  if (!changedRow && !currentRow) {
    // 공개 프로필 행이 없는 본인 계정: 기존 전체 저장과 같은 upsert 경로 재사용.
    await upsertPublicProfileFromFirebase(env, authContext, now);
    if (tooLong) throwApi("INVALID_NICKNAME", "\\uB2C9\\uB124\\uC784\\uC740 1~20\\uC790\\uB85C \\uC785\\uB825\\uD574\\uC8FC\\uC138\\uC694.", 400);
    changedRow = await updateRow();
    if (!changedRow) currentRow = await readRow();
    if (!changedRow && !currentRow) throwApi("PROFILE_NOT_FOUND", "\\uD504\\uB85C\\uD544\\uC744 \\uC800\\uC7A5\\uD558\\uC9C0 \\uBABB\\uD588\\uC2B5\\uB2C8\\uB2E4.", 409);
  }

  if (!changedRow) {
    // 미변경(기존 값과 동일): 쓰기 0, 현재 D1 행 기준 응답.
    return json({ ok: true, data: { profile: profileFromRow(currentRow) } }, 200, cors);
  }

  // FTS: bio는 요청이 아니라 D1의 현재 값을 SQL 안에서 읽어 동시 소개 수정과 충돌하지 않게 한다.
  await env.DB.batch([
    env.DB.prepare("DELETE FROM profile_search_fts WHERE uid = ?").bind(uid),
    env.DB.prepare("INSERT INTO profile_search_fts (uid, nickname, bio) SELECT uid, ?, COALESCE(bio, '') FROM public_profiles WHERE uid = ?")
      .bind(nickname, uid),
  ]);

  const latest = profileFromRow(changedRow);
  const handle = latest.handle.replace(/^@+/, "");
  const patchedBundle = await patchPublicProfileBundle245(env, uid, latest, handle, null);
  const profile = patchedBundle?.body?.data?.profile || latest;
  if (isExploreR2CatalogEnabled066(env)) {
    try { await syncExploreCatalogArtist066(env, profile); }
    catch (error) { console.warn('[SORIDRAW 097] nickname artist sync deferred:', String(error?.message || error || 'unknown')); }
  }
  await invalidatePublicProfileFirstViewEdgeCache(request, [uid, handle].filter(Boolean));
  return json({ ok: true, data: { profile } }, 200, cors);
}
__name(handleMyProfileNicknameOnly097, "handleMyProfileNicknameOnly097");

`;

source = source.replace(fnAnchor, () => handler + fnAnchor);

if (!source.includes(marker) || !source.includes('handleMyProfileNicknameOnly097(request, env, cors, authContext, body)')) {
  throw new Error('097 verification failed');
}
writeFileSync(workerPath, source);
console.log('[SORIDRAW Worker] profile nickname-only mode applied.');
