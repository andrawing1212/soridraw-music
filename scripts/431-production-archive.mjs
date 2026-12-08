// Deterministic ZIP of the five previously reviewed staging files.
import {createHash} from 'node:crypto';
import {lstatSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {crc32} from 'node:zlib';

export const source = '971b666f078a310b79971da518b18a4fde4d26af';
export const target = 'publicationRelease431Production';
export const serviceAccount = '91309780603-compute@developer.gserviceaccount.com';
export const archivePin = JSON.parse(readFileSync(new URL('./431-production-archive-pin.json', import.meta.url)));
export const artifactFiles = [
  'lib/explorePublicationRelease431.js',
  'lib/explorePublicationReleaseEndpoint431.js',
  'lib/index.js',
  'package-lock.json',
  'package.json',
];
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function packArtifact(stage) {
  const manifest = JSON.parse(readFileSync(resolve(stage, 'PREPARATION.json'), 'utf8'));
  if (manifest.source !== source || manifest.target !== target ||
      manifest.runtimeServiceAccount !== serviceAccount || manifest.secretVersion !== '1' ||
      manifest.releaseAllowed !== false || manifest.approval !== null ||
      manifest.compiledArtifactProvenanceVerified !== true ||
      JSON.stringify(Object.keys(manifest.files).sort()) !== JSON.stringify(artifactFiles)) {
    throw Error('Invalid 431 staging manifest');
  }
  const local = [];
  const central = [];
  const hashes = {};
  let offset = 0;
  let centralSize = 0;
  for (const file of artifactFiles) {
    const path = resolve(stage, file);
    if (!lstatSync(path).isFile()) throw Error('Expected regular file: ' + file);
    const bytes = readFileSync(path);
    const name = Buffer.from(file);
    const hash = sha256(bytes);
    if (manifest.files[file] !== hash) throw Error('Staged bytes changed: ' + file);
    hashes[file] = hash;
    const checksum = crc32(bytes);

    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x21, 12); // DOS date: 1980-01-01
    header.writeUInt32LE(checksum, 14);
    header.writeUInt32LE(bytes.length, 18);
    header.writeUInt32LE(bytes.length, 22);
    header.writeUInt16LE(name.length, 26);
    local.push(header, name, bytes);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x21, 14);
    entry.writeUInt32LE(checksum, 16);
    entry.writeUInt32LE(bytes.length, 20);
    entry.writeUInt32LE(bytes.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, name);
    centralSize += entry.length + name.length;
    offset += header.length + name.length + bytes.length;
  }

  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(artifactFiles.length, 8);
  end.writeUInt16LE(artifactFiles.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  const bytes = Buffer.concat([...local, ...central, end]);
  return {bytes, pin: {source, files: hashes, size: bytes.length, sha256: sha256(bytes)}};
}

export function pinnedArchive(stage) {
  const {bytes, pin} = packArtifact(stage);
  if (pin.sha256 !== archivePin.sha256 || pin.source !== archivePin.source ||
      pin.size !== archivePin.size || artifactFiles.some(file => pin.files[file] !== archivePin.files[file])) {
    throw Error('431 archive differs from the checked-in pin');
  }
  return bytes;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [stage, output, ...extra] = process.argv.slice(2);
  if (!stage || !output || extra.length) throw Error('Usage: node scripts/431-production-archive.mjs STAGE OUTPUT.zip');
  const bytes = pinnedArchive(stage);
  writeFileSync(output, bytes, {flag: 'wx'});
  console.log('431_ARCHIVE_PIN_PASS ' + archivePin.sha256);
}
