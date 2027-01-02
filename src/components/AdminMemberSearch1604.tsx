import React,{useState,useEffect,useId} from 'react';
import {CalendarDays,ChevronDown,ChevronLeft,ChevronRight,Search,X} from 'lucide-react';
import {allDates,filterGroups,presetRange,addMonths,dateKey,type MemberFilters,type MemberFilterKey,type MemberDateRange,type DatePreset,type MemberSort} from '../lib/adminMemberFilters1604';
const presets:[DatePreset,string][]=[['all','전체'],['week','1주'],['month','1개월'],['three','3개월'],['six','6개월'],['custom','기간검색']];
const sorts:[MemberSort,string][]=[['joined','가입일순'],['recent','접속일순'],['oldest','오래된순'],['ko','가나다순'],['en','abc순']];
function Calendar({month,value,onMonth,onSelect,label}:{month:string;value:string;onMonth:(x:string)=>void;onSelect:(x:string)=>void;label:string}){
  const [y,m]=month.split('-').map(Number);const first=new Date(Date.UTC(y,m-1,1));const len=new Date(Date.UTC(y,m,0)).getUTCDate();
  return <div className="min-w-0 rounded-xl border border-white/10 p-3">
    <div className="text-xs font-bold text-zinc-400">{label}</div>
    <div className="my-2 flex items-center justify-between"><button type="button" aria-label={label+' 이전 달'} onClick={()=>onMonth(addMonths(month,-1))}><ChevronLeft size={18}/></button><strong>{y}년 {m}월</strong><button type="button" aria-label={label+' 다음 달'} onClick={()=>onMonth(addMonths(month,1))}><ChevronRight size={18}/></button></div>
    <div className="grid grid-cols-7 gap-1 text-center text-xs">{['일','월','화','수','목','금','토'].map(x=><span key={x} className="py-1 text-zinc-500">{x}</span>)}{Array.from({length:first.getUTCDay()},(_,i)=><span key={'blank'+i}/>)}{Array.from({length:len},(_,i)=>{const key=new Date(Date.UTC(y,m-1,i+1)).toISOString().slice(0,10);return <button type="button" key={key} aria-label={label+' '+key} aria-pressed={value===key} onClick={()=>onSelect(key)} className={'aspect-square rounded-md hover:bg-white/10 '+(value===key?'bg-[#ffbb22] font-bold text-black':'text-zinc-200')}>{i+1}</button>})}</div>
  </div>
}
export default function AdminMemberSearch({filters,onFilters,search,onSearch,range,onRange,sort,onSort,pageSize,onPageSize}:{filters:MemberFilters;onFilters:(f:MemberFilters)=>void;search:string;onSearch:(s:string)=>void;range:MemberDateRange;onRange:(r:MemberDateRange)=>void;sort:MemberSort;onSort:(s:MemberSort)=>void;pageSize:number;onPageSize:(n:number)=>void}){
  const [expanded,setExpanded]=useState(false);
  const filterPanelId=useId();
  const activeFilterCount=Object.values(filters).reduce((total,values)=>total+values.length,0);
  const [open,setOpen]=useState(false);const [draft,setDraft]=useState(range);const today=dateKey(Date.now());const [left,setLeft]=useState(today);const [right,setRight]=useState(today);
  const toggle=(key:MemberFilterKey,value:string)=>onFilters({...filters,[key]:filters[key].includes(value)?filters[key].filter(x=>x!==value):[...filters[key],value]});
  useEffect(()=>{if(!open)return;const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false)};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[open]);
  const choose=(p:DatePreset)=>{const r=p==='custom'&&draft.start&&draft.end?{...draft,preset:p}:presetRange(p);setDraft(r);setLeft(r.start||today);setRight(r.end||today)};
  return <>
    <button type="button" aria-expanded={expanded} aria-controls={filterPanelId} onClick={()=>setExpanded(value=>!value)}
      className="flex w-full items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.035] px-3 py-2 text-xs font-bold text-zinc-200 hover:bg-white/[0.07]">
      <span className="flex items-center gap-2">상세검색{activeFilterCount>0&&<span className="text-amber-300">선택 {activeFilterCount}개</span>}</span>
      <span className="flex items-center gap-1.5 text-zinc-400">{expanded?'접기':'펼치기'}<ChevronDown size={15} className={expanded?'rotate-180':''}/></span>
    </button>
    <div id={filterPanelId} hidden={!expanded} className="mt-2 overflow-hidden rounded-xl border border-white/10 divide-y divide-white/10">
      {filterGroups.map(g=><div key={g.key} className="grid grid-cols-[88px_1fr] md:grid-cols-[116px_1fr]"><div className="bg-white/[0.035] px-3 py-3 text-xs font-black">{g.label}</div><div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-3 py-3">{g.choices.map(([value,label])=><label key={value} className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs text-zinc-300"><input type="checkbox" checked={filters[g.key].includes(value)} onChange={()=>toggle(g.key,value)} className="h-4 w-4 accent-[#ffbb22]"/>{label}</label>)}</div></div>)}
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
      <div aria-label="정렬 기준" className="flex flex-wrap items-center gap-0.5 text-xs">
        {sorts.map(([value,label])=><button type="button" key={value} aria-pressed={sort===value} onClick={()=>onSort(value)} className={'h-8 whitespace-nowrap rounded-full px-2.5 '+(sort===value?'bg-zinc-100 font-bold text-zinc-900':'text-zinc-400 hover:bg-white/5')}>{label}</button>)}
      </div>
      <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2 md:flex-1">
        <div className="relative min-w-[160px] flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={14}/>
          <input aria-label="회원 직접 검색" value={search} onChange={e=>onSearch(e.target.value)} placeholder="이름 · 아이디 · 이메일 · UID" className="h-8 w-full rounded-full border border-white/10 bg-black/20 pl-8 pr-3 text-xs outline-none focus:border-[#ffbb22]"/>
        </div>
        <button type="button" className="flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/10 bg-white/5 px-3 text-xs" onClick={()=>{setDraft(range);setLeft(range.start||today);setRight(range.end||today);setOpen(true)}}><CalendarDays size={14}/>{range.preset==='all'?'날짜 검색':range.start+' ~ '+range.end}</button>
        <select aria-label="모아보기" value={pageSize} onChange={e=>onPageSize(Number(e.target.value))} className="h-8 w-[64px] shrink-0 rounded-full border border-white/10 bg-[#242426] pl-2 pr-1 text-[11px]">{[10,20,30,50].map(n=><option key={n} value={n}>{n}개</option>)}</select>
      </div>
    </div>
    {open&&<div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/70 p-3" onClick={()=>setOpen(false)}><div role="dialog" aria-modal="true" aria-label="가입일 검색" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#191919] p-4 shadow-2xl" onClick={e=>e.stopPropagation()}><div className="flex items-center justify-between"><h3 className="font-bold">가입일 검색</h3><button type="button" aria-label="닫기" onClick={()=>setOpen(false)}><X size={20}/></button></div><div className="my-3 flex flex-wrap gap-1">{presets.map(([p,label])=><button type="button" key={p} aria-pressed={draft.preset===p} onClick={()=>choose(p)} className={'rounded-lg px-3 py-2 text-xs '+(draft.preset===p?'bg-[#ffbb22] font-bold text-black':'bg-white/5 text-zinc-300')}>{label}</button>)}</div><div className="grid gap-3 sm:grid-cols-2"><Calendar month={left} label="시작일" value={draft.start} onMonth={setLeft} onSelect={start=>setDraft(d=>({...d,preset:'custom',start,end:d.end||start}))}/><Calendar month={right} label="종료일" value={draft.end} onMonth={setRight} onSelect={end=>setDraft(d=>({...d,preset:'custom',end,start:d.start||end}))}/></div><div className="mt-4 flex items-center justify-between gap-2 text-xs"><span className="text-zinc-400">{draft.preset==='all'?'전체 기간':draft.start+' ~ '+draft.end}</span><button type="button" disabled={draft.preset!=='all'&&(!draft.start||!draft.end||draft.start>draft.end)} onClick={()=>{onRange(draft.preset==='all'?{...allDates}:draft);setOpen(false)}} className="rounded-lg bg-[#ffbb22] px-5 py-2 font-bold text-black disabled:opacity-40">확인</button></div></div></div>}
  </>
}
