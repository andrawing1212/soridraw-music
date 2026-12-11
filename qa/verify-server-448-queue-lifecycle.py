# Isolated feasibility only. Reuse exact previous synthetic SQL fixture, not live schema.
import hashlib, pathlib, json
base=pathlib.Path(__file__).with_name('verify-server-448-aggregate-incarnation.py')
raw=base.read_bytes(); assert hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()=='bb3f1263e4158901bfd66c393a85a5cad27f833a'
exec(raw.decode().split('for kind in [35,75]:',1)[0])
# Candidate eligible rows are gated together before ANY mutation or retirement.
# All entries must have an internally issued incarnation equal to the current stats row.
# No silent discard of old/missing metadata. The entire selected wave remains pending.
def guarded_cte(kind):
 cte=CTE035 if kind==35 else CTE075
 cte=cte.replace('eligible AS (','candidate_eligible AS (',1)
 tid="json_extract(j.value,'$.trackId')" if kind==35 else 'j.key'
 valid="json_type(j.value,'$.trackId')='text' AND json_type(j.value,'$.liked') IN ('true','false')" if kind==35 else "json_type(j.value,'$.liked') IN ('true','false')"
 duplicate_keys=" OR (SELECT count(*) FROM json_each(e.mutations_json))<>(SELECT count(DISTINCT key) FROM json_each(e.mutations_json))" if kind==75 else ''
 gate=f'''invalid_entries AS (SELECT 1 FROM candidate_eligible e,json_each(e.mutations_json) j LEFT JOIN track_stats s ON s.track_id={tid} WHERE NOT COALESCE(({valid}) AND typeof({tid})='text' AND length({tid})>0 AND trim({tid})={tid} AND typeof(json_extract(j.value,'$.incarnation'))='text' AND length(json_extract(j.value,'$.incarnation'))=64 AND json_extract(j.value,'$.incarnation') NOT GLOB '*[^0-9a-f]*' AND s.like_incarnation=json_extract(j.value,'$.incarnation'),0)),
 invalid_envelopes AS (SELECT 1 FROM candidate_eligible e WHERE json_type(e.mutations_json)<> {'\'array\'' if kind==35 else '\'object\''} OR (SELECT count(*) FROM json_each(e.mutations_json))<> {'e.mutation_count' if kind==35 else 'e.pending_count'} OR (SELECT count(*) FROM json_each(e.mutations_json))=0{duplicate_keys}),
 eligible AS (SELECT * FROM candidate_eligible WHERE NOT EXISTS(SELECT 1 FROM invalid_entries) AND NOT EXISTS(SELECT 1 FROM invalid_envelopes)),
 expanded AS ('''
 return cte.replace('expanded AS (',gate,1)
def fixture(kind):
 d=setup()
 # Tokens issued in the existing creation write in this model only.
 for t in ['pos','neg','net','clamp']:d.execute('UPDATE track_stats SET like_incarnation=? WHERE track_id=?',(H('inc:'+t),t))
 d.commit();queue(d,kind);return d
def stamp(d,kind):
 table='explore_like_batches_035' if kind==35 else 'explore_like_user_queue_075'; key='batch_id' if kind==35 else 'user_uid'
 for k,raw in d.execute(f'SELECT {key},mutations_json FROM {table}').fetchall():
  payload=json.loads(raw)
  for t,entry in ([(x['trackId'],x) for x in payload] if kind==35 else payload.items()):entry['incarnation']=H('inc:'+t)
  d.execute(f'UPDATE {table} SET mutations_json=? WHERE {key}=?',(json.dumps(payload),k))
 d.commit()
def guarded_wave(d,kind,tag):
 cte=guarded_cte(kind);source,time=('latest','created_at') if kind==35 else ('expanded','mutation_at')
 args=dict(boundary=200,batch='9',cutoff=200,max=80,now=250,token=H(tag)); before=d.total_changes
 d.execute('BEGIN')
 with d:
  # Explicit status query in same transaction. Extra SQL/read cost is NOT free.
  status=d.execute(cte+' SELECT (SELECT count(*) FROM candidate_eligible),(SELECT count(*) FROM eligible)',args).fetchone()
  d.execute(cte+' '+POS,args);d.execute(cte+' '+NEG,args)
  d.execute(cte+f' INSERT OR IGNORE INTO likes(track_id,user_uid,created_at) SELECT track_id,user_uid,{time} FROM {source} WHERE desired_liked=1',args)
  d.execute(cte+f' DELETE FROM likes WHERE (track_id,user_uid) IN(SELECT track_id,user_uid FROM {source} WHERE desired_liked=0)',args)
  if kind==35:d.execute(cte+' DELETE FROM explore_like_batches_035 WHERE batch_id IN(SELECT batch_id FROM eligible)',args)
  else:d.execute(cte+''' UPDATE explore_like_user_queue_state_075 SET processed_at=(SELECT updated_at FROM eligible ORDER BY updated_at DESC,user_uid DESC LIMIT 1),processed_uid=(SELECT user_uid FROM eligible ORDER BY updated_at DESC,user_uid DESC LIMIT 1) WHERE id=1 AND EXISTS(SELECT 1 FROM eligible)''',args)
 return ('EMPTY' if not status[0] else 'APPLIED' if status[0]==status[1] else 'HOLD',d.total_changes-before)
