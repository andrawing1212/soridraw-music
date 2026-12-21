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
async function handleMyProfileNicknameOnly097(request, env, cors, authContext, body) {
  const uid = authContext.uid;
  const nickname = String(body.nickname || "").trim().replace(/\\s+/g, " ");
  if (!nickname) {
    throwApi("INVALID_NICKNAME", "\\uB2C9\\uB124\\uC784\\uC744 \\uC785\\uB825\\uD574\\uC8FC\\uC138\\uC694.", 400);
  }
  const now = Date.now();

  let existingBundle = null;
  try { existingBundle = await readExploreSharedProfileByUid247(env, uid); } catch {}
  const sharedProfile = existingBundle?.body?.data?.profile || null;

  const readRow = async () => await env.DB.prepare(\`
    SELECT uid, nickname, handle, is_public, profile_customized, created_at, updated_at
    FROM public_profiles WHERE uid = ? LIMIT 1
  \`).bind(uid).first();

  let existing = sharedProfile
    ? { nickname: String(sharedProfile.nickname || ""), handle: String(sharedProfile.handle || "") }
    : null;
  if (!existing) {
    existing = await readRow();
    if (!existing) {
      // 공개 프로필 행이 없는 본인 계정: 기존 전체 저장과 같은 upsert 경로 재사용.
      await upsertPublicProfileFromFirebase(env, authContext, now);
      existing = await readRow();
    }
  }
  if (!existing) throwApi("PROFILE_NOT_FOUND", "\\uD504\\uB85C\\uD544\\uC744 \\uD655\\uC778\\uD558\\uC9C0 \\uBABB\\uD588\\uC2B5\\uB2C8\\uB2E4.", 409);

  const previousHandle = String(existing.handle || "").trim().replace(/^@+/, "");
  const nicknameChanged = String(existing.nickname || "") !== nickname;
  let profile = sharedProfile ? { ...sharedProfile } : null;

  if (nicknameChanged) {
    if (nickname.length > 20) {
      throwApi("INVALID_NICKNAME", "\\uB2C9\\uB124\\uC784\\uC740 1~20\\uC790\\uB85C \\uC785\\uB825\\uD574\\uC8FC\\uC138\\uC694.", 400);
    }
    // profile_customized=1 이어야 이후 Firebase upsert가 직접 지정한 닉네임을 덮어쓰지 않는다(비인덱스 컬럼, 전체 저장과 동일).
    let updated = await env.DB.prepare("UPDATE public_profiles SET nickname = ?, profile_customized = 1, updated_at = ? WHERE uid = ?")
      .bind(nickname, now, uid).run();
    if (Number(updated?.meta?.changes || 0) === 0) {
      await upsertPublicProfileFromFirebase(env, authContext, now);
      updated = await env.DB.prepare("UPDATE public_profiles SET nickname = ?, profile_customized = 1, updated_at = ? WHERE uid = ?")
        .bind(nickname, now, uid).run();
    }
    if (Number(updated?.meta?.changes || 0) === 0) {
      throwApi("PROFILE_NOT_FOUND", "\\uD504\\uB85C\\uD544\\uC744 \\uC800\\uC7A5\\uD558\\uC9C0 \\uBABB\\uD588\\uC2B5\\uB2C8\\uB2E4.", 409);
    }

    // FTS: bio는 요청이 아니라 D1의 현재 값을 SQL 안에서 읽어 동시 소개 수정과 충돌하지 않게 한다.
    await env.DB.batch([
      env.DB.prepare("DELETE FROM profile_search_fts WHERE uid = ?").bind(uid),
      env.DB.prepare("INSERT INTO profile_search_fts (uid, nickname, bio) SELECT uid, ?, COALESCE(bio, '') FROM public_profiles WHERE uid = ?")
        .bind(nickname, uid),
    ]);

    const patchedBundle = await patchPublicProfileBundle245(
      env,
      uid,
      { uid, nickname, updatedAt: now },
      previousHandle,
      existingBundle,
    );
    profile = patchedBundle?.body?.data?.profile || null;
    if (!profile) {
      const row = await env.DB.prepare(\`
        SELECT p.uid, p.nickname, p.avatar_url, p.background_url, p.bio, p.handle, p.genre_override,
          p.spotify_url, p.instagram_url, p.tiktok_url, p.created_at, p.updated_at,
          COALESCE(ps.follower_count, 0) AS follower_count, COALESCE(ps.following_count, 0) AS following_count
        FROM public_profiles p LEFT JOIN profile_stats ps ON ps.uid = p.uid
        WHERE p.uid = ? LIMIT 1
      \`).bind(uid).first();
      profile = {
        uid,
        nickname: String(row?.nickname || nickname),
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
        followerCount: Number(row?.follower_count || 0),
        followingCount: Number(row?.following_count || 0),
        trackCount: 0,
        createdAt: Number(row?.created_at || now),
        updatedAt: Number(row?.updated_at || now),
      };
    }
    if (isExploreR2CatalogEnabled066(env)) {
      try { await syncExploreCatalogArtist066(env, profile); }
      catch (error) { console.warn('[SORIDRAW 097] nickname artist sync deferred:', String(error?.message || error || 'unknown')); }
    }
    await invalidatePublicProfileFirstViewEdgeCache(request, [uid, previousHandle, String(profile.handle || "")].filter(Boolean));
  } else if (!profile) {
    profile = { uid, nickname: String(existing.nickname || nickname), handle: previousHandle };
  }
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
