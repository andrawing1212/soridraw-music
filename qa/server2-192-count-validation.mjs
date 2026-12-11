// Historical source-only candidate. Never a deployment entrypoint.
// Pin the exact old reader body before transforming; active parity is a separate gate.
import {createHash} from 'node:crypto';
export const HISTORICAL_BLOB='23b38dc0222ba3d6433e40d64450e90576f98127';
const old=`    const count = Number(card?.likeCount ?? card?.stats?.likeCount ?? 0);
    if (!Number.isFinite(count) || count < 0) return;`;
const replacement=`    const top = card?.likeCount;
    const nested = card?.stats?.likeCount;
    const validCount = value => Number.isSafeInteger(value) && value >= 0;
    const hasTop = top !== undefined && top !== null;
    const hasNested = nested !== undefined && nested !== null;
    if ((!hasTop && !hasNested) || (hasTop && !validCount(top)) ||
        (hasNested && !validCount(nested)) ||
        (hasTop && hasNested && top !== nested)) return;
    const count = hasTop ? top : nested;`;
export function patchHistoricalReader192(source){
  const bytes=Buffer.from(source,'utf8');
  const actual=createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  if(actual!==HISTORICAL_BLOB) throw Error('192_HISTORICAL_BLOB_MISMATCH');
  return patchReaderBody192(source);
}
// Test boundary only: caller must already have verified historical source provenance.
export function patchReaderBody192(source){
  const anchor='async function handlePublicLikeCards192(request, env) {';
  if(source.split(anchor).length!==2) throw Error('192_READER_ANCHOR_HOLD');
  const start=source.indexOf(anchor), end=source.indexOf('\n}\n',start);
  if(end<start || end-start>10000) throw Error('192_READER_BOUNDARY_HOLD');
  const body=source.slice(start,end+2);
  if(body.split(old).length!==2 || body.split('likeCount: Math.floor(count),').length!==2)
    throw Error('192_COUNT_ANCHOR_HOLD');
  const patched=body.replace(old,replacement).replace('likeCount: Math.floor(count),','likeCount: count,');
  return source.slice(0,start)+patched+source.slice(end+2);
}
