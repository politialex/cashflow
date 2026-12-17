import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function fixture() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8'));
  const DB = {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        bind: (...values) => ({ first: () => statement.get(...values), run: () => statement.run(...values) }),
        run: () => statement.run(),
      };
    },
  };
  return { DB, TEAM: 'bit', PROJECT: 'cashflow', TRIAGE: 'triage', LINEAR_KEY: 'synthetic', ORIGIN: 'https://example.org' };
}

export function success() {
  return Response.json({ data: { issueCreate: { success: true, issue: {
    id: 'test', team: { id: 'bit' }, project: { id: 'cashflow' }, state: { id: 'triage', type: 'triage' },
  } } } });
}
