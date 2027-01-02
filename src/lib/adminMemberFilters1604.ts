import type { AppUserInfo } from '../types';

export type MemberFilterKey = 'provider' | 'verification' | 'role' | 'payment' | 'device' | 'presence' | 'status';
export type MemberFilters = Record<MemberFilterKey, string[]>;
export const emptyMemberFilters = (): MemberFilters => ({ provider: [], verification: [], role: [], payment: [], device: [], presence: [], status: [] });
export const filterGroups: { key: MemberFilterKey; label: string; choices: [string,string][] }[] = [
  {key:'provider',label:'가입방식',choices:[['email','이메일'],['google','구글'],['apple','애플'],['unknown','확인필요'],['agent','에이전트'],['deleted','탈퇴']]},
  {key:'verification',label:'인증상태',choices:[['verified','인증'],['unverified','미인증']]},
  {key:'role',label:'회원등급',choices:[['free','FREE'],['basic','BASIC'],['pro','PRO'],['admin','ADMIN']]},
  {key:'payment',label:'결제상태',choices:[['monthly','1달구독'],['yearly','1년구독'],['expired','만료'],['refunded','환불'],['canceled','구독취소'],['trial','체험'],['lifetime','평생이용권'],['active','구독중(기간 미확인)'],['none','없음']]},
  {key:'device',label:'접속기기',choices:[['ios','iOS'],['android','Android'],['pc','PC'],['tablet','Tablet'],['mobile','Mobile'],['other','기타']]},
  {key:'presence',label:'접속상태',choices:[['active','로그인'],['away','자리비움'],['offline','오프라인'],['loggedOut','로그아웃'],['unknown','미확인']]},
  {key:'status',label:'계정상태',choices:[['active','정상'],['paused','일시정지'],['expired','만료'],['banned','정지']]},
];
export type MemberSort = 'joined'|'recent'|'oldest'|'ko'|'en';
export type DatePreset = 'all'|'week'|'month'|'three'|'six'|'custom';
export type MemberDateRange = { preset: DatePreset; start: string; end: string };
export const allDates: MemberDateRange = {preset:'all', start:'', end:''};
export const dateKey = (ms: number) => Number.isFinite(ms) && ms > 0 ? new Date(ms + 9*3600000).toISOString().slice(0,10) : '';
export const addMonths = (key:string, months:number) => {
  const [y,m,d] = key.split('-').map(Number);
  const first = new Date(Date.UTC(y,m-1+months,1));
  const last = new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth(),Math.min(d,last))).toISOString().slice(0,10);
};
export function presetRange(preset:DatePreset, now=Date.now()):MemberDateRange {
  const end=dateKey(now);
  if(preset==='all')return {...allDates};
  if(preset==='custom')return {preset,start:end,end};
  const start=preset==='week'?dateKey(now-6*86400000):addMonths(end,preset==='month'?-1:preset==='three'?-3:-6);
  return {preset,start,end};
}
export const isAgentMember=(u:AppUserInfo)=>u.adminAgentAccount===true && !u.staffRole && u.role!=='admin';
export const memberProviderKeys=(u:AppUserInfo):string[]=>{
  if(u.authDeleted||u.authDeletedAt)return ['deleted'];
  const keys=(u.providerIds||[]).flatMap(p=>p==='password'?['email']:p==='google.com'?['google']:p==='apple.com'?['apple']:[]);
  return keys.length?keys:['unknown'];
};
/** Server registry response; anything else is "not confirmed", never "no agents". */
export function parseAgentUids(value:unknown):string[]|null {
  const row=value as {ok?:unknown;agentUids?:unknown}|null;
  return row?.ok===true&&Array.isArray(row.agentUids)&&row.agentUids.every(x=>typeof x==='string')?row.agentUids as string[]:null;
}
export function billingKey(u:AppUserInfo):string {
  if(u.paymentStatus!=='active')return u.paymentStatus;
  // Only explicit, recorded billing cycles; never infer an entitlement from a free-form name.
  const plan=(u.planName||'').trim().toLowerCase();
  if(['monthly','1달구독','1개월 구독','월간 구독'].includes(plan))return 'monthly';
  if(['yearly','annual','1년구독','1년 구독','연간 구독'].includes(plan))return 'yearly';
  if(['lifetime','평생이용권','평생 이용권'].includes(plan))return 'lifetime';
  return 'active';
}
export function deviceKeys(devices:ReadonlyArray<{platform?:string;deviceType?:string}>):string[] {
  return [...new Set(devices.flatMap(d=>{
    const out:string[]=[];const p=(d.platform||'').toLowerCase();
    if(/ios|iphone|ipad/.test(p))out.push('ios');
    if(/android/.test(p))out.push('android');
    if(d.deviceType==='desktop')out.push('pc');
    if(d.deviceType==='tablet')out.push('tablet');
    if(d.deviceType==='mobile')out.push('mobile');
    return out.length?out:['other'];
  }))];
}
const matches=(selected:string[], values:string[])=>!selected.length||selected.some(x=>values.includes(x));
export function matchesMember(u:AppUserInfo, f:MemberFilters, term:string, range:MemberDateRange, state:string, devices:ReadonlyArray<{platform?:string;deviceType?:string}>):boolean {
  const agent=isAgentMember(u);
  // Agent-only selection is an actual category, not a global opt-in to all normal accounts.
  if(agent&&!f.provider.includes('agent'))return false;
  const providers=agent?['agent']:memberProviderKeys(u);
  const verification=u.authDeleted||u.authDeletedAt?[]:u.emailVerified===true?['verified']:u.emailVerified===false?['unverified']:[];
  const presence=state==='forced'?'loggedOut':state==='background'?'away':state;
  const keyword=term.trim().toLowerCase();
  const date=dateKey(u.createdAt);
  return matches(f.provider,providers)&&matches(f.verification,verification)&&matches(f.role,[u.staffRole||u.role].map(x=>x==='master'?'admin':x))
    &&matches(f.payment,[billingKey(u)])&&matches(f.device,deviceKeys(devices))&&matches(f.presence,[presence])&&matches(f.status,[u.accountStatus])
    &&(!keyword||[u.uid,u.email,u.displayName,u.nickname].some(x=>x?.toLowerCase().includes(keyword)))
    &&(range.preset==='all'||Boolean(date&&date>=range.start&&date<=range.end));
}
export function sortMembers(rows:AppUserInfo[], sort:MemberSort, recent:(u:AppUserInfo)=>number):AppUserInfo[] {
  const collator=new Intl.Collator(sort==='ko'?'ko':'en',{numeric:true,sensitivity:'base'});
  const name=(u:AppUserInfo)=>u.displayName||u.nickname||u.email||u.uid;
  return [...rows].sort((a,b)=>{
    const result=sort==='ko'||sort==='en'?collator.compare(name(a),name(b)):sort==='recent'?recent(b)-recent(a):sort==='oldest'?(a.createdAt||Infinity)-(b.createdAt||Infinity):(b.createdAt||0)-(a.createdAt||0);
    return result||a.uid.localeCompare(b.uid);
  });
}
