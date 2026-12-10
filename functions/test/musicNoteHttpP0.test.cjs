const assert=require('node:assert/strict');
const {test}=require('node:test');
const {EventEmitter}=require('node:events');
const {getResolvedGenre}=require('../lib/musicNoteResolvedGenreP0.js');
const {GENRES,GENRE_HIERARCHY}=require('../lib/musicNoteGenreMetadataP0.js');
const {createMusicNotePrivateLyricHttpP0}=require('../lib/musicNotePrivateLyricHttpP0.js');
test('existing metadata and resolver preserve genre IDs',()=>{
 for(const g of GENRES) if(g.id && g.label) assert.equal(typeof getResolvedGenre({genre:g.id}),'string');
 for(const group of GENRE_HIERARCHY) for(const main of group.children) for(const sub of main.children||[]) assert.equal(getResolvedGenre({subGenre:sub.id}),getResolvedGenre({subGenre:sub.label}));
 assert.equal(getResolvedGenre({}),'Song');
 assert.equal(getResolvedGenre({genre:'__custom_genre__:Dream%20Folk'}),'Dream Folk');
});
test('disabled HTTP handler does not invoke admission or admin SDK',async()=>{
 const handler=createMusicNotePrivateLyricHttpP0({enabled:false,getResolvedGenre,admission:async()=>{throw Error('unexpected admission')}});
 const reply=Object.assign(new EventEmitter(),{headers:{},statusCode:0,set(k,v){this.headers[k]=v;return this},status(n){this.statusCode=n;return this},json(x){this.body=x;this.emit('finish');return this}});
 await handler({method:'POST',headers:{}},reply);
 assert.equal(reply.statusCode,503);assert.equal(reply.body.code,'FENCE_UNAVAILABLE');
});
