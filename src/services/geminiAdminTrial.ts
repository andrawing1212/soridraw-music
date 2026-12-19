type Trial = { uid: string; expires: number };
let pending: Trial | undefined;
const TRIAL_MODELS = ['gemini-4-hydrogen','gemini-3.8-flash','gemini-3.6-flash'];
function eligible(context: string, models: readonly string[] | null): models is readonly string[] {
  return !!models && models.length === 1 && TRIAL_MODELS.includes(models[0]) &&
    (context === 'generateSong' || context.startsWith('generateSong v2'));
}
export function setGeminiTrial(uid: string, enabled: boolean) {
  pending = enabled && uid ? { uid, expires: Date.now() + 600000 } : undefined;
}
export function hasGeminiTrial(uid: string) {
  return !!pending && pending.uid === uid && Date.now() < pending.expires;
}
// 관리자 시험 토큰 또는 진단 캡처가 유효하고 컨텍스트·단일 모델 조건이 맞을 때만 정지 모델 필터를 우회한 선택을 돌려준다.
// 그 외(일반 사용자·자동·보정·번역·폴백)는 null. 서버는 별도로 requireAdminCaller로 adminSongTrial을 검증한다.
export function resolveAdminTrialModels(uid: string, context: string, rawModels: readonly string[] | null): readonly string[] | null {
  if (!uid || !(hasGeminiTrial(uid) || isGeminiDiagCaptureArmed(uid))) return null;
  return eligible(context, rawModels) ? rawModels : null;
}
export function takeGeminiTrial(uid: string, context: string, models: readonly string[] | null) {
  if (!hasGeminiTrial(uid) || !eligible(context, models)) return false;
  pending = undefined;
  return true;
}
// 진단 실행이 기존 150초 시험 토큰을 소멸시키지 않도록 만료시각까지 보존/복원한다.
export function snapshotGeminiTrial(): Trial | undefined { return pending ? { ...pending } : undefined; }
export function restoreGeminiTrial(snapshot: Trial | undefined) { pending = snapshot ? { ...snapshot } : undefined; }

// 관리자 진단용: 다음 실제 곡 생성 요청 1건을 메모리에만 보관한다(저장·로그 없음, 10분 만료, 1회).
type Capture = { uid: string; expires: number; json: string; model: string };
let captureArmed: Trial | undefined;
let captured: Capture | undefined;
export function armGeminiDiagCapture(uid: string, enabled: boolean) {
  captureArmed = enabled && uid ? { uid, expires: Date.now() + 600000 } : undefined;
  if (!enabled) captured = undefined;
}
export function isGeminiDiagCaptureArmed(uid: string) {
  return !!captureArmed && captureArmed.uid === uid && Date.now() < captureArmed.expires;
}
export function captureGeminiDiagBody(uid: string, context: string, models: readonly string[] | null, body: unknown) {
  if (!isGeminiDiagCaptureArmed(uid) || !eligible(context, models)) return;
  captureArmed = undefined;
  captured = { uid, expires: Date.now() + 600000, json: JSON.stringify(body), model: models[0] };
}
export function readGeminiDiagCapture(uid: string): { json: string; model: string } | null {
  if (!captured || captured.uid !== uid || Date.now() >= captured.expires) return null;
  return { json: captured.json, model: captured.model };
}
