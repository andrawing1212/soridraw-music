import { sunoTarget } from '../lib/exploreSunoPlayback';
import { createSunoShareResolver } from '../lib/sunoShareResolver';

// Music Note Catalog 와 같은 media Worker 환경 구분.
const endpoint = () => {
  const host = window.location.hostname.toLowerCase();
  if (host === 'test.soridraw.com' || host === 'soridraw-test.web.app' || host === 'soridraw-test.firebaseapp.com') {
    return 'https://soridraw-media-test.andrawing1212.workers.dev';
  }
  if (
    host === 'soridraw.com' || host === 'www.soridraw.com'
    || host === 'soridraw.web.app' || host === 'soridraw.firebaseapp.com'
    || host === 'soridraw-app-866a5.web.app' || host === 'soridraw-app-866a5.firebaseapp.com'
  ) return 'https://soridraw-media.andrawing1212.workers.dev';
  return 'https://soridraw-media-preview.andrawing1212.workers.dev';
};

export const resolveSunoShare = createSunoShareResolver({
  parse: sunoTarget,
  endpoint,
  // Only a clicked short link needs App Check. Rendering must not initialize Firebase.
  getToken: async () => (await import('../firebase')).getFirebaseAppCheckToken(),
});
