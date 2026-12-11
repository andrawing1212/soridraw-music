# Isolated SQL feasibility only; no migration or production adapter.
# Archived 040 (44703de9) and 075 (0755f6c6) queue CTEs adapted to named
# bindings and 035-only source; synthetic queues and token issuance.
import sqlite3, hashlib, json
H=lambda s:hashlib.sha256(s.encode()).hexdigest()
SCHEMA='''PRAGMA foreign_keys=ON;
CREATE TABLE tracks(id TEXT PRIMARY KEY,owner_uid TEXT,created_at INTEGER);
CREATE TABLE track_stats(track_id TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,like_count INTEGER NOT NULL CHECK(like_count>=0),comment_count INTEGER NOT NULL,play_count INTEGER NOT NULL,updated_at INTEGER NOT NULL,like_version INTEGER,like_plan_id TEXT,like_incarnation TEXT);
CREATE TABLE likes(track_id TEXT REFERENCES tracks(id) ON DELETE CASCADE,user_uid TEXT,created_at INTEGER,PRIMARY KEY(track_id,user_uid));
CREATE TABLE explore_like_batches_035(batch_id TEXT PRIMARY KEY,user_uid TEXT,created_at INTEGER,mutation_count INTEGER,mutations_json TEXT);
CREATE TABLE explore_like_user_queue_075(user_uid TEXT PRIMARY KEY,updated_at INTEGER,pending_count INTEGER,mutations_json TEXT);
CREATE TABLE explore_like_user_queue_state_075(id INTEGER PRIMARY KEY,processed_at INTEGER,processed_uid TEXT);
INSERT INTO explore_like_user_queue_state_075 VALUES(1,0,'');'''
CTE035='''WITH boundary(created_at,batch_id,queue_kind) AS (VALUES(:boundary,:batch,'035')),
all_batches AS (SELECT batch_id,user_uid,created_at,mutation_count,mutations_json,'035' AS queue_kind FROM explore_like_batches_035),
eligible AS (SELECT a.batch_id,a.user_uid,a.created_at,a.mutation_count,a.mutations_json,a.queue_kind FROM all_batches a,boundary b WHERE a.created_at<=:cutoff AND (a.created_at<b.created_at OR (a.created_at=b.created_at AND a.batch_id<b.batch_id) OR (a.created_at=b.created_at AND a.batch_id=b.batch_id AND a.queue_kind<=b.queue_kind))),
expanded AS (SELECT e.batch_id,e.user_uid,e.created_at,e.queue_kind,TRIM(CAST(json_extract(j.value,'$.trackId') AS TEXT)) AS track_id,CASE WHEN json_extract(j.value,'$.liked') THEN 1 ELSE 0 END AS desired_liked FROM eligible e,json_each(e.mutations_json) j WHERE json_type(j.value,'$.trackId')='text' AND json_type(j.value,'$.liked') IN ('true','false')),
latest AS (SELECT user_uid,track_id,desired_liked,created_at,batch_id,queue_kind FROM (SELECT expanded.*,ROW_NUMBER() OVER(PARTITION BY user_uid,track_id ORDER BY created_at DESC,batch_id DESC,queue_kind DESC) AS rn FROM expanded WHERE track_id<>'') WHERE rn=1),
deltas AS (SELECT latest.*,CASE WHEN latest.desired_liked=1 AND existing.user_uid IS NULL THEN 1 WHEN latest.desired_liked=0 AND existing.user_uid IS NOT NULL THEN -1 ELSE 0 END AS delta FROM latest LEFT JOIN likes existing ON existing.track_id=latest.track_id AND existing.user_uid=latest.user_uid)'''
CTE075='''WITH cursor AS (SELECT processed_at,processed_uid FROM explore_like_user_queue_state_075 WHERE id=1),
ordered AS (SELECT q.user_uid,q.updated_at,q.pending_count,q.mutations_json,SUM(q.pending_count) OVER(ORDER BY q.updated_at ASC,q.user_uid ASC ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_mutations,ROW_NUMBER() OVER(ORDER BY q.updated_at ASC,q.user_uid ASC) AS queue_row FROM (SELECT q.user_uid,q.updated_at,q.pending_count,q.mutations_json FROM explore_like_user_queue_075 q,cursor c WHERE (q.updated_at>c.processed_at OR (q.updated_at=c.processed_at AND q.user_uid>c.processed_uid)) AND q.updated_at<=:cutoff ORDER BY q.updated_at ASC,q.user_uid ASC LIMIT 50000) q),
eligible AS (SELECT user_uid,updated_at,pending_count,mutations_json FROM ordered WHERE running_mutations<=:max OR queue_row=1),
expanded AS (SELECT e.user_uid,e.updated_at,TRIM(CAST(j.key AS TEXT)) AS track_id,CASE WHEN CAST(json_extract(j.value,'$.liked') AS INTEGER)<>0 THEN 1 ELSE 0 END AS desired_liked,COALESCE(CAST(json_extract(j.value,'$.mutationAt') AS INTEGER),e.updated_at) AS mutation_at FROM eligible e,json_each(e.mutations_json) j WHERE TRIM(CAST(j.key AS TEXT))<>''),
deltas AS (SELECT expanded.*,CASE WHEN expanded.desired_liked=1 AND existing.user_uid IS NULL THEN 1 WHEN expanded.desired_liked=0 AND existing.user_uid IS NOT NULL THEN -1 ELSE 0 END AS delta FROM expanded LEFT JOIN likes existing ON existing.track_id=expanded.track_id AND existing.user_uid=expanded.user_uid)'''
# Only changed counts advance version. The wave token is fixture-issued unique
# per atomic transaction; it is not a sealed 448 plan digest or proven live ID.
VALID="((like_version IS NULL AND like_plan_id IS NULL) OR (typeof(like_version)='integer' AND like_version BETWEEN 1 AND 9007199254740990 AND length(like_plan_id)=64 AND like_plan_id NOT GLOB '*[^0-9a-f]*' AND like_plan_id<>:token))"
# New incarnation value is random/unique per actual stats creation in a real
# design; here token||':'||track_id makes distinct synthetic row incarnations.
POS=f'''INSERT INTO track_stats(track_id,like_count,comment_count,play_count,updated_at,like_version,like_plan_id,like_incarnation)
SELECT track_id,SUM(delta),0,0,:now,1,:token,:token||':'||track_id FROM deltas GROUP BY track_id HAVING SUM(delta)>0
ON CONFLICT(track_id) DO UPDATE SET like_count=CASE WHEN {VALID} AND track_stats.like_count+excluded.like_count<=9007199254740991 THEN track_stats.like_count+excluded.like_count ELSE NULL END,
updated_at=excluded.updated_at,like_version=COALESCE(track_stats.like_version,0)+1,like_plan_id=:token,like_incarnation=COALESCE(track_stats.like_incarnation,excluded.like_incarnation)'''
N='MAX(0,like_count+COALESCE((SELECT SUM(d.delta) FROM deltas d WHERE d.track_id=track_stats.track_id),0))'
NEG=f'''UPDATE track_stats SET like_count=CASE WHEN {N}<>like_count AND NOT COALESCE({VALID},0) THEN NULL ELSE {N} END,updated_at=:now,
like_version=CASE WHEN {N}<>like_count THEN COALESCE(like_version,0)+1 ELSE like_version END,
like_plan_id=CASE WHEN {N}<>like_count THEN :token ELSE like_plan_id END,
like_incarnation=CASE WHEN {N}<>like_count THEN COALESCE(like_incarnation,:token||':'||track_id) ELSE like_incarnation END
WHERE track_id IN(SELECT track_id FROM deltas GROUP BY track_id HAVING SUM(delta)<0)'''
def state(d,t):return d.execute('SELECT like_count,comment_count,play_count,like_version,like_plan_id,like_incarnation FROM track_stats WHERE track_id=?',(t,)).fetchone()
def setup():
 d=sqlite3.connect(':memory:');d.executescript(SCHEMA)
 for t,n in [('pos',1),('neg',2),('net',1),('clamp',0)]:
  d.execute('INSERT INTO tracks VALUES(?,\'o\',100)',(t,));d.execute('INSERT INTO track_stats VALUES(?,?,7,9,100,10,?,?)',(t,n,H('prior'+t),'old:'+t))
 for t,u in [('neg','a'),('neg','b'),('net','a'),('clamp','a')]:d.execute('INSERT INTO likes VALUES(?,?,100)',(t,u))
 d.commit();return d
