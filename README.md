# The Gentleman Barber — ระบบจองคิวออนไลน์

Next.js (App Router) barbershop booking app in Thai, backed by Supabase Postgres
and deployed on Vercel. Customers book a service with a specific barber (or let
the shop assign one), look their booking up with a code, and cancel it; staff see
the day's queue in a password-protected console.

- Domain vocabulary: [CONTEXT.md](CONTEXT.md)
- Why the store and slot model are the way they are: [docs/adr/](docs/adr/)
- Full behaviour spec: [docs/IMPLEMENTATION-SPEC.md](docs/IMPLEMENTATION-SPEC.md)
- Working notes for agents: [CLAUDE.md](CLAUDE.md)

## Local development

```bash
npm install
vercel link              # once, to connect this folder to the Vercel project
vercel env pull .env.local
npm run dev              # http://localhost:3000
```

Without a database connection string the catalogue and date endpoints still work,
but anything that reads or writes bookings returns 500 with an explanatory log
line. `npm test` covers the pure slot/clock logic and needs no database.

## Deploying

Three steps, no SQL to run:

1. **Create the Vercel project** and import this repository.
2. **Provision the database**: Vercel dashboard → *Storage* → *Supabase*
   (Marketplace). Vercel injects the connection variables (including
   `POSTGRES_URL`) into the project itself — there is no key to copy out of
   Supabase by hand. The app talks to Postgres directly and does **not** use
   `supabase-js`, so no anon or service-role key is needed.
3. **Add three environment variables** yourself (Project → Settings → Environment
   Variables) and deploy:

   | Name | Value |
   |---|---|
   | `ADMIN_PASSWORD` | the shop's console password |
   | `ADMIN_SESSION_SECRET` | 32+ random bytes, e.g. `openssl rand -hex 32` |
   | `CRON_SECRET` | 32+ random bytes; Vercel sends it to the retention job |

**The tables create themselves** on the first database query
([lib/server/schema.js](lib/server/schema.js)) — every statement is idempotent and
runs behind an advisory lock, so concurrent cold starts against an empty database
are safe. [supabase/migrations/0001_init.sql](supabase/migrations/0001_init.sql) is
the same DDL in pasteable form if you would rather review or apply it by hand;
`npm test` fails if the two drift apart.

[vercel.json](vercel.json) registers the daily retention cron
(`/api/cron/purge`, 02:00 ICT) automatically.

Supabase's dashboard will warn that RLS is enabled with no policies. That is the
intended state, not something to fix — the browser never reaches these tables
(ADR-0001).

### Connection notes

The app must reach Postgres through Supabase's Supavisor **transaction pooler**
(port 6543), not a direct connection, and the driver runs with
`prepare: false` — the transaction pooler rejects prepared statements. Both are
handled in [lib/server/db.js](lib/server/db.js); the thing to check after
provisioning is that the injected `POSTGRES_URL` really points at 6543.

Supabase free-tier projects **pause after about a week of inactivity**. The first
request after a pause is slow or fails outright. That is the tier's behaviour,
not a bug in the app.

## Routes

| Path | What it is |
|---|---|
| `/` | the booking flow (4 steps + success) |
| `/lookup` | check or cancel a booking with its code + last 4 phone digits |
| `/admin` | Shop Console — the day's queue, password protected |
