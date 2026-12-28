// LOCAL only. node --import tsx test/sunoLocal516.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
import {defaultMini,dragMini} from '../src/components/explore/sunoLayout.ts';
import {sunoTarget} from '../src/lib/exploreSunoPlayback.ts';
import {evaluateFeatureAccess,parseFeatureFlagPayload} from '../src/lib/featureAccess.ts';
import {FEATURE_DEFINITIONS} from '../src/constants/featureRegistry.ts';
for (const w of [320,390,820,1099,1100,1440]) {
  assert.equal(defaultMini(w,'/explore'),false);
  for (const path of ['/studio','/favorites','/library']) assert.equal(defaultMini(w,path),w>=1100);
}
for (const [old,x,y,want] of [[false,0,30,true],[true,2,-35,false],[true,10,24,true],[false,50,28,false],[true,0,-15,true]]) assert.equal(dragMini(old,x,y),want);
const css=readFileSync('src/components/explore/exploreSunoPlayer.css','utf8');
assert(css.includes('@container (width < 526px)') && css.includes('max-width:364px'));
for (let w=288;w<=1500;w++){
  const frame=(w<526?Math.min(w,364):w)-48;
  assert(frame>=240 && (frame<=316 || frame>=478));
}
const file=readFileSync('src/pages/FavoritesPage.tsx','utf8');
const body=file.slice(file.indexOf('  const canPlayNote ='),file.indexOf('  const openNoteLink ='));
assert(body.includes('notePlaybackAccess.allowed'));
const key='explore.sunoEmbedPlayback';
const registry=FEATURE_DEFINITIONS.map(e=>e.key===key?{...e,parent:'page.musicNote'}:e);
const url='https://suno.com/s/example';
function allowed(mode,admin=false,owner='me',shared=false,old=false,loading=false,link=url) {
  const user={uid:'me',authReady:true,signedIn:true,isAdminVerified:admin};
  const snapshot=parseFeatureFlagPayload(JSON.stringify({v:1,rev:1,flags:{[key]:mode}}));
  const access=evaluateFeatureAccess({key,user,snapshot,parentAllowed:true,registry});
  const code=transformSync(old?body:body.replace('verifiedNoteAdmin && ',''),{loader:'ts'}).code;
  const check=new Function('verifiedNoteAdmin','notePlaybackAccess','user','shouldHideSunoUrlControls','getFavoriteDocumentId','sunoTarget','getFavoriteSunoLinks',code+';return canPlayNote');
  return check(admin,{...access,loading},user,()=>shared,()=> 'song',sunoTarget,()=>[{url}])({ownerUid:owner},link);
}
if(body.includes('verifiedNoteAdmin'))assert.equal(allowed('public',false,'me',false,true),false);
assert.equal(allowed('public'),true);
assert.equal(allowed('member'),true);
assert.equal(allowed('admin'),false);
assert.equal(allowed('admin',true),true);
assert.equal(allowed('off',true),false);
assert.equal(allowed('public',false,'other'),false);
assert.equal(allowed('public',true,'me',true),false);
assert.equal(allowed('public',true,'me',false,false,true),false);
assert.equal(allowed('public',true,'me',false,false,false,'https://suno.com/s/other'),false);
console.log('PASS defaults, gestures, width model, isolated Note access candidate');

// Exercise the actual Note launcher and positioning function with synthetic rectangles.
assert(!body.includes('verifiedNoteAdmin'));
const launchCode=file.slice(file.indexOf('  const openNoteLink ='),file.indexOf('  const openFavoriteSunoUrl ='));
const launch=new Function('user','canPlayNote','getFavoriteSunoLinks','startSession','getFavoriteDocumentId','getCombinedFavoriteTitle',
  transformSync(launchCode,{loader:'ts'}).code+';return openNoteLink');
let active;
const open=launch({uid:'me'},()=>true,()=>[{url:'first',coverUrl:'one'},{url,coverUrl:'two'},{url:'empty'}],s=>active=s,()=> 'id',()=> 'title');
open({},url,false); assert.equal(active.coverUrl,'two');
open({},'empty',true); assert.equal(active.coverUrl,undefined);
const dockCode=readFileSync('src/components/explore/SunoDock.tsx','utf8');
const measureCode=dockCode.slice(dockCode.indexOf('    function measure()'),dockCode.indexOf('    const size ='));
const measure=new Function('nodes','dock','document','pathname','mini','innerWidth',transformSync(measureCode,{loader:'ts'}).code+';measure()');
const element=(left,right,hidden=false)=>({
  style:{setProperty(k,v){this[k]=v}},querySelector:()=>null,closest:()=>null,
  getAttribute:()=>String(hidden),toggleAttribute(k,v){this[k]=v},
  getBoundingClientRect:()=>({left,right,width:right-left,top:60})
});
for(const width of [320,390,820,1100,1440]){
  for(const folded of [true,false]){
    const split=width>=1100 && !folded;
    const pane=element(split?width/2:0,width,folded);
    const builder=element(0,split?width/2:width);
    const bar=element(12,split?width/2-10:width-12),toggle=element(12,56);
    const doc={documentElement:{clientWidth:width-10},body:element(0,width)};
    const dock=element(0,width);
    const nodes=[null,pane,null,builder,null,bar,toggle];
    measure(nodes,dock,doc,'/studio',false,width);
    for(const control of [bar,toggle])assert.equal(control['data-suno-lift'],!split);
    measure(nodes,dock,doc,'/explore',false,width);
    assert.equal(bar['data-suno-lift'],false);
    if(width>=1100){
      nodes[0]=element(width-302,width-10);
      // Stable 10px gutter with overflow:hidden leaves clientWidth unchanged in Studio.
      const fixedWidth=width-10;
      for(const path of ['/studio','/favorites']){
        doc.documentElement.clientWidth=path==='/studio'?width:fixedWidth;
        measure(nodes,dock,doc,path,true,width);
        assert.equal(bar['data-suno-lift'],false);
        assert.equal(dock['data-thumb'],true);
        const left=parseFloat(dock.style['--pane-left']);
        const legacy=fixedWidth-left-parseFloat(dock.style['--pane-right']);
        assert.equal(legacy,path==='/studio'?38:48);
        const rule=css.match(/\.suno-dock\[data-thumb\]\s*\{([^}]+)\}/)[1];
        const box=/right:\s*auto/.test(rule)?Number(rule.match(/width:\s*(\d+)px/)[1]):legacy;
        assert.equal(box,48);
        assert.equal(left+box/2,width-156);
        assert(left+box<=fixedWidth);
      }
    }
  }
}
assert(css.includes('[data-suno-lift]') && css.includes('translate:0 calc(-1 * var(--suno-space)) !important'));
console.log('PASS selected cover, action overlap model, rail width with scrollbar');
