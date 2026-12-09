import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

// Source-derived, zero-network / zero-production-write counterexample.
// A green test means the race was REPRODUCED, NOT that private writes are safe.
const file=(path)=>readFileSync(new URL('../'+path, import.meta.url),'utf8').replace(/\r\n/g,'\n');
const transpile=(code)=>ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;

test('unfenced D1 publication between Worker GET and Firestore transaction is reproducible', async ()=>{
  const page=file('src/pages/FavoritesPage.tsx');
  const app=file('src/App.tsx');
  const gateStart=page.indexOf('  const requireCurrentPrivateLyric=async');
  const gateEnd=page.indexOf('\n  };',gateStart);
  assert.ok(gateStart>=0&&gateEnd>gateStart,'exact candidate private guard present');
  const guardCode=page.slice(gateStart,gateEnd+'\n  };'.length);

  // Extract the exact current App.tsx canonical lyric write callback, not a fabricated replacement.
  const begin=app.indexOf('      const writeFavorite = lyricExpectedFingerprint !== undefined');
  const end=app.indexOf('      try {\n      await runV1MutationBoundary',begin);
  assert.ok(begin>=0&&end>begin,'actual canonical lyric transaction callback present');
  const writerCode=app.slice(begin,end);

  let publication='private';
  const canonical={uid:'owner',lyrics:{korean:'Original'},appliedKeywords:{},updatedAtMs:2};
  let getCount=0,transactionCount=0,writeCount=0;
  const gateExports={};
  runInNewContext(transpile(guardCode+'\nexports.guard=requireCurrentPrivateLyric;'),{
    exports:gateExports,user:{uid:'owner'},auth:{currentUser:{uid:'owner'}},
    getExploreMusicNotePublicationStateForSettlement:async()=>{
      getCount++;
      return publication==='private'
        ?{status:'private',registered:false}
        :{status:'public',registered:true};
    },Error
  });
  await gateExports.guard('owner','note-id');
  assert.equal(getCount,1);
  assert.equal(publication,'private');

  // Another device publishes to D1 after the valid preflight, before the Firestore transaction.
  publication='public';
  const writerExports={};
  const writerContext={
    exports:writerExports,id:'note-id',favoriteUpdatedAtMs:Date.now(),lyricExpectedFingerprint:'unchanged-fingerprint',favoriteRef:{id:'note-id'},
    db:{},user:{uid:'owner'},auth:{currentUser:{uid:'owner'}},canonicalWriteDefinitelyRejected:false,
    isFavoriteSoftRemoved:()=>false,
    musicNoteLyricFingerprint:()=> 'unchanged-fingerprint',
    sanitizeForFirestore:(obj)=>obj,
    buildFavoriteSearchTokens:()=>[],
    updates:{lyrics:{korean:'New generated lyrics'},appliedKeywords:{}},
    sanitizedUpdates:{lyrics:{korean:'New generated lyrics'},appliedKeywords:{}},
    syncItem:{},
    runTransaction:async(_db,fn)=>{
      transactionCount++;
      const tx={
        get:async()=>({exists:()=>true,data:()=>({...canonical})}),
        update:(_ref,patch)=>{
          writeCount++;
          Object.assign(canonical,patch);
        }
      };
      return fn(tx);
    },
    updateDoc:async()=>{throw Error('unexpected unguarded updateDoc');},
    Date,Math,Object,Error
  };
  runInNewContext(transpile(writerCode+'\nexports.writeFavorite=writeFavorite;'),writerContext);
  await writerExports.writeFavorite();
  assert.equal(transactionCount,1);
  assert.equal(writeCount,1);
  assert.equal(publication,'public');
  assert.equal(canonical.lyrics.korean,'New generated lyrics');
  // This explicitly proves the two existing guards are NOT an atomic cross-store publication fence.
  console.log('REPRODUCED_UNFENCED_CROSS_STORE_RACE=YES; RELEASE_HOLD_REQUIRED=YES');
});
