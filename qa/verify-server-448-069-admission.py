# Isolated feasibility: historical 416 signed handoff SQL, hypothetical epoch.
# Not a migration, live adapter, or permission to change client/Functions.
import hashlib, json, sqlite3
H=lambda s: hashlib.sha256(s.encode()).hexdigest()
# Existing archived handoff eb834e965a4abab18742ba734dd64a8c28a16889.
# New cursor predicate checks every row in the sealed claim, BEFORE claiming
# account version. Existing queue statements still use exact claim token.
CURSOR='''INSERT INTO explore_like_private_acceptance_416(user_uid,version,digest,accepted_at,claim_token)
SELECT :uid,:version,:digest,:sealed,:token WHERE NOT EXISTS (
 SELECT 1 FROM json_each(:rows) j LEFT JOIN track_stats s ON s.track_id=json_extract(j.value,'$.trackId')
 WHERE NOT COALESCE(typeof(json_extract(j.value,'$.incarnation'))='text'
 AND length(json_extract(j.value,'$.incarnation'))=64
 AND json_extract(j.value,'$.incarnation') NOT GLOB '*[^0-9a-f]*'
 AND s.like_incarnation=json_extract(j.value,'$.incarnation'),0)
) ON CONFLICT(user_uid) DO UPDATE SET version=excluded.version,digest=excluded.digest,accepted_at=excluded.accepted_at,claim_token=excluded.claim_token
WHERE excluded.version>explore_like_private_acceptance_416.version RETURNING version'''
QUEUE='''INSERT OR IGNORE INTO explore_like_batches_069(batch_id,user_uid,created_at,mutation_count,mutations_json)
SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM explore_like_private_acceptance_416 WHERE user_uid=? AND version=? AND digest=? AND claim_token=?)'''
def setup(n=51):
 d=sqlite3.connect(':memory:');d.executescript('''CREATE TABLE track_stats(track_id TEXT PRIMARY KEY,like_incarnation TEXT);
 CREATE TABLE explore_like_private_acceptance_416(user_uid TEXT PRIMARY KEY,version INTEGER,digest TEXT,accepted_at INTEGER,claim_token TEXT);
 CREATE TABLE explore_like_batches_069(batch_id TEXT PRIMARY KEY,user_uid TEXT,created_at INTEGER,mutation_count INTEGER,mutations_json TEXT);''')
 rows=[dict(trackId='t'+str(i),liked=True,operationId='op'+str(i),mutationAt=100,incarnation=H('epoch'+str(i))) for i in range(n)]
 d.executemany('INSERT INTO track_stats VALUES(?,?)',[(r['trackId'],r['incarnation']) for r in rows]);d.commit();return d,rows

def admit(d,rows,version,nonce,fail=False):
 # Assumes exact server-validated, HMAC-authenticated claim before this SQL.
 # The fixture deliberately accepts missing epoch into the gate to test HOLD.
 assert 0<len(rows)<=256 and len({r['trackId'] for r in rows})==len(rows)
 raw=json.dumps(rows,separators=(',',':'));digest=H(raw+str(version));args=dict(uid='u',version=version,digest=digest,sealed=200,token=nonce,rows=raw)
 before=d.total_changes;d.execute('BEGIN')
 with d:
  claimed=d.execute(CURSOR,args).fetchone();writes=[]
  for offset in range(0,len(rows),50):
   chunk=rows[offset:offset+50];data=json.dumps(chunk,separators=(',',':'));bid=H(str(version)+str(offset)+data)
   writes.append(d.execute(QUEUE,(bid,'u',200,len(chunk),data,'u',version,digest,nonce)).rowcount)
   if fail:raise RuntimeError('injected after first chunk')
  if claimed is not None:
   assert all(w==1 for w in writes);status='ACCEPTED'
  else:
   assert not any(writes); prior=d.execute('SELECT version,digest FROM explore_like_private_acceptance_416 WHERE user_uid=?',('u',)).fetchone()
   # Exact accepted retry is historical receipt only. No canonical settled ACK.
   status='ACCEPTED_RETRY_ONLY' if prior==(version,digest) else 'HOLD'
 return status,d.total_changes-before

def counts(d):return tuple(d.execute('SELECT count(*) FROM '+t).fetchone()[0] for t in ['explore_like_private_acceptance_416','explore_like_batches_069'])

d,rows=setup();bad=[dict(r) for r in rows];bad[-1].pop('incarnation');assert admit(d,bad,1,'a')==('HOLD',0);assert counts(d)==(0,0)
print('UNKNOWN_LAST_CHUNK_NO_CURSOR_ADVANCE_W0_PASS')
assert admit(d,rows,1,'b')==('ACCEPTED',3);assert counts(d)==(1,2);assert admit(d,rows,1,'c')==('ACCEPTED_RETRY_ONLY',0)
print('EXACT_51_ROWS_TWO_CHUNKS_AND_DUPLICATE_W0_PASS')
# Same accepted claim retry after incarnation changes remains a receipt of past
# admission only, not evidence of current membership or public projection.
d.execute("UPDATE track_stats SET like_incarnation=? WHERE track_id='t50'",(H('new'),));d.commit()
assert admit(d,rows,1,'d')==('ACCEPTED_RETRY_ONLY',0)
assert admit(d,rows,2,'e')==('HOLD',0);assert d.execute('SELECT version FROM explore_like_private_acceptance_416').fetchone()==(1,);assert counts(d)==(1,2)
print('RECREATED_TRACK_NEW_SEAL_HOLD_OLD_RECEIPT_NOT_SETTLEMENT_PASS')
# A correctly bound fresh seal can advance after a rejected version.
fresh=[dict(r) for r in rows];fresh[-1]['incarnation']=H('new');assert admit(d,fresh,2,'f')==('ACCEPTED',3)
print('HELD_VERSION_CAN_LATER_ACCEPT_EXACT_FRESH_SEAL_PASS')
d,rows=setup()
try:admit(d,rows,1,'x',True)
except RuntimeError:pass
else:raise AssertionError('expected failure')
assert counts(d)==(0,0);assert admit(d,rows,1,'y')==('ACCEPTED',3)
print('CURSOR_AND_QUEUE_ROLLBACK_TOGETHER_PASS')
print('SQLite',sqlite3.sqlite_version,'; model only, extra eligibility reads and actual provider cost unverified')
