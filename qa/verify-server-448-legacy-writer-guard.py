# Local SQLite feasibility, not a migration or deployment.
import sqlite3
D='a'*64
E='b'*64
SCHEMA='''CREATE TABLE track_stats(track_id TEXT PRIMARY KEY,like_count INTEGER NOT NULL,comment_count INTEGER NOT NULL,play_count INTEGER NOT NULL,updated_at INTEGER NOT NULL,like_version INTEGER,like_plan_id TEXT);
CREATE TABLE likes(track_id TEXT,user_uid TEXT,created_at INTEGER,PRIMARY KEY(track_id,user_uid));
CREATE TABLE explore_like_cutover_control_174(id INTEGER PRIMARY KEY,phase TEXT);
INSERT INTO explore_like_cutover_control_174 VALUES(1,'open');'''
GUARD='''CREATE TRIGGER like_identity_update_guard BEFORE UPDATE ON track_stats WHEN
 (NEW.like_count IS NOT OLD.like_count OR NEW.like_version IS NOT OLD.like_version OR NEW.like_plan_id IS NOT OLD.like_plan_id)
 AND NOT COALESCE((NEW.like_count IS NOT OLD.like_count AND typeof(NEW.like_count)='integer' AND NEW.like_count>=0
 AND typeof(NEW.like_version)='integer' AND NEW.like_version BETWEEN 1 AND 9007199254740991
 AND ((OLD.like_version IS NULL AND OLD.like_plan_id IS NULL AND NEW.like_version=1) OR (typeof(OLD.like_version)='integer' AND OLD.like_version>=1 AND NEW.like_version=OLD.like_version+1))
 AND typeof(NEW.like_plan_id)='text' AND length(NEW.like_plan_id)=64 AND NEW.like_plan_id NOT GLOB '*[^0-9a-f]*' AND NEW.like_plan_id IS NOT OLD.like_plan_id),0)
 BEGIN SELECT RAISE(ABORT,'LIKE_IDENTITY_REQUIRED'); END;'''
# Exact archived 084/174 relation and stats SQL (blob58f80b1d).
REL='''INSERT OR IGNORE INTO likes (track_id, user_uid, created_at)
 SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM explore_like_cutover_control_174 WHERE id = 1 AND phase = 'open')'''
STATS='''INSERT INTO track_stats(track_id, like_count, comment_count, play_count, updated_at)
 SELECT ?, ?, 0, 0, ? WHERE changes() = 1
 ON CONFLICT(track_id) DO UPDATE SET like_count = MAX(0, track_stats.like_count + ?), updated_at = excluded.updated_at'''
def init(version=10,guard=True):
 db=sqlite3.connect(':memory:'); db.executescript(SCHEMA); db.execute('INSERT INTO track_stats VALUES(\'t\',2,7,9,100,?,?)',(version,D if version is not None else None)); db.commit()
 if guard: db.executescript(GUARD)
 return db
def state(db): return db.execute('SELECT like_count,comment_count,play_count,updated_at,like_version,like_plan_id FROM track_stats WHERE track_id=\'t\'').fetchone()
def reject(db,sql,args=(),code='LIKE_IDENTITY_REQUIRED'):
 before=state(db)
 try: db.execute(sql,args)
 except sqlite3.IntegrityError as e: assert code in str(e),str(e)
 else: raise AssertionError('unexpected acceptance')
 assert state(db)==before

db=init(); before=state(db)
try:
 with db:
  db.execute(REL,('t','u',110)); db.execute(STATS,('t',1,110,1))
