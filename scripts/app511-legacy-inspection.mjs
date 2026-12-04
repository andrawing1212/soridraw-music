// Transition-only private DO RPC, called while the existing trusted authority
// holds the exact owner and admission fence. No public endpoint or writes.
export async function inspectLegacyHandoff511(object,grant){
 const hold=(ok,why)=>{if(!ok)throw Error('APP511_LEGACY_INSPECTION_HOLD_'+why);};
 const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
 const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
 const owner=object.ctx.id.toString(),a=object.env.APP511_LEGACY_DRAIN_AUTHORITY;
 const storage=object.ctx.storage;
 hold(grant?.kind==='legacy-inventory'&&grant.owner===owner&&uuid(grant.attempt)&&
  hex(grant.planDigest)&&hex(grant.fenceId)&&Number.isSafeInteger(grant.generation)&&grant.generation>0,'GRANT');
 hold(typeof a?.assertHeld==='function','AUTHORITY');
 const check=async()=>hold(await a.assertHeld(grant)===true,'FENCE');
 // Reject unknown serialized types rather than silently hashing away data.
 const canonical=v=>{
  if(v===null||typeof v==='boolean'||typeof v==='string')return v;
  if(typeof v==='number'){hold(Number.isFinite(v),'VALUE');return v;}
  if(Array.isArray(v))return v.map(canonical);
  hold(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype,'VALUE_TYPE');
  return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
 };
 const hash=async v=>{
  const bytes=new TextEncoder().encode(JSON.stringify(canonical(v)));
  hold(bytes.byteLength<=1048576,'VALUE_LIMIT');
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 };
 const known=new Map([
  ['active-scheduled-at-194','like-marker'],
  ['curated-projection-repair-468','curated-tickets'],
  ['curated-repair-sequence-468','curated-sequence'],
  ['app511-owned-curated-handoff','curated-receipt']
 ]);
 return object.ctx.blockConcurrencyWhile(async()=>{
  await check();
  const rows=await storage.list({limit:65}),alarm=await storage.getAlarm();
  hold(rows instanceof Map&&rows.size<=64,'INVENTORY_LIMIT');
  hold(alarm===null||Number.isSafeInteger(alarm)&&alarm>0,'ALARM');
  const entries=[];
  for(const [key,value] of [...rows].sort(([a],[b])=>a.localeCompare(b))){
   hold(typeof key==='string'&&key.length<=2048,'KEY');
   entries.push({kind:known.get(key)||'unclassified',keyDigest:await hash(key),valueDigest:await hash(value)});
  }
  await check();
  const out={owner,attempt:grant.attempt,planDigest:grant.planDigest,fenceId:grant.fenceId,generation:grant.generation,
   alarm,entries,unclassified:entries.filter(x=>x.kind==='unclassified').length};
  return {...out,digest:await hash(out),settled:false};
 });
}
