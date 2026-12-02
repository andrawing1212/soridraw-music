#!/usr/bin/env python3
"""APP1526: one existing Functions v2 source update, using its deployed ZIP.
No IAM, env, secrets, runtime, trigger, function creation or user-data changes.
The only write mask is buildConfig.source. A changed/unknown baseline stops.
"""
import hashlib, json, os, subprocess, sys, time, tempfile, zipfile
from pathlib import Path, PurePosixPath
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from urllib.parse import urlparse

PROJECT = 'soridraw-app-866a5'
PARENT = 'projects/'+PROJECT+'/locations/asia-northeast3'
NAME = 'publicationRelease431Candidate'
FULL = PARENT+'/functions/'+NAME
ROOT = 'https://cloudfunctions.googleapis.com/v2/'
ENDPOINT = 'https://asia-northeast3-'+PROJECT+'.cloudfunctions.net/'+NAME
MODULES = ['lib/explorePublicationRelease431.js','lib/explorePublicationReleaseEndpoint431.js']
SECRET = 'SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET'
PRODUCT = '4032e48fa7f1bdb2669f946c410cc8d440af5841'
MAIN = os.environ.get('GITHUB_WORKFLOW_SHA','')

def sha(data): return hashlib.sha256(data).hexdigest()

def read_archive(path):
    with zipfile.ZipFile(path) as z:
        names=[n for n in z.namelist() if not n.endswith('/')]
        assert len(names)==len(set(names)) and len(names)<=50, 'ZIP_INVENTORY_DRIFT'
        assert all(not n.startswith('/') and '\\' not in n and '..' not in PurePosixPath(n).parts for n in names)
        assert sum(x.file_size for x in z.infolist())<=8*1024*1024
        assert set(MODULES+['lib/index.js','package.json','package-lock.json']) <= set(names)
        files={n:z.read(n) for n in names}
    pkg=json.loads(files['package.json'])
    assert pkg['main']=='lib/index.js'
    assert set(pkg['dependencies'])=={'firebase-admin','firebase-functions'}
    assert not pkg.get('scripts'), 'UNEXPECTED_BUILD_HOOK'
    index=files['lib/index.js'].decode()
    assert 'exports.publicationRelease431Candidate' in index and 'exports.publicationRelease431Test=' not in index and 'exports.publicationRelease431Production=' not in index
    return files

def module_bytes(directory):
    return {n:(Path(directory)/n).read_bytes() for n in MODULES}

def prepare(archive,dest,before,after):
    files=read_archive(archive)
    old=module_bytes(before); new=module_bytes(after)
    assert all(old[n]!=new[n] for n in MODULES)
    current={n:files[n] for n in MODULES}
    if current==new:return False
    assert current==old,'DEPLOYED_TWO_MODULE_BYTES_NOT_EXACT_431_BASELINE'
    with zipfile.ZipFile(archive) as z, zipfile.ZipFile(dest,'w',zipfile.ZIP_DEFLATED) as out:
        for info in z.infolist():
            out.writestr(info,new.get(info.filename,z.read(info.filename)))
    expected={**files,**new}
    assert read_archive(dest)==expected,'PACKAGE_UNRELATED_BYTES_CHANGED'
    assert {k for k in files if files[k]!=expected[k]}==set(MODULES)
    return True

