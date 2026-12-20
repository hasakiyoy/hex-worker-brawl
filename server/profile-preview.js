import { readFile } from 'node:fs/promises';
if (process.env.NODE_ENV === 'production' || process.env.HEX_ORIGIN || process.env.HEX_DB)
  throw Error('Local preview only. Unset HEX_DB and HEX_ORIGIN.');
const html = await readFile(new URL('../dist-profile-test/index.html', import.meta.url), 'utf8').catch(
  () => '',
);
if (!html.includes('name="profile-test"'))
  throw Error('Missing preview. Run npm run build:profiles first.');
process.env.NODE_ENV = 'test';
process.env.HEX_TEST_LOGIN = '1';
process.env.HEX_DB = process.env.HEX_PREVIEW_DB || 'profile-preview.sqlite';
await import('./app.js');
