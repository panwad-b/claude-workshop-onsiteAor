import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { SCHEMA_STATEMENTS } from './schema.js';

// The app creates its own tables from SCHEMA_STATEMENTS; the .sql file exists for
// anyone who prefers to review and run the migration by hand. Two copies of the
// same DDL can drift, so this asserts they haven't.
const MIGRATION = readFileSync(
  new URL('../../supabase/migrations/0001_init.sql', import.meta.url),
  'utf8',
);

function normalise(sql) {
  return sql
    .split('\n')
    .map(line => line.replace(/--.*$/, ''))  // strip SQL comments
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('schema bootstrap matches the migration file', () => {
  const migration = normalise(MIGRATION);

  for (const statement of SCHEMA_STATEMENTS) {
    const normalised = normalise(statement);
    const label = normalised.slice(0, 60);
    it(`0001_init.sql contains: ${label}…`, () => {
      assert.ok(
        migration.includes(normalised),
        `Statement missing from supabase/migrations/0001_init.sql:\n${normalised}`,
      );
    });
  }

  it('covers both tables and all three indexes', () => {
    const joined = SCHEMA_STATEMENTS.join('\n');
    assert.match(joined, /create table if not exists bookings/);
    assert.match(joined, /create table if not exists booking_slots/);
    // The constraint the entire no-double-booking rule rests on.
    assert.match(joined, /unique \(barber_id, date_key, slot_label\)/);
    assert.equal((joined.match(/create index if not exists/g) ?? []).length, 3);
    assert.equal((joined.match(/enable row level security/g) ?? []).length, 2);
  });
});
