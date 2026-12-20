import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { mkdirSync, lstatSync, existsSync } from 'node:fs';
import { listenAdmin } from './listener.js';
if (process.env.NODE_ENV === 'production' || process.env.HEX_ORIGIN || process.env.HEX_DB)
  throw Error('Local preview only. Do not specify a live database or origin.');
const folder = join(process.cwd(), '.ops-preview');
mkdirSync(folder, { recursive: true, mode: 0o700 });
const file = join(folder, 'test.sqlite');
if (
  !lstatSync(folder).isDirectory() ||
  (existsSync(file) && (!lstatSync(file).isFile() || lstatSync(file).nlink !== 1))
)
  throw Error('Use a dedicated local test directory');
process.env.HEX_DB = file;
process.env.HEX_PORT ??= '0';
const { liveRooms, gamePort } = await import('../app.js');
const key = randomBytes(32).toString('hex');
listenAdmin({ file, liveRooms, key }).once('listening', () => {
  console.log('GAME http://127.0.0.1:' + gamePort() + '/');
});
console.log('KEY ' + key);
