import React from 'react';
import {createRoot} from 'react-dom/client';
import {useMediaQuery,getMediaQueryMatch} from '../src/lib/mediaQueryStore';
const root=createRoot(document.getElementById('root')!);
function Probe(){return React.createElement('span',{'data-match':String(useMediaQuery('(min-width: 1081px)'))});}
Object.assign(window,{fixture:{read:getMediaQueryMatch,mount:(count:number)=>root.render(React.createElement(React.Fragment,null,...Array.from({length:count},(_,i)=>React.createElement(Probe,{key:i}))))}});
