// LOCAL only. node --import tsx test/sunoLocal516.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
import {defaultMini,dragMini,footerViewportOcclusion,studioRailDockBounds} from '../src/components/explore/sunoLayout.ts';
import {sunoTarget} from '../src/lib/exploreSunoPlayback.ts';
import {evaluateFeatureAccess,parseFeatureFlagPayload} from '../src/lib/featureAccess.ts';
import {FEATURE_DEFINITIONS} from '../src/constants/featureRegistry.ts';
for (const w of [320,390,820,1099,1100,1440]) {
  assert.equal(defaultMini(w,'/explore'),false);
  for (const path of ['/studio','/favorites','/library']) assert.equal(defaultMini(w,path),false);
}
for (const [old,x,y,want] of [[false,0,30,true],[true,2,-35,false],[true,10,24,true],[false,50,28,false],[true,0,-15,true]]) assert.equal(dragMini(old,x,y),want);
const css=readFileSync('src/components/explore/exploreSunoPlayer.css','utf8');
assert(css.includes('filter:grayscale(1)'));
assert(!css.includes('data-thumb'));
assert.match(css,/data-mini="true"/);
assert.match(css,/height:50px/);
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
console.log('PASS unchanged layout utilities and isolated Note access candidate');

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
const measureCode=dockCode.slice(dockCode.indexOf('    function measure()'),dockCode.indexOf('    // Measure the unshifted anchor'));
const measure=new Function('nodes','dock','document','pathname','innerWidth','innerHeight','studioRailDockBounds','window','navigator',transformSync(measureCode,{loader:'ts'}).code+';function setRailClosed(v){dock.closed=v} measure()');
const element=(left,right,hidden=false)=>({
  style:{setProperty(k,v){this[k]=v},removeProperty(k){delete this[k]}},querySelector:()=>null,closest:()=>null,
  getAttribute:()=>String(hidden),toggleAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},
  getBoundingClientRect:()=>({left,right,width:right-left,top:60,bottom:800,height:100})
});
for(const width of [320,390,820,1100,1440]){
  for(const folded of [true,false]){
    const split=width>=1100 && !folded;
    const pane=element(split?width/2:0,width,folded);
    const builder=element(0,split?width/2:width);
    const bar=element(12,split?width/2-10:width-12),toggle=element(12,56);
    const doc={documentElement:{clientWidth:width-10,getAttribute:()=> 'studio-black'},body:element(0,width)};
    const dock=element(0,width);
    const rail=width>=1100 ? element(width-10-292,width-10) : null;
    const nodes=[rail,pane,null,builder,null,bar,toggle];
    measure(nodes,dock,doc,'/studio',width,800,studioRailDockBounds,{matchMedia:()=>({matches:false})},{userAgent:'Desktop',platform:'Win32',maxTouchPoints:0});
    if(width>=1100){
      assert.equal(dock['data-suno-rail'],true);
      assert.equal(dock.style['--pane-left'],width-10-292+6+'px');
      assert.equal(dock.style['--rail-card-width'],'280px');
      assert.equal(dock.closed,false);
      for(const control of [bar,toggle])assert(!control['data-suno-lift']);
    } else {
      for(const control of [bar,toggle])assert.equal(control['data-suno-lift'],!split);
    }
    if(width>=1100){
      measure(nodes,dock,doc,'/studio',width,800,studioRailDockBounds,{matchMedia:()=>({matches:true})},{userAgent:'Android Tablet',platform:'Linux',maxTouchPoints:5});
      assert.equal(dock['data-suno-rail'],false);
    }
    measure(nodes,dock,doc,'/explore',width,800,studioRailDockBounds,{matchMedia:()=>({matches:false})},{userAgent:'Desktop',platform:'Win32',maxTouchPoints:0});
    assert.equal(dock['data-suno-rail'],false);
    assert.equal(bar['data-suno-lift'],false);

  }
}
assert(css.includes('[data-suno-lift]') && css.includes('translate:0 calc(-1 * var(--suno-space)) !important'));
console.log('PASS selected cover and action overlap model');

// Geometry-only regression: fixed dock does not follow the document footer.
// Test start, intermediate crossing, fully behind dock and document end.
for (const width of [320,360,390,820,1100,1440]) {
  for (const height of [48,100,140]) {
    for (const inset of [0,88,148]) {
      const bottom=800-inset, top=bottom-height;
      const dock={left:0,right:width,top,bottom};
      for (const [ft,fb,expected] of [
        [bottom+500,bottom+610,110],
        [top-60,top+50,50],
        [top+10,top+120,110],
        [top-110,top,0],
        [top-180,top-70,0],
      ]) {
        const footer={left:0,right:width,top:ft,bottom:fb};
        assert.equal(footerViewportOcclusion(footer,dock),expected);
      }
      assert.equal(footerViewportOcclusion({left:width,right:width+100,top,bottom},dock),0);
    }
  }
}
assert.match(css,/padding-bottom: var\(--suno-space\) !important/);
assert.match(css,/clip-path: inset\(0 0 var\(--suno-footer-clip, 0px\) 0\)/);
assert(!/scrollTo\(|scrollIntoView\(/.test(dockCode));
assert.match(dockCode,/removeProperty\('--suno-footer-clip'\)/);
console.log('PASS footer viewport boundary geometry, dynamic reserve and cleanup model');

// Pure rail geometry only: 292px open rail -> 280px outer card -> 272px iframe;
// collapsed 64px existing rail can contain an explicitly minimized 48px tile.
for(const viewport of [1100,1440,1600,1920]){
 const open=studioRailDockBounds({left:viewport-292,right:viewport,top:58,bottom:800},viewport,800);
 assert.deepEqual(open,{left:viewport-286,right:6,bottom:6,width:280,thumbOnly:false});
 assert.equal(open.width-8,272);
 const tile=studioRailDockBounds({left:viewport-64,right:viewport,top:58,bottom:800},viewport,800);
 assert.deepEqual(tile,{left:viewport-56,right:8,bottom:6,width:48,thumbOnly:true});
}
assert.match(css,/border-radius:10px/);
assert(css.includes('--soridraw-studio-right-rail-width:292px'));
assert(!/rail-collapse-toggle\s*\{[^}]*display:\s*none/.test(css));
assert(!css.includes('188px'));
assert(css.includes('width:272px') && css.includes('width:min(100%,300px)'));
assert(!dockCode.includes('localStorage'));
assert(css.includes('data-requires-rail="true"'));
assert(css.includes('right:auto; width:var(--rail-card-width,280px)'));
assert(css.includes('max-height:min(92dvh,100%)'));
assert(css.includes('width:44px; height:44px'));
assert.match(css,/suno-dock:not\(\[data-suno-rail\]\)/);
console.log('PASS desktop right-rail card/tile geometry and central reserve isolation model');
