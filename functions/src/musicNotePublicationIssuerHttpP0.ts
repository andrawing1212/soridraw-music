// Candidate only: intentionally not exported from index.ts.
import { onRequest } from 'firebase-functions/v2/https';
import * as admin from 'firebase-admin';
import { createMusicNotePublicationIssuerP0 } from './musicNotePublicationIssuerP0';
type Options={enabled:boolean;secret:string;audience:string;admission:(uid:string,sourceId:string)=>Promise<boolean>;verifySettlementProof:(ticket:Record<string,any>,proof:Record<string,any>)=>Promise<Record<string,any>>;
  // Isolated tests only. index.ts never passes this; production uses the Admin SDK.
  db?:()=>ReturnType<typeof admin.firestore>};
export function createMusicNotePublicationIssuerHttpP0(options:Options){
  return onRequest({region:'asia-northeast3',cors:false},async(req,res)=>{
    res.set('Cache-Control','no-store');
    if(req.method!=='POST'){res.status(405).json({code:'FENCE_METHOD'});return;}
    if(options.enabled!==true){res.status(503).json({code:'FENCE_UNAVAILABLE'});return;}
    if(!req.rawBody||req.rawBody.length>256000||!req.is('application/json')){res.status(400).json({code:'FENCE_BAD_REQUEST'});return;}
    let raw:string;
    try{raw=new TextDecoder('utf-8',{fatal:true}).decode(req.rawBody);}
    catch{res.status(400).json({code:'FENCE_BAD_REQUEST'});return;}
    try{
      const run=createMusicNotePublicationIssuerP0({...options,db:options.db?options.db():admin.firestore()});
      res.status(200).json(await run(req.get('authorization'),raw));
    }catch(e){
      const code=e instanceof Error&&/^FENCE_[A-Z_]+$/.test(e.message)?e.message:'FENCE_ACK_UNKNOWN';
      res.status(code==='FENCE_WORKER_AUTH_REQUIRED'?401:code==='FENCE_BAD_REQUEST'?400:code==='FENCE_UNAVAILABLE'||code==='FENCE_ACK_UNKNOWN'?503:409).json({code});
    }
  });
}
