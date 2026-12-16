// OFF-only integration of the existing 103 candidate with an authenticated
// canonical evidence responder. Additive builder: NEVER patch SERVER-owned
// build-note-103-do-candidate.mjs, its archived source, or active Worker.
// Requires an explicit --emit; output is not an active deployment entry.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {
  RECOVERY_ARCHIVE_103,buildNote103DoCandidate,
} from './build-note-103-do-candidate.mjs';

export const RECOVERY_EVIDENCE_CANDIDATE_103 =
  'cloudflare/explore-worker/canonical/preview-entry.103-evidence-candidate.js';

export function buildNote103EvidenceRouteCandidate(archive) {
  let source=buildNote103DoCandidate(archive);
  const patch=(before,after,name)=>{
    const first=source.indexOf(before);
    if(first===-1||source.indexOf(before,first+before.length)!==-1)
      throw Error('103_EVIDENCE_ANCHOR_DRIFT_'+name);
    source=source.slice(0,first)+after+source.slice(first+before.length);
  };
  patch(
    "import {createPublicationFenceIssuerTransport103} from '../runtime/music-note-fence-issuer-transport-103.mjs';",
    "import {createPublicationFenceIssuerTransport103} from '../runtime/music-note-fence-issuer-transport-103.mjs';\n"+
    "import {createMusicNoteEvidenceHttpResponderP0,readMusicNoteEvidenceJournalInsideDoP0}\n"+
    " from '../experiments/music-note-103-evidence-responder-p0.mjs';",
    'imports',
  );
  patch(
    'const APP103_NOTE_ISSUER_TRANSPORT_COMPILED_OPEN=false;\n',
    'const APP103_NOTE_ISSUER_TRANSPORT_COMPILED_OPEN=false;\n'+
    // Compile gate is hard OFF even if runtime env vars were present.
    'const APP103_NOTE_EVIDENCE_ROUTING_COMPILED_OPEN=false;\n',
    'compile-time-gate',
  );
  patch(
    '  async fetch(request) {\n    const url = new URL(request.url);\n'+
    "    if (request.method === 'POST' && url.pathname.startsWith('/music-note-publication-103/')) {",
    '  async fetch(request) {\n    const url = new URL(request.url);\n'+
    "    if (url.pathname === '/internal/note-103/journal') {\n"+
    "      // Existing shared catalog DO only. Do NOT read storage when OFF.\n"+
    "      if (!APP103_NOTE_EVIDENCE_ROUTING_COMPILED_OPEN || request.method !== 'POST' || url.search)\n"+
    "        return new Response(null,{status:503});\n"+
    "      // The Worker supplies a bounded R2 locator; DO validates its exact ID.\n"+
    "      // Never read DO storage before the HMAC and DO-ID checks.\n"+
    "      const trackId=request.headers.get('x-soridraw-note-track-id');\n"+
    "      return readMusicNoteEvidenceJournalInsideDoP0(\n"+
    "        this.env,this.ctx,request,trackId,{enabled:true});\n"+
    "    }\n"+
    "    if (request.method === 'POST' && url.pathname.startsWith('/music-note-publication-103/')) {",
    'shared-do-fetch',
  );
  patch(
    '  async fetch(request, env, ctx) {\n'+
    "    if (env?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103 === '1') env = publicationRecoveryEnv103(env);\n"+
    '    const url = new URL(request.url);\n',
    '  async fetch(request, env, ctx) {\n'+
    "    if (env?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103 === '1') env = publicationRecoveryEnv103(env);\n"+
    '    const url = new URL(request.url);\n'+
    "    if (url.pathname === '/internal/note-103/evidence') {\n"+
    "      return createMusicNoteEvidenceHttpResponderP0(env,{\n"+
    "        enabled:APP103_NOTE_EVIDENCE_ROUTING_COMPILED_OPEN,\n"+
    "      })(request);\n"+
    "    }\n",
    'worker-fetch',
  );
  if(!source.includes('APP103_NOTE_EVIDENCE_ROUTING_COMPILED_OPEN=false;')||
     !source.includes('readMusicNoteEvidenceJournalInsideDoP0(')||
     !source.includes('createMusicNoteEvidenceHttpResponderP0(env,{')||
     !source.includes('APP103_NOTE_ISSUER_TRANSPORT_COMPILED_OPEN=false;')||
     !source.includes('isPublicationRecoveryDoTarget103(')||
     !source.includes('deliverFenceReceiptP0:')||
     source.includes('APP103_NOTE_EVIDENCE_ROUTING_COMPILED_OPEN=true;'))
    throw Error('103_EVIDENCE_CANDIDATE_INCOMPLETE');
  return source;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv[2]!=='--emit')throw Error('103_EVIDENCE_EXPLICIT_EMIT_ONLY');
  const archive=readFileSync(RECOVERY_ARCHIVE_103,'utf8');
  const candidate=buildNote103EvidenceRouteCandidate(archive);
  if(existsSync(RECOVERY_EVIDENCE_CANDIDATE_103))
    throw Error('103_EVIDENCE_CANDIDATE_EXISTS');
  writeFileSync(RECOVERY_EVIDENCE_CANDIDATE_103,candidate,{flag:'wx'});
  console.log('103_OFF_EVIDENCE_SOURCE_CANDIDATE_WRITTEN '+RECOVERY_EVIDENCE_CANDIDATE_103);
}
