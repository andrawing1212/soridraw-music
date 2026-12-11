# Isolated SQL model only: actual creation/queue authority is not established.
import sqlite3, hashlib
H=lambda x:hashlib.sha256(x.encode()).hexdigest()
d=sqlite3.connect(':memory:');d.executescript('''PRAGMA foreign_keys=ON;
CREATE TABLE tracks(id TEXT PRIMARY KEY,owner_uid TEXT,is_public INTEGER,updated_at INTEGER);
CREATE TABLE track_stats(track_id TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,like_count INTEGER,comment_count INTEGER,play_count INTEGER,updated_at INTEGER,like_incarnation TEXT,like_version INTEGER,like_plan_id TEXT);
CREATE TABLE pending(batch_id TEXT PRIMARY KEY,track_id TEXT,incarnation TEXT,desired INTEGER);''')
# Historical 013 stats INSERT ... ON CONFLICT DO NOTHING, extended with epoch on
# actual insertion only. A 016 tracks-only path needs separate coverage.
CREATE='INSERT INTO track_stats(track_id,like_count,comment_count,play_count,updated_at,like_incarnation) VALUES(?,0,0,0,?,?) ON CONFLICT(track_id) DO NOTHING'
def create(epoch):
 with d:
  d.execute("INSERT INTO tracks VALUES('t','o',1,100) ON CONFLICT(id) DO NOTHING")
  d.execute(CREATE,('t',100,epoch))
def admit(batch,epoch):
 # Only prevalidated trusted request incarnation; never stamp an old ID-only
 # request with the current epoch. One existing queue insert, no separate write.
 with d:
  return d.execute('''INSERT INTO pending(batch_id,track_id,incarnation,desired)
  SELECT ?,'t',like_incarnation,1 FROM track_stats WHERE track_id='t' AND like_incarnation=? AND like_incarnation IS NOT NULL ON CONFLICT(batch_id) DO NOTHING''',(batch,epoch)).rowcount
old,new=H('old'),H('new');create(old)
d.execute("UPDATE track_stats SET like_count=3,comment_count=7,play_count=9,like_version=1,like_plan_id=?",(H('settled'),));d.commit();before=d.total_changes;create(new);assert d.total_changes==before
assert d.execute('SELECT like_incarnation,like_count,comment_count,play_count FROM track_stats').fetchone()==(old,3,7,9)
print('IDEMPOTENT_CREATION_PRESERVES_EXISTING_EPOCH_AND_COUNTS_PASS')
assert admit('a',old)==1;assert admit('a',old)==0
with d:d.execute("DELETE FROM tracks WHERE id='t'")
create(new);assert admit('stale',old)==0;assert admit('legacy',None)==0;assert admit('fresh',new)==1
assert d.execute('SELECT batch_id,incarnation FROM pending ORDER BY batch_id').fetchall()==[('a',old),('fresh',new)]
print('RECREATE_STALE_AND_ID_ONLY_ADMISSION_W0_FRESH_W1_PASS')
# Blindly deriving epoch at processing/admission from a legacy request with only
# a trackId would be observationally identical to a fresh ID-only request.
assert d.execute("SELECT like_incarnation FROM track_stats WHERE track_id='t'").fetchone()==(new,)
print('ID_ONLY_REQUEST_ORIGIN_UNRESOLVABLE_WITH_CURRENT_ROW_COUNTEREXAMPLE')
print('SQLite',sqlite3.sqlite_version,'; synthetic trusted epoch source only; no live schema or billing')
