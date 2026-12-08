// APP511 uses a separate short-lived installation token, not the Hosting key.
// No token minting, network calls, or journal writes in this module.
import {devNull} from 'node:os';
const need=(ok,why)=>{if(!ok)throw Error('APP511_JOURNAL_AUTH_HOLD_'+why);};
const safeEnv=['PATH','Path','PATHEXT','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','LANG','LC_ALL','LC_CTYPE'];
const repo='https://github.com/andrawing1212/soridraw-music';
export function journalGitEnvironment511({fixture=false,token,network=false,env=process.env}={}){
 // Never inherit Git command config, credential, tracing, proxy, or secret variables.
 // Disable system/global Git config; the caller's checked local repo is still trusted.
 const result={};
 for(const key of safeEnv)if(typeof env[key]==='string')result[key]=env[key];
 Object.assign(result,{GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':devNull,GIT_CONFIG_COUNT:'0'});
 if(!network)return result;
 if(fixture){need(token===undefined,'FIXTURE_TOKEN');return result;}
 need(typeof token==='string'&&token.length>20&&!/\s/.test(token),'TOKEN_REQUIRED');
 const header='AUTHORIZATION: basic '+Buffer.from('x-access-token:'+token).toString('base64');
 // Clear inherited local checkout headers before setting only this repository's
 // two allowed URL forms. Never put the token in argv or on disk.
 const config=[['http.extraheader',''],['http.https://github.com/.extraheader',''],['http.followRedirects','false'],['credential.helper','']];
 for(const url of [repo,repo+'.git'])config.push(['http.'+url+'.extraheader',''],['http.'+url+'.extraheader',header],['http.'+url+'.followRedirects','false'],['credential.'+url+'.helper','']);
 result.GIT_CONFIG_COUNT=String(config.length);
 config.forEach(([key,value],i)=>{result['GIT_CONFIG_KEY_'+i]=key;result['GIT_CONFIG_VALUE_'+i]=value;});
 return result;
}