def selftest(before,after):
    with tempfile.TemporaryDirectory() as d:
        p=Path(d); original=p/'old.zip'; candidate=p/'new.zip'
        files={**module_bytes(before),'package.json':b'{"main":"lib/index.js","dependencies":{"firebase-admin":"12.0.0","firebase-functions":"4.5.0"}}','package-lock.json':b'{}','lib/index.js':b'exports.publicationRelease431Candidate = require("./explorePublicationReleaseEndpoint431").publicationRelease431Candidate;'}
        with zipfile.ZipFile(original,'w') as z:
            for n,data in files.items():z.writestr(n,data)
        assert prepare(original,candidate,before,after)
        assert not prepare(candidate,p/'unused.zip',before,after)
        assert read_archive(candidate)['package-lock.json']==files['package-lock.json']
        with zipfile.ZipFile(p/'drift.zip','w') as z:
            for n,data in files.items():z.writestr(n,b'drift' if n==MODULES[0] else data)
        try:prepare(p/'drift.zip',p/'unused.zip',before,after)
        except AssertionError as e:assert str(e)=='DEPLOYED_TWO_MODULE_BYTES_NOT_EXACT_431_BASELINE'
        else:raise AssertionError('DRIFT_ACCEPTED')
    print('APP1526_FUNCTION_TWO_MODULE_PACKAGE_EXACT_DRIFT_NOOP=PASS',flush=True)

