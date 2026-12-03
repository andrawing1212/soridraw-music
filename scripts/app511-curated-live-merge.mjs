// Only the three real #47175293589 overlaps. The active #1521 source is
// authoritative for title, reservation, CAS, library and follow protections.
// No cloud calls. Unexpected anchors stop; never select an entire old/new side.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const ts=createRequire(import.meta.url)(process.env.APP511_TYPESCRIPT_PATH||'typescript');
const sha=s=>createHash('sha256').update(s).digest('hex');
function parse(s){const f=ts.createSourceFile('scope.mjs',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);assert.equal(f.parseDiagnostics.length,0,'MANUAL_SYNTAX');return f;}
const all=(f,p)=>{const out=[];const walk=n=>{if(p(n))out.push(n);ts.forEachChild(n,walk);};walk(f);return out;};
const only=(xs,label)=>{assert.equal(xs.length,1,'MANUAL_'+label);return xs[0];};
const variable=(f,name)=>only(all(f,n=>ts.isVariableDeclaration(n)&&n.name.getText(f)===name),name);
const fn=(f,name)=>only(all(f,n=>ts.isFunctionDeclaration(n)&&n.name?.text===name),name);
const prop=(f,name,predicate)=>only(all(f,n=>ts.isPropertyAssignment(n)&&n.name.getText(f)===name&&predicate(n.initializer.getText(f))),name);
const compact=s=>s.replace(/\s+/g,'').replace(/'/g,'"');
const contains=(s,part,label)=>assert(compact(s).includes(compact(part)),'MANUAL_PROTECT_'+label);
function edit(source,edits){
 let out='',cursor=0,undo=[];
 for(const e of edits.sort((a,b)=>a.start-b.start||a.end-b.end)){
  assert(e.start>=cursor&&e.end>=e.start,'MANUAL_EDIT_OVERLAP');
  out+=source.slice(cursor,e.start);undo.push({start:out.length,end:out.length+e.text.length,text:source.slice(e.start,e.end)});out+=e.text;cursor=e.end;
 }
 out+=source.slice(cursor);parse(out);
 let restored=out;for(const e of undo.reverse())restored=restored.slice(0,e.start)+e.text+restored.slice(e.end);
 assert.equal(restored,source,'MANUAL_EXACT_REVERSE');
 return out;
}
const before=(n,f,text)=>({start:n.getStart(f),end:n.getStart(f),text});
const replace=(n,f,text)=>({start:n.getStart(f),end:n.end,text});
function statementFor(node){let n=node;while(n&&!ts.isVariableStatement(n))n=n.parent;assert(n,'MANUAL_VARIABLE_STATEMENT');return n;}
const contentFilter="if (Array.isArray(results)) results = results.filter(item => !(item?.contentOnly511 && item.status === 'private'));\n  ";
const contentMerge="if (result.contentOnly511) {\n      if (Number(previous.track?.updatedAt || 0) > Number(track.updatedAt || 0)) continue;\n      const content = {};\n      for (const key of ['title','description','style','primaryGenre','lyrics','updatedAt']) {\n        if (Object.prototype.hasOwnProperty.call(track, key)) content[key] = track[key];\n      }\n      projectedTrack20261128 = { ...previous.track, ...content };\n      if (JSON.stringify(projectedTrack20261128) === JSON.stringify(previous.track)) continue;\n    }\n    ";
function curatedReconcile(source,next){
 const f=parse(source);
 const node=fn(f,'reconcileCuratedShared466');
 contains(source,'if (!matchesCanonicalCurated466(await readRows(), next)) continue;','1521_PREWRITE');
 contains(source,'storedEtag','1521_STORED_ETAG');
 contains(source,'const confirmedRows = await readRows();','1521_POSTWRITE');
 contains(next,'JSON.stringify(next.payload) === JSON.stringify(before.snapshot.payload)','511_NOOP');
 const check=only(all(node,n=>ts.isIfStatement(n)&&compact(n.expression.getText(f))===compact('!matchesCanonicalCurated466(await readRows(), next)')),'PREWRITE_CHECK');
 const after=check.end;
 const guard="\n    if (before.snapshot && matchesCanonicalCurated466(rows, before.snapshot) && JSON.stringify(next.payload) === JSON.stringify(before.snapshot.payload)) return { ok: true, snapshot: before.snapshot, object: before.object, unchanged: true, reads: attempt + 1 };\n";
 return edit(source,[{start:after,end:after,text:guard}]);
}
function curatedSync(source,next){
 const f=parse(source),n=fn(f,'syncCuratedPublicationResults307');
 contains(source,'reservedTrackIds','1521_RESERVATION');
 contains(source,'...reservedTrackIds','1521_RESERVED_MEMBERS');
 contains(source,'CURATED_REPAIR_CORRUPT_SHARED_OBJECT_468','1521_CORRUPT');
 contains(source,'CURATED_LEGACY_CONFLICT_475','1521_CAS');
 contains(next,'item?.contentOnly511 && item.status','511_PRIVATE_SKIP');
 contains(next,'previous.track?.updatedAt','511_STALE');
 contains(next,'JSON.stringify(projectedTrack20261128) === JSON.stringify(previous.track)','511_NOOP');
 const prev=statementFor(variable(f,'previous')), projected=variable(f,'projectedTrack20261128'),count=statementFor(variable(f,'previousCount20261128'));
 const projectStatement=statementFor(projected);
 assert.equal(projected.initializer.getText(f),'track','MANUAL_PROJECTED_INITIAL');
 assert(prev.end<=projectStatement.getStart(f)&&projectStatement.end<=count.getStart(f),'MANUAL_CONTENT_ORDER');
 const oldAssign=only(all(n,x=>ts.isBinaryExpression(x)&&x.operatorToken.kind===ts.SyntaxKind.EqualsToken&&x.left.getText(f)==='projectedTrack20261128'&&compact(x.right.getText(f))===compact('{ ...track, likeCount: previousCount20261128 }')),'COUNT_ASSIGN');
 const stats=only(all(n,x=>ts.isIfStatement(x)&&compact(x.expression.getText(f)).includes('track.stats')&&x.statement.getText(f).includes('projectedTrack20261128.stats')),'COUNT_STATS');
 const statsText=stats.getText(f).replace(/\btrack\.stats\b/g,'projectedTrack20261128.stats');
 return edit(source,[
  {start:n.body.getStart(f)+1,end:n.body.getStart(f)+1,text:'\n  '+contentFilter},
  before(projectStatement,f,'if (result.contentOnly511 && !previous) continue;\n    '),
  before(count,f,contentMerge),
  replace(oldAssign.right,f,'{ ...projectedTrack20261128, likeCount: previousCount20261128 }'),
  replace(stats,f,statsText),
 ]);
}
function requestWrapper(source,next){
 const f=parse(source);
 const method=only(all(f,n=>ts.isMethodDeclaration(n)&&n.name?.text==='fetch'&&n.body?.statements.some(s=>s.getText(f).includes('isTrackVisibilityMutation307 ='))),'FETCH');
 contains(source,'isDirectLibraryPublication','1521_LIBRARY');
 contains(source,'reservedCuratedEnv1521(env, payload468.data, affected468)','1521_RECEIPT');
 contains(source,'curatedRepairTicket468?.trackIds','1521_TRACK_IDS');
 contains(source,'!curatedWriterShadowEnabled471(env) || env.SORIDRAW_ENVIRONMENT','1521_SHADOW_ACK');
 contains(next,'publicationRecoveryEnv103(env)','511_RECOVERY');
 contains(next,'/v1/music-note-publication-content','511_ROUTE');
 contains(next,'contentOnly511: isContentOnly511','511_RESULT');
 const url=statementFor(variable(f,'url'));
 const direct=variable(f,'directPublicationBody');
 const directStatement=statementFor(direct);
 const directInit=direct.initializer.getText(f);
 contains(directInit,"url.pathname === '/v1/publications'",'1521_DIRECT_ROUTE');
 const routeMatches=[...directInit.matchAll(/url\.pathname\s*===\s*(['"])\/v1\/publications\1/g)];
 assert.equal(routeMatches.length,1,'MANUAL_DIRECT_ROUTE_ANCHOR');
 const newInit=directInit.replace(routeMatches[0][0],'('+routeMatches[0][0]+' || isContentOnly511)');
 const music=variable(f,'isDirectMusicNotePublication20261128'),library=variable(f,'isDirectLibraryPublication');
 contains(music.initializer.getText(f),"directSourceType === 'music_note'",'1521_MUSIC_TYPE');
 contains(library.initializer.getText(f),"directSourceType === 'suno_library'",'1521_LIBRARY_TYPE');
 const status=prop(f,'status',s=>s.includes('isDirectCuratedPublication')&&s.includes('isPublic'));
 const metadata=prop(f,'directMetadata20261128',s=>s==='isDirectMusicNotePublication20261128');
 const confirmation=only(all(method,n=>ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.AmpersandAmpersandToken&&compact(n.left.getText(f))==='isDirectMusicNotePublication20261128'&&n.right.getText(f).includes('result20261128.snapshotItem')),'DIRECT_CONFIRM');
 const guard="(!isContentOnly511 || result20261128.status === 'public') && ";
 const edits=[
  before(url,f,"if (env?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103 === '1') env = publicationRecoveryEnv103(env);\n    "),
  before(directStatement,f,"const isContentOnly511 = request.method === 'POST' && url.pathname === '/v1/music-note-publication-content';\n    "),
  replace(direct.initializer,f,newInit),
  replace(music.initializer,f,'('+music.initializer.getText(f)+") && (!isContentOnly511 || (typeof directPublicationBody?.sourceId === 'string' && directPublicationBody.sourceId.trim().length > 0))"),
  replace(library.initializer,f,'!isContentOnly511 && ('+library.initializer.getText(f)+')'),
  replace(status.initializer,f,"isContentOnly511 ? (mutationPayload307?.data?.outcome === 'not-public' ? 'private' : 'public') : ("+status.initializer.getText(f)+')'),
  {start:metadata.end,end:metadata.end,text:',\n              contentOnly511: isContentOnly511'},
  {start:confirmation.right.getStart(f),end:confirmation.right.end,text:'('+guard+'('+confirmation.right.getText(f)+'))'},
 ];
 return edit(source,edits);
}
export function manualCuratedLiveMerge(key,active,base,next){
 if(!['decl:reconcileCuratedShared466','decl:syncCuratedPublicationResults307','var:preview_entry_default3'].includes(key))return null;
 // Candidate-specific additions are asserted before each targeted live edit.
 // The outer caller also pins the full active/old/new module digests.
 try{
  const out=key==='decl:reconcileCuratedShared466'?curatedReconcile(active,next):key==='decl:syncCuratedPublicationResults307'?curatedSync(active,next):requestWrapper(active,next);
  console.log(JSON.stringify({status:'APP511_MANUAL_1521_MERGE_PASS',symbol:key,active:sha(active),candidate:sha(out)}));
  return out;
 }catch(e){
  console.log(JSON.stringify({status:'APP511_MANUAL_1521_MERGE_HOLD',symbol:key,reason:e?.code==='ERR_ASSERTION'?String(e.message).split('\n')[0]:'MANUAL_'+(e?.name||'ERROR')}));
  return null;
 }
}
