# 1. Supabase Postgres (via Vercel Marketplace), reached only through Next.js API routes

Date: 2026-08-18

## Status

Accepted

## Context

The app must run on Vercel and actually persist bookings. The existing store is
`node:sqlite` writing `data/bookings.db` on the local filesystem
(`lib/server/bookingsDb.js`). On Vercel that cannot work: the function
filesystem is ephemeral and per-instance, so every cold start loses the data and
two concurrent instances disagree about it. A managed store is mandatory.

Whatever we pick has to support the core invariant from ADR-0002: a Barber's
Slot can be claimed by at most one Booking, under concurrent requests, including
the multi-Slot spans that long Services need and the "pick a free Barber"
resolution of Any Barber. That is a transactional, constraint-enforced problem —
application-level checking loses the race.

Candidates considered: Neon Postgres, Supabase Postgres, Upstash Redis, Turso.
Upstash was rejected outright — no unique constraints or multi-key
transactions means hand-rolling a lock, which is exactly the part we most want
the database to be responsible for. Turso would have let the existing SQLite
schema move across nearly verbatim, but that convenience is small next to a
schema this size.

That left Neon and Supabase, which are close on the technical merits. The user
chose Supabase, provisioned through the Vercel Marketplace.

The second decision is how the app talks to it. Supabase's usual pattern is
`supabase-js` calling PostgREST straight from the browser, with Row Level
Security as the security boundary. The alternative is to keep the API routes
that already exist under `app/api/` and let only the server touch the database.

## Decision

Supabase Postgres, provisioned through the Vercel Marketplace so credentials are
injected into the Vercel project rather than copied by hand.

The browser never talks to Supabase. It talks to `/api/*` route handlers, which
hold the privileged credentials. Row Level Security is enabled on every table
with no policies granting the `anon` role anything, so a leaked anon key gets
nowhere.

The route handlers use a plain Postgres driver (`postgres`) against the
Supavisor **transaction** pooler, with prepared statements disabled — not
`supabase-js`.

## Consequences

The API contract already built in `app/api/` survives; only the innards of
`lib/server/bookingsDb.js` change. The client's `lib/api-client.js` keeps its
shape.

Because everything goes through our own routes, all the logic ADR-0002 requires
— span overlap, Any Barber resolution, retry on constraint violation — is
ordinary server code inside a real transaction. This is the main reason for
rejecting the browser-direct pattern: those rules are not expressible as RLS
policies, so that pattern would have forced a server round trip anyway, while
additionally requiring anonymous `INSERT` rights on `bookings` and pushing abuse
control out to the edge.

The cost is that we give up most of what Supabase adds over a bare Postgres —
PostgREST, Realtime, its client SDK. If we ever want live-updating availability
in the Shop Console, we would be adding a Supabase client at that point rather
than already having one. Accepted: the booking flow is request/response.

The transaction pooler does not support prepared statements, so the driver must
be constructed with `prepare: false`. Forgetting this produces errors only under
concurrency, which is exactly when it is hardest to diagnose.

Supabase projects on the free tier pause after roughly a week without activity.
For a low-traffic shop this is a real operational property, not a footnote: the
first request after a pause is slow or fails outright.