def queue(d,kind):
 for i,(u,m) in enumerate([('a',{'pos':True,'neg':False,'net':False,'clamp':False}),('c',{'net':True})]):
  if kind==35:d.execute('INSERT INTO explore_like_batches_035 VALUES(?,?,200,?,?)',(str(i),u,len(m),json.dumps([{'trackId':t,'liked':v} for t,v in m.items()])))
  else:d.execute('INSERT INTO explore_like_user_queue_075 VALUES(?,200,?,?)',(u,len(m),json.dumps({t:{'liked':v,'mutationAt':200} for t,v in m.items()})))
 d.commit()
def wave(d,kind,tag,fail=False):
 cte,source,time=(CTE035,'latest','created_at') if kind==35 else (CTE075,'expanded','mutation_at')
 args=dict(boundary=200,batch='9',cutoff=200,max=80,now=250,token=H(tag));before=d.total_changes
 d.execute("BEGIN")
 with d:
  d.execute(cte+' '+POS,args);d.execute(cte+' '+NEG,args)
  d.execute(cte+f' INSERT OR IGNORE INTO likes(track_id,user_uid,created_at) SELECT track_id,user_uid,{time} FROM {source} WHERE desired_liked=1',args)
  d.execute(cte+f' DELETE FROM likes WHERE (track_id,user_uid) IN(SELECT track_id,user_uid FROM {source} WHERE desired_liked=0)',args)
  if fail:raise RuntimeError('injected before retirement')
  if kind==35:d.execute(cte+' DELETE FROM explore_like_batches_035 WHERE batch_id IN(SELECT batch_id FROM eligible)',args)
  else:d.execute(cte+''' UPDATE explore_like_user_queue_state_075 SET processed_at=COALESCE((SELECT updated_at FROM eligible ORDER BY updated_at DESC,user_uid DESC LIMIT 1),processed_at),processed_uid=COALESCE((SELECT user_uid FROM eligible ORDER BY updated_at DESC,user_uid DESC LIMIT 1),processed_uid) WHERE id=1 AND EXISTS(SELECT 1 FROM eligible)''',args)
 return d.total_changes-before
