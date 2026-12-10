import {executePublicationBatch103} from './publication-commit-fence-103.mjs';
import {matchesPublicationTerminalReceipt103} from './publication-projection-recovery-103.mjs';

const enabled = env => env?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103 === '1';
export const publicationRecoveryName103 = (scope,trackId) =>
  'music-note-publication-103:' + scope + ':' + trackId;

async function sendPublicationRecovery103(env,action,scope,claim) {
  const namespace = scope === 'shared'
    ? env?.EXPLORE_CATALOG_WRITER_103 : env?.EXPLORE_LIKE_BATCH_SCHEDULER;
  if (!enabled(env) || !namespace) throw Error('PUBLICATION_RECOVERY_AUTHORITY_UNAVAILABLE');
  const stub = namespace.get(namespace.idFromName(publicationRecoveryName103(scope,claim.trackId)));
  const response = await stub.fetch('https://soridraw.internal/music-note-publication-103/' + action,{
    method:'POST',
    headers:{'content-type':'application/json'},
    body:JSON.stringify({scope,claim}),
  });
  if (!response.ok) throw Error('PUBLICATION_RECOVERY_' + action.toUpperCase() + '_PENDING');
  return response.json();
}

async function forPublicationClaims103(items, action) {
  const results = [];
  for (let offset = 0; offset < items.length; offset += 6) {
    const chunk = await Promise.allSettled(items.slice(offset,offset + 6).map(action));
    const failure = chunk.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
    results.push(...chunk.map(result => result.value));
  }
  return results;
}

export function publicationRecoveryEnv103(env) {
  if (!enabled(env)) return env;
  const service = {
    async reserve(targets) {
      if (new Set(targets.map(target => target.trackId)).size !== targets.length) {
        throw Error('PUBLICATION_RESERVATION_DUPLICATE_TRACK');
      }
      return forPublicationClaims103(targets,async target => {
        const ticket = target.noteFenceTicketP0;
        if (ticket && (ticket.uid!==target.ownerUid || ticket.sourceId!==target.sourceId ||
          typeof ticket.operationId!=='string' || !ticket.operationId ||
          !Number.isSafeInteger(ticket.epoch) || ticket.epoch<1 ||
          !['public','private'].includes(ticket.target))) throw Error('FENCE_BAD_TICKET');
        const attemptId = ticket ? ticket.operationId : crypto.randomUUID();
        const shared = await sendPublicationRecovery103(env,'reserve','shared',{
          ...target,attemptId,
        });
        if(ticket && (shared.attemptId!==attemptId || shared.ownerUid!==target.ownerUid ||
          shared.sourceId!==target.sourceId || shared.trackId!==target.trackId ||
          JSON.stringify(shared.noteFenceTicketP0)!==JSON.stringify(ticket))) throw Error('FENCE_ACK_UNKNOWN');
        await sendPublicationRecovery103(env,'reserve','local',shared);
        return shared;
      });
    },
    execute:executePublicationBatch103,
    async settle(claims) {
      const results = await forPublicationClaims103(claims,async claim => {
        const shared = await sendPublicationRecovery103(env,'settle','shared',claim);
        const fenced = !!claim.noteFenceTicketP0;
        const exact = result => result?.status === 'settled' &&
          matchesPublicationTerminalReceipt103(result.terminalReceipt,claim);
        // Retry after response loss: a durable exact receipt avoids another local call.
        if (fenced && exact(shared)) return shared.terminalReceipt;
        const local = await sendPublicationRecovery103(env,'settle','local',claim);
        if (local.status !== 'settled' && (fenced || local.status !== 'not-committed')) {
          throw Error('PUBLICATION_LOCAL_PROJECTION_PENDING');
        }
        if (fenced) {
          // One bounded recheck of the same shared DO, never a second mutation.
          const terminal = await sendPublicationRecovery103(env,'settle','shared',claim);
          if (!exact(terminal)) throw Error('PUBLICATION_FENCE_TERMINAL_ACK_PENDING');
          return terminal.terminalReceipt;
        }
      });
      if (claims.some(claim => claim.noteFenceTicketP0)) return results;
    },
  };
  return new Proxy(env,{
    get(target,property) {
      if (property === '__SORIDRAW_PUBLICATION_RECOVERY_103') return service;
      return Reflect.get(target,property);
    },
  });
}

export function refreshSharedPublication103(env,claim) {
  return sendPublicationRecovery103(env,'refresh','shared',claim);
}

export async function acknowledgeSharedPublication103(env,claim,projectedVersion) {
  const result = await sendPublicationRecovery103(env,'ack','shared',{...claim,projectedVersion});
  if (result.status === 'refresh-local') return result.status;
  if (!['settled','empty','not-committed'].includes(result.status)) {
    throw Error('PUBLICATION_SHARED_PROJECTION_PENDING');
  }
}
