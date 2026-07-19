# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev     # dev server on http://localhost:3000
npm run build   # production build
npm run start   # serve the production build
npm run lint    # eslint

npm run db:generate  # write a .sql migration to drizzle/ (does not touch the DB)
npm run db:migrate   # apply pending migrations (the flow — see Database section)
npm run db:seed      # wipe + repopulate with fake dev data (db/seed.ts)
npm run db:studio    # browser GUI over the data
npm run db:push      # DEPRECATED: direct sync, no history. Do not use — see Database section
```

No test runner is configured yet.

## State of the codebase

A `create-next-app` scaffold with Clerk auth and Drizzle/Neon on top. `app/page.tsx` is still the stock Next.js template page; the UI is not built yet. The **domain schema exists**, though: `db/schema.ts` models the normalized workout-logging schema — `exercises`, `workouts`, `workout_exercises`, `sets` — with Drizzle relations wired for the relational API. The old `users` placeholder from the Drizzle docs is gone. `db/seed.ts` populates realistic fake data (`npm run db:seed`). Expect to be building the UI on top of a settled data model, not designing the model from scratch.

## Auth (Clerk)

Set up via `clerk init` against Clerk app `app_3GaKc7Inr3QaQ7Bv6nQEkV6SzYB` (`LiftingDiaryCourse`, development instance). `@clerk/nextjs` v7.

- **`Show`, not `SignedIn`/`SignedOut`.** v7 removed those components. Use `<Show when="signed-in">` / `<Show when="signed-out">`. `when` also takes `{ role }`, `{ permission }`, `{ feature }`, `{ plan }`, or a `(has) => boolean` predicate.
- **`proxy.ts`** (Next.js 16's name for `middleware.ts`) protects every route except those in `isPublicRoute` — currently `/`, `/sign-in(.*)`, `/sign-up(.*)`. New public pages must be added there or they'll redirect to sign-in.
- `config.matcher` must keep `'/__clerk/:path*'` after `'/(api|trpc)(.*)'` — that's Clerk's auto-proxy path.
- **`createRouteMatcher` is deprecated** and goes away in the next major. Clerk's direction is resource-based checks (`await auth.protect()` inside each page/layout/route) instead of path matching in middleware, since path matching can diverge from real Next.js routing and leave resources reachable. Migration guide: https://clerk.com/docs/guides/development/upgrading/upgrade-guides/migrate-from-create-route-matcher
- `auth()` is async in Next.js 15+ — always `await auth()`.
- `ClerkProvider` lives inside `<body>` in `app/layout.tsx`, not wrapping `<html>`.
- `SignInButton`/`SignUpButton` default to **modal** mode, so they open in-page rather than navigating to `/sign-in`. The `app/sign-in` and `app/sign-up` routes still exist for direct navigation and redirects.
- Keys are in `.env.local` (gitignored via `.env*`). `CLERK_SECRET_KEY` is server-only — never import it into client code.
- `clerk doctor` checks integration health.

## Database (Drizzle + Neon)

Neon serverless Postgres (`sa-east-1`), Drizzle ORM via the `neon-http` driver. Set up following https://orm.drizzle.team/docs/get-started/neon-new, with deliberate deviations listed below.

- **Pinned to the stable 0.x line: `drizzle-orm` 0.45.2, `drizzle-kit` 0.31.10.** The docs site now tells you to install `@rc` (1.0.0-rc.x) and documents *that* API. This project deliberately did not follow that — 1.0 is a release candidate, and the 0.x API is what course material and tutorials use. **Do not suggest 1.0 API shapes**, and treat the docs site as describing a version we are not on.
- **Env lives in `.env.local`, not `.env`.** The docs assume `.env`; Clerk already owned `.env.local`, so `DATABASE_URL` joined it. Consequence: `drizzle.config.ts` must call `config({ path: ".env.local" })` explicitly — bare `import 'dotenv/config'` reads `.env` and would fail with an empty-url error.
- **`db/` at the repo root, not `src/db/`.** The docs use `src/`; this project has no `src/`, and `@/*` maps to the root. So it's `@/db` and `@/db/schema`.
- **`db/index.ts` exports `db`** (the docs create a throwaway script instead) and passes `{ client: sql, schema }`. Passing `schema` is what enables the relational API (`db.query.*.findMany({ with: ... })`); without it `db.query` does not exist.
- **Migrations are live — do NOT use `db:push` anymore.** The project has switched off `push`. The flow is now: edit `schema.ts` → `npm run db:generate` (writes a new `.sql` to `drizzle/`) → `npm run db:migrate` (applies it). `push` keeps no history and resolves a column rename as DROP + ADD, silently destroying data; `generate` prompts on renames and emits the correct `ALTER ... RENAME`. Review the generated `.sql` before migrating, especially for renames and type changes.
- **The initial migration was baselined, not applied.** The tables already existed from earlier `push` runs, so `drizzle/0000_daily_brother_voodoo.sql` was marked already-applied by inserting a matching row into `drizzle.__drizzle_migrations` (journal timestamp + the file's SHA-256). This is why `db:migrate` is currently a no-op. Future migrations apply normally.
- **`drizzle/` is committed** — migrations are the DB's version history. It now exists (migration `0000` + `meta/`).
- **Editing `schema.ts` changes the TypeScript types immediately but not the database.** The gap shows up only at runtime as `column "x" does not exist`. Nothing auto-applies: the dev server never runs DDL. Treat "edit schema → `db:generate` → `db:migrate`" as one action.
- Drizzle infers column names from the object keys (`name: varchar()` → column `name`). Pass a string to diverge: `varchar("full_name")`.

### Modeling decisions (settled)

- **Clerk owns users — no `users` table.** `workouts.user_id` is a plain `varchar` holding the Clerk id (`user_2abc...`), with no FK to any local table. Domain rows carry the Clerk id directly rather than mirroring name/email into Postgres.
- **The schema is normalized four levels deep:** `workouts` → `workout_exercises` (join to the shared `exercises` catalog, with an `order`) → `sets`. FKs cascade on delete *downward* (deleting a workout removes its exercises and sets); `workout_exercises.exercise_id` is `onDelete: "restrict"` so a catalog entry in use cannot be deleted.
- **`sets.weight` is `numeric` and nullable.** Drizzle 0.x types `numeric` as **`string`**, not `number` — write `"62.5"`, and `Number(...)` it before doing math. `null` weight means bodyweight (e.g. pull-ups), which is distinct from `0` — any volume calculation must treat the two differently.
- **`started_at` / `completed_at` timestamps use `timestamp` (no time zone) — wall-clock, not an instant.** When constructing dates in scripts (see `db/seed.ts`), append `Z` to the ISO string (`new Date(\`${day}T${time}:00Z\`)`). Without it, JS parses the string as machine-local time and shifts the value by the local offset on write; the naive column stores the shifted number verbatim and it cannot be recovered. A workout logged at 18:05 must read back 18:05 regardless of the machine's time zone.

## Stack notes

- **Next.js 16 App Router** with React 19. Components under `app/` are Server Components by default — add `"use client"` only where interactivity requires it.
- **Tailwind CSS v4**, configured entirely in `app/globals.css` via `@import "tailwindcss"` and `@theme inline`. There is no `tailwind.config.js` and adding one is not how v4 works — define design tokens as CSS variables in the `@theme inline` block instead.
- `globals.css` currently sets both `--font-sans: var(--font-geist-sans)` and a `body { font-family: Arial, ... }` rule that overrides it. If Geist should actually apply, that `body` rule is the thing to remove.
- **Path alias**: `@/*` maps to the repo root, so `@/app/...`, `@/components/...`.
- ESLint uses flat config (`eslint.config.mjs`) extending `next/core-web-vitals` + `next/typescript`. `npm run lint` runs bare `eslint`, which lints the whole project.
- TypeScript is `strict`.
- `package.json` has no `"type": "module"`, so `tsx` transpiles standalone scripts as CommonJS and **top-level `await` fails** there (`Top-level await is currently not supported with the "cjs" output format`). Wrap script bodies in an `async function main()`. Does not affect app code under `app/` — Next.js compiles that itself.
