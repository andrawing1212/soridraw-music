const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../..');
const target = path.join(root,'functions/src/musicNoteGenreGeneratedP0');
fs.mkdirSync(path.join(target,'lib'),{recursive:true});
const constants = fs.readFileSync(path.join(root,'src/constants.ts'),'utf8');
// Remove only the two unused type imports flagged by Functions noUnusedLocals.
// Preserve every runtime metadata value and lookup table verbatim.
for (const name of ['InstrumentSoundCycle','InstrumentSoundItem']) {
  if (!constants.includes('  '+name+',')) throw Error('GENRE_IMPORT_ANCHOR_MISSING:'+name);
}
fs.writeFileSync(path.join(target,'constants.ts'),constants.replace(/^  (?:InstrumentSoundCycle|InstrumentSoundItem),\r?\n/gm,''));
fs.copyFileSync(path.join(root,'src/types.ts'),path.join(target,'types.ts'));
fs.copyFileSync(path.join(root,'src/lib/recentUnconfirmedRecovery436.ts'),path.join(target,'lib/recentUnconfirmedRecovery436.ts'));
