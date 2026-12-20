// Make a separate, consistent snapshot without renaming a live database or WAL.
import { existsSync } from 'node:fs';
import { DatabaseSync } from './storage.js';
process.umask(0o077);
const [, , source, destination] = process.argv;
if (!destination || !existsSync(source) || existsSync(destination))
  throw Error('Provide an existing source database and a new destination filename.');
const db = new DatabaseSync(source);
try {
  db.prepare('VACUUM INTO ?').run(destination);
} finally {
  db.close();
}
const copy = new DatabaseSync(destination);
try {
  const rows = copy.prepare('PRAGMA integrity_check').all();
  if (rows.length !== 1 || rows[0].integrity_check !== 'ok') throw Error('Integrity check failed');
  console.log('OK', destination);
} finally {
  copy.close();
}
