/**
 * Downloads the official Unicode data files into .unicode/ (not committed).
 *   node scripts/fetch-unicode.mjs           files the tables are built from
 *   node scripts/fetch-unicode.mjs --tests   the bidi conformance files
 */
import { existsSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { DATA_FOLDER, UNICODE_VERSION } from './unicode-version.mjs';

const TABLE_FILES = [
  'UnicodeData.txt',
  'BidiMirroring.txt',
  'BidiBrackets.txt',
  'extracted/DerivedBidiClass.txt',
  'extracted/DerivedJoiningType.txt',
];
const TEST_FILES = ['BidiTest.txt', 'BidiCharacterTest.txt'];

await mkdir(DATA_FOLDER, { recursive: true });
for (const file of process.argv.includes('--tests') ? TEST_FILES : TABLE_FILES) {
  const target = new URL(file.split('/').at(-1), DATA_FOLDER);
  if (existsSync(target)) continue;
  const url = `https://www.unicode.org/Public/${UNICODE_VERSION}/ucd/${file}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  const partial = new URL(`${target.href}.part`);
  await writeFile(partial, new Uint8Array(await response.arrayBuffer()));
  await rename(partial, target);
  console.log(`fetched ${file}`);
}