def apply(before,after):
    assert os.environ.get('GITHUB_ACTIONS')=='true'
    assert os.environ.get('GITHUB_EVENT_NAME')=='workflow_dispatch'
    assert os.environ.get('GITHUB_RUN_ATTEMPT')=='1'
    assert os.environ.get('GITHUB_REPOSITORY_ID')=='1188157610'
    assert os.environ.get('GITHUB_REPOSITORY_OWNER_ID')=='268937716'
    assert os.environ.get('GITHUB_ACTOR_ID')=='268937716'
    assert os.environ.get('GITHUB_REF')=='refs/heads/main'
    assert os.environ.get('GITHUB_SHA')==MAIN
    assert os.environ.get('APP1526_APPROVAL')=='APPLY_CURATED_1526_RUNTIME_ONLY'
    def refs():
        for branch,expected in [('main',MAIN),('preview',PRODUCT)]:
            actual=subprocess.check_output(['gh','api','repos/andrawing1212/soridraw-music/git/ref/heads/'+branch,'--jq','.object.sha'],text=True,timeout=30).strip()
            assert actual==expected,'REF_DRIFT_'+branch
    refs()
    token=subprocess.check_output(['gcloud','auth','print-access-token'],text=True,timeout=30).strip()
    def api(method,path,body=None):
        assert (method,path) in [('GET',FULL),('GET',FULL+':getIamPolicy'),('POST',PARENT+'/functions:generateUploadUrl'),('PATCH',FULL+'?updateMask=buildConfig.source')] or (method=='GET' and path.startswith(PARENT+'/operations/'))
        data=None if body is None else json.dumps(body).encode()
        req=Request(ROOT+path,data=data,method=method,headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'})
        try:
            with urlopen(req,timeout=90) as res:return json.load(res)
        except HTTPError as e:raise RuntimeError('FUNCTION_'+method+'_HTTP_'+str(e.code)) from None
    def inspect(f):
        assert f.get('name')==FULL and f.get('state')=='ACTIVE' and f.get('environment')=='GEN_2'
        assert not f.get('eventTrigger')
        b=f['buildConfig']; s=f['serviceConfig']
        assert b['entryPoint']==NAME and b['runtime']=='nodejs22'
        assert s.get('uri') and s.get('serviceAccountEmail') and s.get('allTrafficOnLatestRevision') is True
        assert any(x.get('secret')==SECRET or x.get('secret','').endswith('/'+SECRET) for x in s.get('secretEnvironmentVariables',[]))
        source=b.get('sourceProvenance',{}).get('resolvedStorageSource') or b['source']['storageSource']
        assert source.get('bucket') and source.get('object') and str(source.get('generation','')).isdigit(),'IMMUTABLE_LIVE_SOURCE_UNAVAILABLE'
        return source
    def download(source,path):
        uri='gs://'+source['bucket']+'/'+source['object']+'#'+str(source['generation'])
        subprocess.run(['gcloud','storage','cp',uri,str(path),'--quiet'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=90)
    def policy(f):
        b=f['buildConfig']; s=f['serviceConfig']
        return ({k:v for k,v in b.items() if k not in ['source','sourceProvenance','build']},
                {k:v for k,v in s.items() if k not in ['revision']},f.get('labels'),f.get('eventTrigger'),f.get('environment'))
    def negative_probe(header,expected):
        req=Request(ENDPOINT,data=b'{}',method='POST',headers={'Content-Type':'application/json',header:'0'*64})
        try:
            with urlopen(req,timeout=30) as res:raise RuntimeError('UNSIGNED_REQUEST_ACCEPTED')
        except HTTPError as e:
            assert e.code==403,'FUNCTION_UNAUTHENTICATED_HTTP_'+str(e.code)
            body=json.load(e);assert body.get('error',{}).get('code')==expected,'FUNCTION_SIGNATURE_PATH_NOT_ACTIVE'
    with tempfile.TemporaryDirectory(prefix='soridraw1526-') as temp:
        temp=Path(temp);old_zip=temp/'before.zip';new_zip=temp/'candidate.zip';deployed=temp/'after.zip'
        old=api('GET',FULL);source=inspect(old);iam=api('GET',FULL+':getIamPolicy')
        download(source,old_zip)
        change=prepare(old_zip,new_zip,before,after)
        expected=read_archive(new_zip if change else old_zip)
        print('APP1526_FUNCTION_LIVE_BASELINE='+json.dumps({'updateTime':old['updateTime'],'sourceSha256':sha(old_zip.read_bytes()),'change':change}),flush=True)
        if change:
            refs()
            assert api('GET',FULL)['updateTime']==old['updateTime'],'CONCURRENT_FUNCTION_UPDATE'
            uploaded=api('POST',PARENT+'/functions:generateUploadUrl',{})
            url=uploaded['uploadUrl'];u=urlparse(url)
            assert u.scheme=='https' and u.hostname=='storage.googleapis.com' and not u.username and not u.password
            req=Request(url,data=new_zip.read_bytes(),method='PUT',headers={'Content-Type':'application/zip'})
            with urlopen(req,timeout=120) as res:assert res.status in (200,201)
            refs()
            assert api('GET',FULL)['updateTime']==old['updateTime'],'CONCURRENT_FUNCTION_UPDATE'
            op=api('PATCH',FULL+'?updateMask=buildConfig.source',{'name':FULL,'buildConfig':{'source':{'storageSource':uploaded['storageSource']}}})
            print('APP1526_FUNCTION_SOURCE_ONLY_UPDATE_ACCEPTED',flush=True)
            deadline=time.monotonic()+900
            while not op.get('done'):
                assert time.monotonic()<deadline,'FUNCTION_OPERATION_UNCERTAIN_STOP'
                time.sleep(10);op=api('GET',op['name'])
            assert not op.get('error'),'FUNCTION_UPDATE_FAILED_STOP'
        live=api('GET',FULL);live_source=inspect(live)
        assert policy(old)==policy(live),'FUNCTION_NON_SOURCE_POLICY_DRIFT'
        assert api('GET',FULL+':getIamPolicy')==iam,'FUNCTION_IAM_DRIFT'
        download(live_source,deployed)
        assert read_archive(deployed)==expected,'FUNCTION_DEPLOYED_ARCHIVE_MISMATCH'
        negative_probe('X-Soridraw-431-Publication-Signature','431_PUBLICATION_RELEASE_BAD_SIGNATURE')
        negative_probe('X-Soridraw-Curated-Revision-Signature','431_CURATED_BAD_SIGNATURE')
        refs()
        print('APP1526_FUNCTION_EXACT_SOURCE_ONLY_AND_LIVE_SIGNATURE_REJECTION=PASS',flush=True)

if __name__=='__main__':
    mode,before,after=sys.argv[1:]
    if mode=='--self-test':selftest(before,after)
    else:
        assert mode=='--apply'
        apply(before,after)
