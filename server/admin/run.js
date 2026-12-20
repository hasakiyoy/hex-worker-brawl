// Optional trusted-machine entry. The unmodified "npm run cloud" exposes no admin routes.
import { readFileSync } from 'node:fs';
import { listenAdmin } from './listener.js';
const path = process.env.HEX_ADMIN_KEY_FILE;
if (!path) throw Error('Specify a private HEX_ADMIN_KEY_FILE outside the web root');
const key = readFileSync(path, 'utf8').trim();
if (!/^[a-f0-9]{64}$/.test(key))
  throw Error('Expected a private 32-byte random key encoded as lowercase hex');
const { liveRooms } = await import('../app.js');
listenAdmin({ file: process.env.HEX_DB || 'matches.sqlite', liveRooms, key });
