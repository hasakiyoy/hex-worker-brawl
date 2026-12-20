import { execFileSync } from 'node:child_process';
import { getBuiltinModule } from 'node:process';
// Some Linux distribution builds omit node:sqlite.
class PythonSQLite {
  constructor(file) {
    this.file = file;
  }
  query(sql, params, many = false) {
    return JSON.parse(
      execFileSync(
        'python3',
        [
          '-c',
          `
import sys,json,sqlite3
with sqlite3.connect(sys.argv[1]) as db:
 db.row_factory=sqlite3.Row
 sql,args,many=json.load(sys.stdin)
 cur=db.execute(sql,args)
 if many:
  print(json.dumps([dict(row) for row in cur.fetchall()]))
  sys.exit(0)
 row=cur.fetchone()
 print(json.dumps(dict(row) if row else None))
`,
          this.file,
        ],
        { input: JSON.stringify([sql, params, many]), maxBuffer: 16777216 },
      ).toString(),
    );
  }
  exec(sql) {
    this.query(sql, []);
  }
  prepare(sql) {
    const all = (...params) => this.query(sql, params, true);
    const run = (...params) => this.query(sql, params);
    return { get: run, run, all };
  }
  close() {}
}
export const DatabaseSync = process.env.HEX_PYTHON_DB
  ? PythonSQLite
  : getBuiltinModule('node:sqlite')?.DatabaseSync || PythonSQLite;

// A settlement and the final public snapshot must commit on the same connection.
export function transaction(db, statements) {
  if (db instanceof PythonSQLite) {
    execFileSync(
      'python3',
      [
        '-c',
        `
import sys,json,sqlite3
with sqlite3.connect(sys.argv[1]) as db:
 db.execute('BEGIN IMMEDIATE')
 for sql,args in json.load(sys.stdin):
  db.execute(sql,args)
`,
        db.file,
      ],
      { input: JSON.stringify(statements) },
    );
    return;
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const [sql, args] of statements) db.prepare(sql).run(...args);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
