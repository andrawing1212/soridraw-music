type Trial = { uid: string; expires: number };
let pending: Trial | undefined;
export function setGeminiTrial(uid: string, enabled: boolean) {
  pending = enabled && uid ? { uid, expires: Date.now() + 600000 } : undefined;
}
export function hasGeminiTrial(uid: string) {
  return !!pending && pending.uid === uid && Date.now() < pending.expires;
}
export function takeGeminiTrial(uid: string, context: string, models: readonly string[] | null) {
  if (!hasGeminiTrial(uid) || !models || models.length !== 1 ||
      !['gemini-4-hydrogen','gemini-3.8-flash','gemini-3.6-flash'].includes(models[0]) ||
      !(context === 'generateSong' || context.startsWith('generateSong v2'))) return false;
  pending = undefined;
  return true;
}
