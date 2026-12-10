// Create an OFF-only APP103 development entry from the archived PREVIEW
// recovery source WITHOUT editing that archive or the active canonical entry.
// Run from repo root: node scripts/build-note-103-do-candidate.mjs --emit
// Output: cloudflare/explore-worker/canonical/preview-entry.103-candidate.js
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

export const RECOVERY_ARCHIVE_103=
 'server-source/recovery/preview-971b666f078a/cloudflare/explore-worker/canonical/preview-entry.js';
export const RECOVERY_CANDIDATE_103=
 'cloudflare/explore-worker/canonical/preview-entry.103-candidate.js';

export function buildNote103DoCandidate(archived) {
  const patch=(from,to,why)=>{
    const position=archived.indexOf(from);
    if(position<0||archived.indexOf(from,position+1)>=0)
      throw Error('103_CANDIDATE_ANCHOR_DRIFT_'+why);
    archived=archived.slice(0,position)+to+archived.slice(position+from.length);
  };
  patch(
    "  acknowledgePublicationLocal103,\n} from '../runtime/publication-projection-recovery-103.mjs';",
    "  acknowledgePublicationLocal103,settlePublicationRecoveryClaim103,\n} from '../runtime/publication-projection-recovery-103.mjs';\n"+
    "import {isPublicationRecoveryDoTarget103,assertPublicationFenceIssuerReady103,readPublicationFenceBundles103,deliverPublicationFenceReceipt103}\n"+
    " from '../runtime/publication-recovery-do-connection-103.mjs';\n"+
    "import {createPublicationFenceIssuerTransport103} from '../runtime/music-note-fence-issuer-transport-103.mjs';",
    'imports',
  );
  patch(
    "export class ExploreLikeBatchScheduler103 extends DurableObject {\n  queuePublicationRecovery103(action) {",
    "const APP103_NOTE_ISSUER_TRANSPORT_COMPILED_OPEN=false;\n"+
    "export class ExploreLikeBatchScheduler103 extends DurableObject {\n"+
    "  getPublicationIssuerPort103() {\n"+
    "    // The independently reviewed Firebase issuer must be deployed\n"+
    "    // before this separate compile-time gate may be changed.\n"+
    "    if (!APP103_NOTE_ISSUER_TRANSPORT_COMPILED_OPEN) return null;\n"+
    "    if (this._publicationIssuerPort103 === undefined)\n"+
    "      this._publicationIssuerPort103=createPublicationFenceIssuerTransport103(this.env);\n"+
    "    return this._publicationIssuerPort103;\n"+
    "  }\n"+
    "  queuePublicationRecovery103(action) {",
    'compile-time-issuer-gate',
  );
  patch(
    "  drainPublicationRecovery103(recheck = false) {\n    return drainPublicationRecovery103(",
    "  async drainPublicationRecovery103(recheck = false) {\n"+
    "    const activeFence = await readPublicationRecovery103(this.ctx.storage);\n"+
    "    assertPublicationFenceIssuerReady103(activeFence,this.getPublicationIssuerPort103()?.settlePublication);\n"+
    "    return drainPublicationRecovery103(",
    'trusted-issuer-before-proof',
  );
  patch(
    "        if (action === 'reserve') return Response.json(await reservePublicationRecovery103(this.ctx.storage,claim,scope));",
    "        if (action === 'reserve') {\n"+
    "          // An unavailable trusted issuer must reject BEFORE the shared\n"+
    "          // fenced reservation is stored or a primary commit is admitted.\n"+
    "          if (scope === 'shared' && claim?.noteFenceTicketP0)\n"+
    "            assertPublicationFenceIssuerReady103({scope,claim},this.getPublicationIssuerPort103()?.settlePublication);\n"+
    "          return Response.json(await reservePublicationRecovery103(this.ctx.storage,claim,scope));\n"+
    "        }",
    'trusted-issuer-before-reserve',
  );
  patch(
    "      notify:state => baseWorker.publishPublicationInvalidation431(this.env,state,state.updatedAt),\n    },catalogWriterEnabled103",
    "      notify:state => baseWorker.publishPublicationInvalidation431(this.env,state,state.updatedAt),\n"+
    "      readFenceProjectionBundlesP0:claim=>readPublicationFenceBundles103(this.env,claim),\n"+
    "      deliverFenceReceiptP0:(ticket,proof)=>deliverPublicationFenceReceipt103(ticket,proof,\n"+
    "        this.getPublicationIssuerPort103()?.settlePublication),\n"+
    "    },catalogWriterEnabled103",
    'callbacks',
  );
  patch(
    "!this.ctx.id.equals(this.env.EXPLORE_LIKE_BATCH_SCHEDULER.idFromName(publicationRecoveryName103(scope,trackId)))) {",
    "!isPublicationRecoveryDoTarget103(this.env,this.ctx.id,scope,trackId)) {",
    'namespace',
  );
  patch(
    "          const active = await readPublicationRecovery103(this.ctx.storage);\n"+
    "          if (!active || active.claim.attemptId !== claim.attemptId) return Response.json({status:'settled'});\n"+
    "          return Response.json(await this.drainPublicationRecovery103(action === 'refresh'));",
    "          // The existing journal drain is never sufficient evidence of a\n"+
    "          // terminal ACK for a fenced music-note operation.\n"+
    "          return Response.json(await settlePublicationRecoveryClaim103(\n"+
    "            this.ctx.storage,claim,scope,\n"+
    "            ()=>this.drainPublicationRecovery103(action === 'refresh')));",
    'settle-refresh',
  );
  if(!archived.includes('settlePublicationRecoveryClaim103(')||
     !archived.includes('deliverFenceReceiptP0:')||
     !archived.includes('isPublicationRecoveryDoTarget103(')||
     !archived.includes('APP103_NOTE_ISSUER_TRANSPORT_COMPILED_OPEN=false')||
     archived.includes('baseWorker.deliverMusicNoteFenceReceiptP0'))
    throw Error('103_CANDIDATE_INCOMPLETE');
  return archived;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv[2]!=='--emit')throw Error('103_CANDIDATE_EXPLICIT_EMIT_ONLY');
  const archive=readFileSync(RECOVERY_ARCHIVE_103,'utf8');
  const candidate=buildNote103DoCandidate(archive);
  if(existsSync(RECOVERY_CANDIDATE_103))throw Error('103_CANDIDATE_EXISTS');
  writeFileSync(RECOVERY_CANDIDATE_103,candidate,{flag:'wx'});
  console.log('103_OFF_SOURCE_CANDIDATE_WRITTEN '+RECOVERY_CANDIDATE_103);
}
