// Per-UID, changed-color-only local receipts. An RTDB click preview is not
// Firestore authority, but a stale local Catalog must not erase the last
// explicitly observed color when the Library route/browser remounts.
// No server reads/writes, cache reset, or canonical data mutation.
export type LibraryColorReceiptColor = 'gray'|'red'|'orange'|'yellow'|'green'|'blue'|'purple';
export type LibraryColorReceiptScope = 'workspace'|'playlist';
export type LibraryColorReceiptChange = {scope:LibraryColorReceiptScope;key:string;color:LibraryColorReceiptColor};
export type LibraryColorReceipt = {color:LibraryColorReceiptColor;version:number;source:'local'|'remote'};
export const LIBRARY_COLOR_RECEIPT_CONFIRMED_EVENT='soridraw:library-color-receipt-confirmed-v1';
const PREFIX='soridraw.library.color-receipts.v1:';
const LIMIT=600;
const COLORS=new Set<string>(['gray','red','orange','yellow','green','blue','purple']);
const keyFor=(uid:string)=>PREFIX+encodeURIComponent(uid);
const valid=(key:string,value:any):value is LibraryColorReceipt=>
  key.length>0 && key.length<=350
  && (key.startsWith('workspace:') || key.startsWith('playlist:'))
  && value && COLORS.has(value.color)
  && Number.isSafeInteger(value.version) && value.version>0
  && (value.source==='local' || value.source==='remote');

export const readLibraryColorReceipts=(uid:string):Record<string,LibraryColorReceipt>=>{
  if(!uid || typeof localStorage==='undefined')return {};
  try{
    const raw=localStorage.getItem(keyFor(uid));
    const parsed=raw?JSON.parse(raw):null;
    if(!parsed || typeof parsed!=='object' || Array.isArray(parsed))return {};
    const clean:Record<string,LibraryColorReceipt>={};
    for(const [key,value] of Object.entries(parsed).slice(0,LIMIT*2)){
      if(key==='__proto__' || key==='constructor' || !valid(key,value))continue;
      clean[key]={color:(value as LibraryColorReceipt).color,version:(value as LibraryColorReceipt).version,source:(value as LibraryColorReceipt).source};
    }
    return clean;
  }catch{return {};}
};
const write=(uid:string,entries:Record<string,LibraryColorReceipt>):void=>{
  try{
    const limited=Object.entries(entries).sort((a,b)=>b[1].version-a[1].version).slice(0,LIMIT);
    localStorage.setItem(keyFor(uid),JSON.stringify(Object.fromEntries(limited)));
  }catch(error){console.warn('[color] Library receipt persistence unavailable',error);}
};
// force=true means an observed new live event or an explicit local click;
// a retained RTDB snapshot never forces an older event over a newer receipt.
export const rememberLibraryColorReceipts=(
  uid:string,version:number,changes:LibraryColorReceiptChange[],
  source:'local'|'remote'='remote',force=false,
):LibraryColorReceiptChange[]=>{
  if(!uid || typeof localStorage==='undefined' || !Number.isFinite(version)||version<=0)return [];
  const next=readLibraryColorReceipts(uid);
  const accepted:LibraryColorReceiptChange[]=[];
  for(const entry of Array.isArray(changes)?changes:[]){
    if(!entry || !['workspace','playlist'].includes(entry.scope)
      || !entry.key?.startsWith(entry.scope+':') || entry.key.length>350
      || !COLORS.has(entry.color))continue;
    const older=next[entry.key];
    if(!force && older && older.version>=version)continue;
    if(older && older.version===version && older.color===entry.color && older.source===source)continue;
    next[entry.key]={color:entry.color,version:Math.floor(version),source};
    accepted.push(entry);
  }
  if(accepted.length)write(uid,next);
  return accepted;
};
// Explicit null means gray. A missing color never settles a receipt.
const readCanonicalColor = (source: unknown, field: string): LibraryColorReceiptColor | undefined => {
  if (!source || typeof source !== 'object' || !Object.prototype.hasOwnProperty.call(source, field)) return;
  const value = (source as Record<string, unknown>)[field];
  if (value === null) return 'gray';
  if (typeof value === 'string' && COLORS.has(value)) return value as LibraryColorReceiptColor;
};

const toMillis = (value: any): number => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.seconds === 'number') return value.seconds * 1000 + Math.floor((value.nanoseconds || 0) / 1e6);
  if (typeof value === 'string' || value instanceof Date) return new Date(value).getTime() || 0;
  return 0;
};

const confirmLibraryColorReceipts = (
  uid: string,
  pending: ReadonlySet<string>,
  canonicalForKey: (key: string) => { color: LibraryColorReceiptColor; version: number } | undefined,
): string[] => {
  const receipts = readLibraryColorReceipts(uid);
  const confirmed: string[] = [];
  for (const [key, receipt] of Object.entries(receipts)) {
    if (pending.has(key)) continue;
    const canonical = canonicalForKey(key);
    if (!canonical || (canonical.color !== receipt.color && canonical.version <= receipt.version)) continue;
    delete receipts[key];
    confirmed.push(key);
  }
  if (confirmed.length) write(uid, receipts);
  return confirmed;
};

export const confirmMatchingLibraryWorkspaceReceipts = (
  uid: string, items: any[], pending: ReadonlySet<string> = new Set(),
): string[] => {
  if (!uid || !items.length) return [];
  const byId = new Map(items.map(item => [String(item?.id || item?.trackId || ''), item]));
  return confirmLibraryColorReceipts(uid, pending, key => {
    const match = /^workspace:(colorTags|favoriteColorTags):([^:]+):(\d+)$/.exec(key);
    if (!match) return;
    const row = byId.get(match[2]);
    const color = readCanonicalColor(row?.[match[1]], match[3]);
    if (color) return { color, version: Math.max(toMillis(row.updatedAt), toMillis(row.updatedAtMs)) };
  });
};

export const confirmMatchingLibraryPlaylistReceipts = (
  uid: string, playlistId: string, items: any[], pending: ReadonlySet<string> = new Set(),
): string[] => {
  if (!uid || !playlistId || !items.length) return [];
  const prefix = 'playlist:' + playlistId + ':';
  const byId = new Map(items.filter(item => !item?.playlistId || item.playlistId === playlistId)
    .map(item => [String(item?.id || ''), item]));
  return confirmLibraryColorReceipts(uid, pending, key => {
    if (!key.startsWith(prefix)) return;
    const row = byId.get(key.slice(prefix.length));
    const color = readCanonicalColor(row, 'colorTag');
    if (color) return { color, version: Math.max(toMillis(row.updatedAt), toMillis(row.colorUpdatedAtMs)) };
  });
};
