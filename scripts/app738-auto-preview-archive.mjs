// Verify the original GitHub ZIP, not a re-zipped or extracted directory.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const MAX_ZIP=260*1024*1024,MAX_RAW=240*1024*1024;
const fail=x=>{throw Error('APP738_AUTO_PREVIEW_HOLD_'+x);};
function pinValid(pin){
 if(!Number.isSafeInteger(pin?.id)||pin.id<1||
    typeof pin.digest!=='string'||!/^sha256:[a-f0-9]{64}$/.test(pin.digest)||
    !Number.isSafeInteger(pin.size)||pin.size<1||pin.size>MAX_ZIP)fail('ARCHIVE_PIN_INVALID');
}
export function verifyArchiveBytes(pin,bytes){
 pinValid(pin);
 if(!Buffer.isBuffer(bytes)||bytes.length!==pin.size||
    'sha256:'+createHash('sha256').update(bytes).digest('hex')!==pin.digest)fail('ARCHIVE_DIGEST_MISMATCH');
 return bytes;
}
export async function downloadVerifiedArchive({pin,token,send=fetch}){
 pinValid(pin);
 if(typeof token!=='string'||!token)fail('ARCHIVE_TOKEN_REQUIRED');
 const response=await send('https://api.github.com/repos/andrawing1212/soridraw-music/actions/artifacts/'+pin.id+'/zip',{
  headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Cache-Control':'no-cache'},
  redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(30000)});
 if(response.status!==302)fail('ARCHIVE_REDIRECT');
 let url;try{url=new URL(response.headers.get('location'));}catch{fail('ARCHIVE_LOCATION');}
 if(url.protocol!=='https:'||url.username||url.password)fail('ARCHIVE_LOCATION');
 // The signed download URL is obtained from the authenticated GitHub API.
 // Never forward the GitHub token to storage or follow further redirects.
 const zip=await send(url.href,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(120000)});
 if(zip.status!==200||!zip.body)fail('ARCHIVE_HTTP');
 const reader=zip.body.getReader();const chunks=[];let size=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;if(size>pin.size||size>MAX_ZIP){await reader.cancel();fail('ARCHIVE_SIZE');}
   chunks.push(Buffer.from(value));
  }
 }finally{reader.releaseLock();}
 return verifyArchiveBytes(pin,Buffer.concat(chunks,size));
}
export function extractVerifiedBundle(pin,bytes){
 verifyArchiveBytes(pin,bytes);
 // No filesystem extraction; only one exact entry, bounded decompression.
 const script=[
  'import io,sys,zipfile,stat',
  'with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as z:',
  '    entries=z.infolist()',
  '    if len(entries)!=1: raise ValueError("entry count")',
  '    f=entries[0]',
  '    if f.filename!="preview-bundle.json" or f.is_dir() or stat.S_ISLNK(f.external_attr >> 16) or not 0<f.file_size<=240*1024*1024: raise ValueError("entry scope")',
  '    with z.open(f) as stream: data=stream.read(240*1024*1024+1)',
  '    if len(data)!=f.file_size: raise ValueError("entry size")',
  '    sys.stdout.buffer.write(data)'
 ].join('\n');
 try{return new TextDecoder('utf-8',{fatal:true}).decode(execFileSync('python3',['-I','-c',script],{
  input:bytes,timeout:30000,maxBuffer:MAX_RAW,stdio:['pipe','pipe','pipe']}));}
 catch{fail('ARCHIVE_ENTRY_INVALID');}
}
