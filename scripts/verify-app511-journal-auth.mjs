// P1 regression. No actual credentials, network or remote journal mutation.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {devNull,tmpdir} from 'node:os';
import {join} from 'node:path';
import {journalGitEnvironment511} from './app511-journal-auth.mjs';
const repo='https://github.com/andrawing1212/soridraw-music';
const token='synthetic-installation-token-only';
const header='AUTHORIZATION: basic '+Buffer.from('x-access-token:'+token).toString('base64');
const hostile={...process.env,GIT_CONFIG_PARAMETERS:"'http.extraheader=ATTACK' 'http.followRedirects=true'",GIT_CONFIG_COUNT:'99',GIT_CONFIG_KEY_98:'http.extraheader',GIT_CONFIG_VALUE_98:'ATTACK',GIT_TRACE:'1',GIT_TRACE_CURL:'1',GIT_TRACE_PACKET:'1',GIT_TRACE2_EVENT:'/tmp/trace',GIT_TRACE_REDACT:'0',GIT_CURL_VERBOSE:'1',GIT_ASKPASS:'hostile',GIT_CONFIG_SYSTEM:'/tmp/hostile',GIT_CONFIG_GLOBAL:'/tmp/hostile',GIT_DIR:'/tmp/hostile',GIT_EXEC_PATH:'/tmp/hostile',HTTP_PROXY:'http://invalid',HTTPS_PROXY:'http://invalid',ALL_PROXY:'http://invalid',APP511_JOURNAL_APP_TOKEN:'inherited-secret',APP511_JOURNAL_APP_PRIVATE_KEY:'inherited-key',LD_PRELOAD:'/tmp/hostile'};
const removed=['GIT_CONFIG_PARAMETERS','GIT_CONFIG_KEY_98','GIT_CONFIG_VALUE_98','GIT_TRACE','GIT_TRACE_CURL','GIT_TRACE_PACKET','GIT_TRACE2_EVENT','GIT_TRACE_REDACT','GIT_CURL_VERBOSE','GIT_ASKPASS','GIT_CONFIG_SYSTEM','GIT_DIR','GIT_EXEC_PATH','HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','APP511_JOURNAL_APP_TOKEN','APP511_JOURNAL_APP_PRIVATE_KEY','LD_PRELOAD'];
for(const opts of [{network:false},{network:true,fixture:true},{network:true,token}]){
 const result=journalGitEnvironment511({...opts,env:hostile});
 for(const key of removed)assert(!Object.hasOwn(result,key),key);
 assert.equal(result.GIT_CONFIG_GLOBAL,process.platform==='win32'?'NUL':devNull);
 assert.equal(result.GIT_CONFIG_NOSYSTEM,'1');
 assert.equal(result.GIT_TERMINAL_PROMPT,'0');
}
const auth=journalGitEnvironment511({network:true,token,env:hostile});
assert.equal(auth.GIT_CONFIG_COUNT,'12');
assert.equal(journalGitEnvironment511({network:false,env:hostile}).GIT_CONFIG_COUNT,'0');
assert.throws(()=>journalGitEnvironment511({network:true,env:hostile}),/TOKEN_REQUIRED/);
assert.throws(()=>journalGitEnvironment511({network:true,fixture:true,token,env:hostile}),/FIXTURE_TOKEN/);
const configRoot=mkdtempSync(join(tmpdir(),'app511-git-auth-p1-'));
const configGit=(env,...args)=>execFileSync('git',args,{cwd:configRoot,env,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
try{
 const local=journalGitEnvironment511({env:hostile});
 configGit(local,'init','--quiet');
 configGit(local,'config','http.https://github.com/.extraheader','AUTHORIZATION: basic wrong');
 for(const url of [repo,repo+'.git',repo+'/info/refs',repo+'.git/info/refs']){
  assert.equal(configGit(auth,'config','--get-urlmatch','http.extraheader',url),header);
  assert.equal(configGit(auth,'config','--get-urlmatch','http.followRedirects',url),'false');
 }
 for(const url of ['https://github.com/andrawing1212/other','https://github.com/andrawing1212/soridraw-music-other','https://github.com/other/soridraw-music','https://example.invalid/andrawing1212/soridraw-music']){
  assert.equal(configGit(auth,'config','--get-urlmatch','http.extraheader',url),'');
 }
}finally{rmSync(configRoot,{recursive:true,force:true});}
console.log('APP511_JOURNAL_AUTH_P1_ENV_AND_REPO_SCOPE=PASS; SYNTHETIC_ONLY; NETWORK=0');
// Exercise the affected journal constructor and subprocess path locally.
const {createWorkerJournal511}=await import('./app511-worker-journal.mjs');
const root=mkdtempSync(join(tmpdir(),'app511-auth-fixture-'));
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
try{
 const remote=join(root,'remote.git'),cwd=join(root,'client');
 git(root,'init','--bare',remote);git(root,'clone',remote,cwd);
 const sourceSha='1'.repeat(40),planDigest='2'.repeat(64);
 const tree=git(cwd,'mktree');
 const genesisSha=git(cwd,'-c','user.name=fixture','-c','user.email=fixture@invalid.local','commit-tree',tree,'-m',JSON.stringify({schema:511,kind:'worker-transition-journal',sourceSha,planDigest,state:null}));
 git(cwd,'push','origin',genesisSha+':refs/heads/journal/app511-worker-transition');
 const base={cwd,sourceSha,planDigest,genesisSha};
 assert.throws(()=>createWorkerJournal511({...base,fixtureOrigin:remote,pushToken:token}),/FIXTURE_TOKEN/);
 const local=createWorkerJournal511({...base,fixtureOrigin:remote});
 const attempt='12345678-1234-4234-8234-123456789abc';
 assert.equal(await local.readJournal(attempt),null);
 const state={attempt,planDigest,revision:0,phase:'OFF',status:'PENDING_APPROVAL',pending:null,everOnIntent:false,fenceId:null};
 assert.equal(await local.compareAndSwapJournal(attempt,null,state),true);
 assert.deepEqual(await createWorkerJournal511({...base,fixtureOrigin:remote}).readJournal(attempt),state);
 assert.equal(await local.compareAndSwapJournal(attempt,null,state),false);
 git(cwd,'remote','set-url','origin','https://github.com/andrawing1212/soridraw-music');
 // Constructor only: no real network, token mint or credential use.
 assert.throws(()=>createWorkerJournal511(base),/TOKEN_REQUIRED/);
 assert.throws(()=>createWorkerJournal511({...base,pushToken:'short'}),/TOKEN_REQUIRED/);
}finally{rmSync(root,{recursive:true,force:true});}
console.log('APP511_JOURNAL_AUTH_WIRED_CONSTRUCTOR_AND_LOCAL_CAS=PASS; NO_LIVE_AUTH; CLOUD_WRITES=0');