def verify_duplicate_075():
 d=fixture(75);d.execute('DELETE FROM explore_like_user_queue_075')
 entry=json.dumps({'liked':True,'mutationAt':200,'incarnation':H('inc:pos')})
 duplicate='{"pos":'+entry+',"pos":'+entry+'}'
 d.execute('INSERT INTO explore_like_user_queue_075 VALUES(?,200,2,?)',('fresh',duplicate));d.commit()
 before=state(d,'pos'); cursor=d.execute('SELECT * FROM explore_like_user_queue_state_075').fetchall(); pending=d.execute('SELECT * FROM explore_like_user_queue_075').fetchall()
 assert guarded_wave(d,75,'duplicate')==('HOLD',0)
 assert state(d,'pos')==before and d.execute("SELECT count(*) FROM likes WHERE track_id='pos' AND user_uid='fresh'").fetchone()==(0,)
 assert d.execute('SELECT * FROM explore_like_user_queue_state_075').fetchall()==cursor and d.execute('SELECT * FROM explore_like_user_queue_075').fetchall()==pending
 print('DUPLICATE_075_RAW_JSON_KEY_HOLD_W0_PASS')
 d.execute('UPDATE explore_like_user_queue_075 SET pending_count=1,mutations_json=?',(json.dumps({'pos':json.loads(entry)}),));d.commit()
 assert guarded_wave(d,75,'unique')==('APPLIED',3)
 assert state(d,'pos')[0]==before[0]+1 and d.execute("SELECT count(*) FROM likes WHERE track_id='pos' AND user_uid='fresh'").fetchone()==(1,)
 print('UNIQUE_075_KEY_VALID_WAVE_PASS')

verify_duplicate_075()
for kind in [35,75]:
 d=fixture(kind); assert guarded_wave(d,kind,'legacy')==('HOLD',0)
 print(kind,'LEGACY_ID_ONLY_WAVE_RETAINED_W0_PASS')
 stamp(d,kind); assert guarded_wave(d,kind,'ok')==('APPLIED',10 if kind==35 else 9);assert guarded_wave(d,kind,'retry')==('EMPTY',0)
 print(kind,'KNOWN_EPOCH_WAVE_AND_RETRY_PASS')
 d=fixture(kind);stamp(d,kind);d.execute("DELETE FROM tracks WHERE id='pos'");d.execute("INSERT INTO tracks VALUES('pos','o',100)");d.execute("INSERT INTO track_stats VALUES('pos',0,7,9,100,NULL,NULL,?)",(H('new:pos'),));d.commit()
 assert guarded_wave(d,kind,'old')==('HOLD',0);assert state(d,'pos')[0]==0
 print(kind,'RECREATED_ROW_MIXED_WAVE_RETAINED_W0_PASS')
 d=fixture(kind);stamp(d,kind);d.execute("DELETE FROM track_stats WHERE track_id='neg'");d.commit();assert guarded_wave(d,kind,'missing')==('HOLD',0);assert d.execute("SELECT count(*) FROM likes WHERE track_id='neg'").fetchone()==(2,)
 print(kind,'MISSING_NEGATIVE_STATS_MEMBERSHIP_RETAINED_W0_PASS')
# Historical 021 visibility SQL updates tracks only; epoch and membership unchanged.
d=fixture(35);d.execute('ALTER TABLE tracks ADD COLUMN is_public INTEGER DEFAULT 1');d.execute('ALTER TABLE tracks ADD COLUMN status TEXT DEFAULT \'published\'');d.execute('ALTER TABLE tracks ADD COLUMN published_at INTEGER DEFAULT 100');d.execute('ALTER TABLE tracks ADD COLUMN updated_at INTEGER DEFAULT 100');before=state(d,'neg');d.execute('UPDATE tracks SET is_public=0,updated_at=? WHERE id=? AND owner_uid=?',(300,'neg','o'));d.execute('UPDATE tracks SET is_public=1,published_at=?,updated_at=? WHERE id=? AND owner_uid=?',(310,310,'neg','o'));assert state(d,'neg')==before;assert d.execute("SELECT count(*) FROM likes WHERE track_id='neg'").fetchone()==(2,);print('VISIBILITY_TOGGLE_STABLE_ID_EPOCH_MEMBERSHIP_PASS')
print('SQLite',sqlite3.sqlite_version,'; synthetic guard; mixed wave HOLD blocks successor, extra reads not measured; no live schema')