for kind in [35,75]:
 d=setup();queue(d,kind);before={t:state(d,t) for t in ['pos','neg','net','clamp']}
 try:wave(d,kind,'failed',True)
 except RuntimeError:pass
 assert all(state(d,t)==v for t,v in before.items()) and d.execute('SELECT count(*) FROM likes').fetchone()==(4,)
 changes=wave(d,kind,'success');assert state(d,'pos')[:4]==(2,7,9,11) and state(d,'neg')[:4]==(1,7,9,11)
 assert state(d,'net')==before['net'] and state(d,'clamp')==before['clamp']
 assert state(d,'pos')[4]==H('success') and state(d,'neg')[4]==H('success')
 assert wave(d,kind,'retry')==0
 print('QUEUE',kind,'ATOMIC_ROLLBACK_VERSIONED_POS_NEG_NET_ZERO_CLAMP_RETRY_PASS','logical changes',changes)
# Delayed null predecessor: only a known non-null incarnation permits first
# change. A legacy row with no incarnation remains HOLD, no global backfill.
d=setup();d.execute("UPDATE track_stats SET like_version=NULL,like_plan_id=NULL WHERE track_id='pos'");d.commit();old=state(d,'pos')[-1]
d.execute("DELETE FROM tracks WHERE id='pos'");d.execute("INSERT INTO tracks VALUES('pos','o',100)");d.execute("INSERT INTO track_stats VALUES('pos',1,7,9,100,NULL,NULL,'new:pos')")
SQL="UPDATE track_stats SET like_count=2,like_version=1,like_plan_id=? WHERE track_id='pos' AND like_count=1 AND like_version IS NULL AND like_plan_id IS NULL AND like_incarnation=?"
assert d.execute(SQL,(H('delayed'),old)).rowcount==0
assert d.execute(SQL,(H('new'),'new:pos')).rowcount==1
print('KNOWN_INCARNATION_RECREATE_OLD_PLAN_HOLD_NEW_PLAN_PASS')
d=setup();d.execute("UPDATE track_stats SET like_version=NULL,like_plan_id=NULL,like_incarnation=NULL WHERE track_id='pos'");assert d.execute(SQL,(H('legacy'),None)).rowcount==0
print('UNKNOWN_LEGACY_INCARNATION_HOLD_PASS')
# Existing queue payloads identify a track by ID, not incarnation. A queued
# mutation captured before deletion could target a recreated track.
d=setup();queue(d,35);d.execute("DELETE FROM tracks WHERE id='pos'");d.execute("INSERT INTO tracks VALUES('pos','o',100)");d.execute("INSERT INTO track_stats VALUES('pos',0,7,9,100,NULL,NULL,'new:pos')");d.commit()
wave(d,35,'old-queued');assert state(d,'pos')[0]==1 and state(d,'pos')[-1]=='new:pos'
print('LEGACY_QUEUE_OLD_ID_MUTATES_RECREATED_ROW_COUNTEREXAMPLE')
# Historical negative UPDATE cannot touch missing stats; new metadata does not
# repair that boundary. Requires authoritative row existence or HOLD policy.
d=setup();queue(d,35);d.execute("DELETE FROM track_stats WHERE track_id='neg'");d.commit();wave(d,35,'missing-negative');assert state(d,'neg') is None and d.execute("SELECT count(*) FROM likes WHERE track_id='neg'").fetchone()==(1,)
print('NEGATIVE_DELTA_MISSING_STATS_COUNTEREXAMPLE')
print('SQLite',sqlite3.sqlite_version,'; illustrative tokens, no active writer parity, no provider billing')