except sqlite3.IntegrityError as e: assert 'LIKE_IDENTITY_REQUIRED' in str(e)
else: raise AssertionError('legacy relation accepted')
assert state(db)==before and db.execute('SELECT count(*) FROM likes').fetchone()[0]==0
print('EXACT_174_LEGACY_ATOMIC_ROLLBACK_PASS')
db.execute('UPDATE track_stats SET comment_count=8,play_count=10,updated_at=120'); assert state(db)==(2,8,10,120,10,D)
print('NON_LIKE_STATS_WRITE_COMPATIBLE_PASS')
# Exact feasibility UPDATE from a3d6e15a.
UPDATE='UPDATE track_stats SET like_count=?, like_version=like_version+1, like_plan_id=?, updated_at=MAX(COALESCE(updated_at,0)+1,?) WHERE track_id=? AND like_version=? AND like_count=? AND like_plan_id=? AND like_count<>? RETURNING track_id,like_count,like_version,like_plan_id'
args=(3,E,130,'t',10,2,D,3)
assert db.execute(UPDATE,args).fetchone()==('t',3,11,E)
assert db.execute(UPDATE,args).fetchone() is None
assert state(db)==(3,8,10,130,11,E)
print('EXACT_EXISTING_CANDIDATE_UPDATE_AND_RETRY_PASS')
reject(db,'UPDATE track_stats SET like_count=2'); reject(db,'UPDATE track_stats SET like_version=12'); reject(db,'UPDATE track_stats SET like_count=2,like_version=12,like_plan_id=NULL'); print('UNVERSIONED_OR_INVALID_IDENTITY_MUTATION_BLOCKED_PASS')
# No count changes merely to initialize metadata.
db=init(None); reject(db,'UPDATE track_stats SET like_version=1,like_plan_id=?',(D,)); reject(db,'UPDATE track_stats SET like_count=3');
assert db.execute('UPDATE track_stats SET like_count=3,like_version=1,like_plan_id=? WHERE track_id=\'t\' AND like_version IS NULL AND like_plan_id IS NULL AND like_count=2 RETURNING like_version',(E,)).fetchone()==(1,)
print('LAZY_FIRST_REAL_CHANGE_FEASIBILITY_PASS')
# Update trigger alone does not cover REPLACE or deletion/recreation.
db=init(); db.execute('PRAGMA recursive_triggers=OFF'); db.execute('INSERT OR REPLACE INTO track_stats(track_id,like_count,comment_count,play_count,updated_at) VALUES(\'t\',0,7,9,140)'); assert state(db)==(0,7,9,140,None,None)
print('UPDATE_GUARD_REPLACE_BYPASS_COUNTEREXAMPLE')
# A strict insert/delete fence closes this hole but also interferes with current
# INSERT ... ON CONFLICT DO UPDATE publication/comment/stats patterns.
FENCE='''CREATE TRIGGER like_identity_insert_guard BEFORE INSERT ON track_stats WHEN EXISTS(SELECT 1 FROM track_stats WHERE track_id=NEW.track_id AND like_version IS NOT NULL) BEGIN SELECT RAISE(ABORT,'LIKE_ROW_RECREATE_HOLD'); END;
CREATE TRIGGER like_identity_delete_guard BEFORE DELETE ON track_stats WHEN OLD.like_version IS NOT NULL BEGIN SELECT RAISE(ABORT,'LIKE_ROW_RECREATE_HOLD'); END;'''
db=init(); db.executescript(FENCE); reject(db,"INSERT OR REPLACE INTO track_stats(track_id,like_count,comment_count,play_count,updated_at) VALUES('t',0,7,9,140)",code='LIKE_ROW_RECREATE_HOLD'); reject(db,"DELETE FROM track_stats WHERE track_id='t'",code='LIKE_ROW_RECREATE_HOLD'); print('STRICT_RECREATE_FENCE_BLOCKS_RESET_PASS')
reject(db,"INSERT INTO track_stats(track_id,like_count,comment_count,play_count,updated_at) VALUES('t',0,8,0,140) ON CONFLICT(track_id) DO UPDATE SET comment_count=excluded.comment_count,updated_at=excluded.updated_at",code='LIKE_ROW_RECREATE_HOLD'); print('STRICT_INSERT_FENCE_BLOCKS_VALID_COMMENT_UPSERT_COUNTEREXAMPLE')
# A legacy count write split into separate transactions can strand membership.
db=init(); db.execute(REL,('t','u',110)); db.commit();
try: db.execute(STATS,('t',1,110,1))
except sqlite3.IntegrityError: pass
assert db.execute('SELECT count(*) FROM likes').fetchone()[0]==1 and state(db)[0]==2
print('NONATOMIC_LEGACY_MEMBERSHIP_REMAINS_COUNTEREXAMPLE')
print('SQLite',sqlite3.sqlite_version,'; local isolated logical changes only, no live D1 billing or schema')
