/* ---------------- Postgres connection (server-only) ---------------- */
// Supabase, provisioned through the Vercel Marketplace, reached only from route
// handlers — see docs/adr/0001-supabase-postgres-behind-next-api-routes.md.

import postgres from 'postgres';

import { ensureSchema } from './schema.js';

function connectionString() {
  const url = process.env.POSTGRES_URL || process.env.SUPABASE_DB_URL;
  if (!url) {
    throw new Error(
      'No database connection string. Expected POSTGRES_URL (injected by the ' +
      'Vercel Supabase integration) or SUPABASE_DB_URL. Run `vercel env pull .env.local` ' +
      'for local development.'
    );
  }
  return url;
}

let client;

// `prepare: false` is mandatory: Supavisor in transaction mode does not support
// prepared statements, and the failure only shows up once requests overlap.
// The pool size is deliberately left at the driver default — pinning it to 1
// would make a candidate transaction block every other query in the instance.
export function getSql() {
  if (!client) {
    client = postgres(connectionString(), {
      prepare: false,
      idle_timeout: 20,
      connect_timeout: 10,
    });
  }
  return client;
}

/**
 * The handle every query should use: same client, but the tables are guaranteed
 * to exist first. Deploying therefore needs no manual migration step — after the
 * first request the check is a resolved promise and costs nothing.
 */
export async function getDb() {
  const sql = getSql();
  await ensureSchema(sql);
  return sql;
}
