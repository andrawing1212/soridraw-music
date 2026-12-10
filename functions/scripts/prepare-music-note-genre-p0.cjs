const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../..');
const target = path.join(root,'functions/src/musicNoteGenreGeneratedP0');
fs.mkdirSync(target,{recursive:true});
for(const name of ['constants.ts','types.ts']) fs.copyFileSync(path.join(root,'src',name),path.join(target,name));
