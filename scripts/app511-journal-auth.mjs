// APP511 uses a separate short-lived installation token, not the Hosting key.
// No token minting, network calls, or journal writes in this module.
const need=(ok,why)=>{if(!ok)throw Error('APP511_JOURNAL_AUTH_HOLD_'+why);};
export function journalGitEnvironment511({fixture=false,token,network=false,env=process.env}={}){
 const {APP511_JOURNAL_APP_TOKEN:unused,...base}=env;
 const result={...base,GIT_TERMINAL_PROMPT:'0'};
 if(!network)return result;
 if(fixture){need(token===undefined,'FIXTURE_TOKEN');return result;}
 need(typeof token==='string'&&token.length>20&&!/\s/.test(token),'TOKEN_REQUIRED');
 // Same URL-scoped extraheader strategy as APP738. Never put the token
 // in argv, a remote URL, git config on disk, or the returned error text.
 return {...result,GIT_CONFIG_COUNT:'4',
  GIT_CONFIG_KEY_0:'http.https://github.com/.extraheader',GIT_CONFIG_VALUE_0:'',
  GIT_CONFIG_KEY_1:'http.https://github.com/.extraheader',
  GIT_CONFIG_VALUE_1:'AUTHORIZATION: basic '+Buffer.from('x-access-token:'+token).toString('base64'),
  GIT_CONFIG_KEY_2:'http.followRedirects',GIT_CONFIG_VALUE_2:'false',
  GIT_CONFIG_KEY_3:'credential.helper',GIT_CONFIG_VALUE_3:''};
}
