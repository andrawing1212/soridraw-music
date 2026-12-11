# Isolated feasibility only; not a migration, deployable adapter, or billing test.
import sqlite3, hashlib
# Historical canonical schema fixture aa3f8fc941cd209202f8f689601d91f759439feb,
# track_stats table exact constraints; tracks/likes synthetic minimal subsets.
SCHEMA='''PRAGMA foreign_keys=ON;
CREATE TABLE tracks(id TEXT PRIMARY KEY NOT NULL,owner_uid TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE track_stats (   track_id TEXT PRIMARY KEY NOT NULL,   like_count INTEGER NOT NULL DEFAULT 0 CHECK (like_count >= 0),   comment_count INTEGER NOT NULL DEFAULT 0 CHECK (comment_count >= 0),   play_count INTEGER NOT NULL DEFAULT 0 CHECK (play_count >= 0),   updated_at INTEGER NOT NULL,    FOREIGN KEY (track_id)     REFERENCES tracks(id)     ON DELETE CASCADE );
CREATE TABLE likes(track_id TEXT,user_uid TEXT,created_at INTEGER,PRIMARY KEY(track_id,user_uid),FOREIGN KEY(track_id) REFERENCES tracks(id) ON DELETE CASCADE);
CREATE TABLE explore_like_cutover_control_174(id INTEGER PRIMARY KEY,phase TEXT);
INSERT INTO explore_like_cutover_control_174 VALUES(1,'open');
ALTER TABLE track_stats ADD COLUMN like_version INTEGER;
ALTER TABLE track_stats ADD COLUMN like_plan_id TEXT;'''
# Relation statements from historical 084/174 blob58f80b1d, no gate change.
LIKE="""INSERT OR IGNORE INTO likes (track_id, user_uid, created_at) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM explore_like_cutover_control_174 WHERE id = 1 AND phase = 'open')"""
UNLIKE="""DELETE FROM likes WHERE track_id = ? AND user_uid = ? AND EXISTS (SELECT 1 FROM explore_like_cutover_control_174 WHERE id = 1 AND phase = 'open')"""
# Illustrative same-row extension of the 174 delta upsert. One existing stats
# write; invalid metadata or overflow on changed count fails via NOT NULL.
VALID="""((track_stats.like_version IS NULL AND track_stats.like_plan_id IS NULL) OR (typeof(track_stats.like_version)='integer' AND track_stats.like_version BETWEEN 1 AND 9007199254740990 AND typeof(track_stats.like_plan_id)='text' AND length(track_stats.like_plan_id)=64 AND track_stats.like_plan_id NOT GLOB '*[^0-9a-f]*' AND track_stats.like_plan_id<>:identity))"""
CHANGED="MAX(0,track_stats.like_count+:delta)<>track_stats.like_count"
STATS=f"""INSERT INTO track_stats(track_id,like_count,comment_count,play_count,updated_at,like_version,like_plan_id)
 SELECT :track,:initial,0,0,:now,CASE WHEN :initial>0 THEN 1 END,CASE WHEN :initial>0 THEN :identity END WHERE changes()=1
 ON CONFLICT(track_id) DO UPDATE SET
 like_count=CASE WHEN ({CHANGED}) AND NOT ({VALID}) THEN NULL ELSE MAX(0,track_stats.like_count+:delta) END,
 updated_at=excluded.updated_at,
 like_version=CASE WHEN {CHANGED} THEN COALESCE(track_stats.like_version,0)+1 ELSE track_stats.like_version END,
 like_plan_id=CASE WHEN {CHANGED} THEN :identity ELSE track_stats.like_plan_id END"""
def identity(tag):return hashlib.sha256(tag.encode()).hexdigest()
def setup(stats=True):
 d=sqlite3.connect(':memory:');d.executescript(SCHEMA);d.execute("INSERT INTO tracks VALUES('t','o',100)")
 if stats:d.execute("INSERT INTO track_stats(track_id,like_count,comment_count,play_count,updated_at) VALUES('t',0,7,9,100)")
 d.commit();return d
