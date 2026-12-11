"""Synthetic SQLite-only regression. No credentials, network or shared DB.
Based on active schema #48744396031/#48744616281 and source #48745188367.
Reject index-removal shortcuts; never equate SQLite changes with D1 billing.
"""
import sqlite3, json

TABLE='soridraw_notification_inbox_001'
EDGE='explore_follow_overrides_348'
EXPIRY='idx_soridraw_notification_expiry_002'
REVERSE='idx_explore_follow_overrides_348_reverse'
HOUR=3600000
NOW=1800000000000
BUCKET=2*HOUR
SCHEMA=f'''
CREATE TABLE public_profiles(uid TEXT PRIMARY KEY,nickname TEXT,is_public INTEGER);
CREATE TABLE follows(follower_uid TEXT NOT NULL,following_uid TEXT NOT NULL,PRIMARY KEY(follower_uid,following_uid)) WITHOUT ROWID;
CREATE TABLE {EDGE}(follower_uid TEXT NOT NULL, following_uid TEXT NOT NULL, following INTEGER NOT NULL CHECK(following IN(0,1)),baseline_following INTEGER NOT NULL CHECK(baseline_following IN(0,1)),updated_at INTEGER NOT NULL,mutation_id TEXT NOT NULL,PRIMARY KEY(follower_uid,following_uid),CHECK(follower_uid<>following_uid)) WITHOUT ROWID;
CREATE INDEX {REVERSE} ON {EDGE}(following_uid,follower_uid);
CREATE TABLE soridraw_notification_activation_002(id INTEGER PRIMARY KEY,enabled INTEGER);
INSERT INTO soridraw_notification_activation_002 VALUES(1,1);
CREATE TABLE {TABLE}(receiver_uid TEXT NOT NULL,bucket_ms INTEGER NOT NULL,category TEXT NOT NULL CHECK(category IN('like','follow')),actor_uid TEXT NOT NULL,subject_id TEXT NOT NULL,actor_name TEXT NOT NULL,subject_title TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL,PRIMARY KEY(receiver_uid,bucket_ms,category,actor_uid,subject_id),CHECK(receiver_uid<>actor_uid)) WITHOUT ROWID;
CREATE INDEX {EXPIRY} ON {TABLE}(created_at);
INSERT INTO public_profiles VALUES('a','A',1),('b','B',1),('c','C',0),('d','D',1);
'''
BODY=f'''INSERT OR IGNORE INTO {TABLE}(receiver_uid,bucket_ms,category,actor_uid,subject_id,actor_name,subject_title,created_at)
SELECT NEW.following_uid,(NEW.updated_at/7200000)*7200000,'follow',NEW.follower_uid,NEW.following_uid,COALESCE(NULLIF(actor.nickname,''),'사용자'),'',NEW.updated_at
FROM public_profiles AS target LEFT JOIN public_profiles AS actor ON actor.uid=NEW.follower_uid
WHERE target.uid=NEW.following_uid AND target.is_public=1 AND NEW.following_uid<>NEW.follower_uid
AND NOT EXISTS(SELECT 1 FROM {TABLE} WHERE receiver_uid=NEW.following_uid AND bucket_ms=(NEW.updated_at/7200000)*7200000 AND category='follow' AND actor_uid=NEW.follower_uid AND subject_id=NEW.following_uid);'''
TRIGGERS='\n'.join(f'''CREATE TRIGGER soridraw_notification_follow_overlay_{kind}_002 AFTER {event} ON {EDGE}
WHEN {cond} AND (SELECT enabled FROM soridraw_notification_activation_002 WHERE id=1)=1 BEGIN {BODY} END;''' for kind,event,cond in [('insert','INSERT','NEW.following=1 AND NEW.baseline_following=0'),('update','UPDATE OF following','OLD.following=0 AND NEW.following=1')])
UPSERT=f'''WITH baseline(following) AS (SELECT EXISTS(SELECT 1 FROM follows WHERE follower_uid=? AND following_uid=?))
INSERT INTO {EDGE}(follower_uid,following_uid,following,baseline_following,updated_at,mutation_id)
SELECT ?,?,?,baseline.following,?,? FROM baseline WHERE baseline.following<>? OR EXISTS(SELECT 1 FROM {EDGE} WHERE follower_uid=? AND following_uid=?)
ON CONFLICT(follower_uid,following_uid) DO UPDATE SET following=excluded.following,updated_at=excluded.updated_at,mutation_id=excluded.mutation_id
WHERE {EDGE}.updated_at<excluded.updated_at AND {EDGE}.following<>excluded.following RETURNING 1 AS relation_changed'''
INBOX=f'SELECT category,actor_uid,subject_id,actor_name,subject_title,created_at FROM {TABLE} WHERE receiver_uid=? AND bucket_ms>=? AND created_at>=? ORDER BY bucket_ms DESC LIMIT ?'
EXPIRY_SELECT=f'SELECT receiver_uid,bucket_ms,category,actor_uid,subject_id FROM {TABLE} WHERE created_at<? ORDER BY created_at ASC LIMIT ?'
CLEANUP=f'DELETE FROM {TABLE} WHERE (receiver_uid,bucket_ms,category,actor_uid,subject_id) IN ({EXPIRY_SELECT})'
REVERSE_SELECT=f'SELECT follower_uid FROM {EDGE} WHERE following_uid=?'

