// Firebase HTTP boundary for the existing canonical lyric transaction.
// `enabled` is the deploy-time kill switch; `admission` is the server-side privacy check.
import * as admin from 'firebase-admin';
import { onRequest } from 'firebase-functions/v2/https';
import { createMusicNotePrivateLyricSaveP0 } from './musicNotePrivateLyricSaveP0';

type Options = {
  getResolvedGenre: (song: Record<string, any>) => string;
  admission: (uid:string, sourceId:string)=>Promise<boolean>;
  enabled: boolean;
  // Isolated tests only. index.ts never passes this; production uses the Admin SDK.
  services?: () => { db: ReturnType<typeof admin.firestore>; auth: ReturnType<typeof admin.auth> };
};
export function createMusicNotePrivateLyricHttpP0(options: Options) {
  return onRequest({region:'asia-northeast3',cors:['https://soridraw.com','https://soridraw.web.app']}, async (req,res) => {
    res.set('Cache-Control','no-store');
    if (req.method !== 'POST') {res.status(405).json({ok:false,code:'FENCE_METHOD'});return;}
    if (options.enabled !== true) {res.status(503).json({ok:false,code:'FENCE_UNAVAILABLE'});return;}
    if (!req.rawBody || req.rawBody.length > 256000 || !req.is('application/json')) {
      res.status(400).json({ok:false,code:'FENCE_BAD_REQUEST'});return;
    }
    let body:unknown;
    try { body = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(req.rawBody)); }
    catch { res.status(400).json({ok:false,code:'FENCE_BAD_REQUEST'});return; }
    try {
      const {db,auth} = options.services ? options.services() : {db:admin.firestore(),auth:admin.auth()};
      const handler = createMusicNotePrivateLyricSaveP0({
        db,auth,
        getResolvedGenre:options.getResolvedGenre,admission:options.admission,
      });
      res.status(200).json(await handler(req.get('authorization'),body));
    } catch (e) {
      const code = e instanceof Error && /^FENCE_[A-Z_]+$/.test(e.message) ? e.message : 'FENCE_ACK_UNKNOWN';
      const status = code === 'FENCE_AUTH_REQUIRED' ? 401 : code === 'FENCE_BAD_REQUEST' ? 400 :
        code === 'FENCE_ACK_UNKNOWN' || code === 'FENCE_UNAVAILABLE' ? 503 : 409;
      res.status(status).json({ok:false,code});
    }
  });
}