def state(d):return d.execute("SELECT like_count,comment_count,play_count,like_version,like_plan_id FROM track_stats WHERE track_id='t'").fetchone()
def direct(d,uid,on,tag):
 before=d.total_changes
 with d:
  d.execute(LIKE if on else UNLIKE,('t',uid,200) if on else ('t',uid))
  d.execute(STATS,dict(track='t',initial=int(on),delta=1 if on else -1,now=200,identity=identity(tag)))
 return d.total_changes-before
# Same logical count+membership W2, genuine first transition initializes v1.
d=setup();assert direct(d,'u',True,'op1')==2;assert state(d)==(1,7,9,1,identity('op1'))
assert direct(d,'u',True,'retry')==0;assert state(d)[3:]==(1,identity('op1'))
assert direct(d,'u',False,'op2')==2;assert state(d)==(0,7,9,2,identity('op2'))
assert direct(d,'u',False,'retry2')==0
print('DIRECT_FIRST_CHANGE_AND_DUPLICATE_W0_PASS')
# Older exact expected predecessor cannot pass after versioned ABA.
assert direct(d,'u',True,'op3')==2;assert direct(d,'u',False,'op4')==2
assert d.execute("UPDATE track_stats SET like_count=1,like_version=3,like_plan_id=? WHERE track_id='t' AND like_count=0 AND like_version=2 AND like_plan_id=?",(identity('old-plan'),identity('op2'))).rowcount==0
print('DIRECT_VERSIONED_ABA_REJECTS_OLD_PLAN_PASS')
# Missing row supported only for immediate atomic relation, not delayed plan.
d=setup(False);assert direct(d,'u',True,'new')==2;assert state(d)==(1,0,0,1,identity('new'))
print('IMMEDIATE_MISSING_STATS_FIRST_LIKE_PASS')
# Old relation at zero: clamped count unchanged -> no authority advancement.
d=setup();d.execute("INSERT INTO likes VALUES('t','u',100)");d.commit();assert direct(d,'u',False,'clamped')==2;assert state(d)==(0,7,9,None,None)
print('CLAMPED_UNLIKE_NO_CAUSAL_VERSION_PASS')
# Corrupt metadata and integer overflow cannot commit a membership mutation.
for ver,pid in [(1,None),(9007199254740991,identity('max'))]:
 d=setup();d.execute('UPDATE track_stats SET like_version=?,like_plan_id=?',(ver,pid));d.commit();old=state(d)
 try:direct(d,'u',True,'new')
 except sqlite3.IntegrityError:pass
 else:raise AssertionError('invalid metadata accepted')
 assert state(d)==old and d.execute('SELECT count(*) FROM likes').fetchone()[0]==0
print('INVALID_OR_EXHAUSTED_VERSION_ATOMIC_HOLD_PASS')
# Existing frozen gate still blocks relation and stats.
d=setup();d.execute("UPDATE explore_like_cutover_control_174 SET phase='frozen'");d.commit();assert direct(d,'u',True,'frozen')==0;assert state(d)==(0,7,9,None,None)
print('EXISTING_FROZEN_GATE_PRESERVED_PASS')
# Historical FK cascade means old null predecessor may reappear with same id.
d=setup();old=state(d);d.execute("DELETE FROM tracks WHERE id='t'");assert state(d) is None
d.execute("INSERT INTO tracks VALUES('t','o',100)");d.execute("INSERT INTO track_stats(track_id,like_count,comment_count,play_count,updated_at) VALUES('t',0,7,9,100)");assert state(d)==old
assert d.execute("UPDATE track_stats SET like_count=1,like_version=1,like_plan_id=? WHERE track_id='t' AND like_count=0 AND like_version IS NULL AND like_plan_id IS NULL",(identity('old-delayed'),)).rowcount==1
print('DELAYED_NULL_PREDECESSOR_ROW_RECREATE_COUNTEREXAMPLE')
print('SQLite',sqlite3.sqlite_version,'synthetic only; logical changes exclude live trigger/index billing')