def db(variant='baseline'):
    con=sqlite3.connect(':memory:')
    con.executescript(SCHEMA+TRIGGERS)
    if variant=='drop-expiry': con.execute(f'DROP INDEX {EXPIRY}')
    if variant=='drop-reverse': con.execute(f'DROP INDEX {REVERSE}')
    if variant=='partial-expiry':
        con.execute(f'DROP INDEX {EXPIRY}')
        con.execute(f"CREATE INDEX {EXPIRY} ON {TABLE}(created_at) WHERE category='like'")
    return con

def mutate(con,a,b,desired,at):
    before=con.total_changes
    rows=con.execute(UPSERT,(a,b,a,b,desired,at,f'op-{at}',desired,a,b)).fetchall()
    return len(rows),con.total_changes-before

def count(con):return con.execute(f'SELECT COUNT(*) FROM {TABLE}').fetchone()[0]
def plan(con,sql,params):return [x[3] for x in con.execute('EXPLAIN QUERY PLAN '+sql,params)]
def inspect(variant):
    con=db(variant)
    t=(NOW//BUCKET)*BUCKET+1000
    assert mutate(con,'a','b',1,t)==(1,2) and count(con)==1
    assert mutate(con,'a','b',0,t+1)==(1,1) and count(con)==1
    assert mutate(con,'a','b',1,t+2)==(1,1) and count(con)==1 # same bucket dedupe
    assert mutate(con,'a','b',0,t+3)==(1,1)
    assert mutate(con,'a','b',1,t+BUCKET)==(1,2) and count(con)==2
    assert mutate(con,'a','b',0,t+4)==(0,0) and count(con)==2 # stale fence
    assert mutate(con,'a','b',1,t+BUCKET+1)==(0,0) and count(con)==2
    assert mutate(con,'a','c',1,t+BUCKET+2)==(1,1) and count(con)==2 # private target
    assert len(con.execute(INBOX,('b',0,0,30)).fetchall())==2
    assert not con.execute(INBOX,('d',0,0,30)).fetchall()
    # Keep same age and exact timestamp semantics: delete just one oldest row.
    expiry_plan=plan(con,EXPIRY_SELECT,(t+BUCKET,200))
    inbox_plan=plan(con,INBOX,('b',0,0,30))
    reverse_plan=plan(con,REVERSE_SELECT,('b',))
    # Explicit scheduler index existence check, as in APP013.
    expiry_exists=con.execute('SELECT 1 FROM sqlite_schema WHERE type=\'index\' AND name=?',(EXPIRY,)).fetchone() is not None
    # Count a known structural lower bound, not provider metering. New edge insert
    # writes its row + reverse index; notice insert writes row + expiry index if applicable.
    first_min=2+int(variant!='drop-reverse')+int(variant not in ('drop-expiry','partial-expiry'))
    refollow_min=2+int(variant not in ('drop-expiry','partial-expiry'))
    con.execute(CLEANUP,(t+BUCKET,1))
    assert count(con)==1 and con.execute(f'SELECT created_at FROM {TABLE}').fetchone()[0]==t+BUCKET
    out={'variant':variant,'functional_fixture':'PASS','first_follow_structural_writes':first_min,'refollow_new_bucket_structural_writes':refollow_min,'scheduler_index_present':expiry_exists,'expiry_plan':expiry_plan,'inbox_plan':inbox_plan,'reverse_plan':reverse_plan,'billing':'NOT_MEASURED'}
    con.close();return out

if __name__=='__main__':
    rows=[inspect(x) for x in ('baseline','drop-expiry','partial-expiry','drop-reverse')]
    for row in rows:print(json.dumps(row,ensure_ascii=False))
    assert rows[0]['first_follow_structural_writes']==4 and rows[0]['refollow_new_bucket_structural_writes']==3
    assert not rows[1]['scheduler_index_present'] and any('SCAN' in x for x in rows[1]['expiry_plan'])
    assert rows[2]['scheduler_index_present'] and any('SCAN' in x for x in rows[2]['expiry_plan'])
    assert any('SCAN' in x for x in rows[3]['reverse_plan'])
    assert all(row['first_follow_structural_writes']>2 for row in rows)
    print('SHORTCUTS_REJECTED: no tested minimal index change meets all first-follow W2 and retention/reverse-index gates; SQLite only, not D1 billing')
