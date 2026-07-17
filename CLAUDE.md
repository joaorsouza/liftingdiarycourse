# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev     # dev server on http://localhost:3000
npm run build   # production build
npm run start   # serve the production build
npm run lint    # eslint

npm run db:push      # sync schema.ts -> DB directly, no migration file (dev only)
npm run db:generate  # write a .sql migration to drizzle/ (does not touch the DB)
npm run db:migrate   # apply pending migrations (the production path)
npm run db:studio    # browser GUI over the data
```

No test runner is configured yet.

## State of the codebase

Essentially a `create-next-app` scaffold with Clerk auth and Drizzle/Neon layered on top. `app/page.tsx` is still the stock Next.js template page; nothing lifting-diary-specific exists yet. `db/schema.ts` still holds the `users` example table copied verbatim from the Drizzle docs — it is a placeholder to prove the setup works, **not** the domain model. Expect to be creating structure rather than fitting into it.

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
- **`db:push` while the DB is disposable; switch to generate/migrate once real data exists.** `push` keeps no history, so it resolves a column rename as DROP + ADD and silently destroys data. At the switchover: delete `drizzle/`, run `db:generate` once for a clean initial migration, then generate/migrate forever after.
- **`drizzle/` is committed** when it exists — migrations are the DB's version history. It does not exist yet (only `push` has been run).
- **Editing `schema.ts` changes the TypeScript types immediately but not the database.** The gap shows up only at runtime as `column "x" does not exist`. Nothing auto-applies: the dev server never runs DDL. Treat "edit schema → run `db:push`" as one action.
- Drizzle infers column names from the object keys (`name: varchar()` → column `name`). Pass a string to diverge: `varchar("full_name")`.

### Open modeling decision

**Clerk owns users.** Domain tables should most likely carry the Clerk `userId` (a string like `user_2abc...`) rather than the project keeping its own `users` table mirroring name/email. Not yet decided or implemented — confirm with the user before modeling it either way.

## Stack notes

- **Next.js 16 App Router** with React 19. Components under `app/` are Server Components by default — add `"use client"` only where interactivity requires it.
- **Tailwind CSS v4**, configured entirely in `app/globals.css` via `@import "tailwindcss"` and `@theme inline`. There is no `tailwind.config.js` and adding one is not how v4 works — define design tokens as CSS variables in the `@theme inline` block instead.
- `globals.css` currently sets both `--font-sans: var(--font-geist-sans)` and a `body { font-family: Arial, ... }` rule that overrides it. If Geist should actually apply, that `body` rule is the thing to remove.
- **Path alias**: `@/*` maps to the repo root, so `@/app/...`, `@/components/...`.
- ESLint uses flat config (`eslint.config.mjs`) extending `next/core-web-vitals` + `next/typescript`. `npm run lint` runs bare `eslint`, which lints the whole project.
- TypeScript is `strict`.
- `package.json` has no `"type": "module"`, so `tsx` transpiles standalone scripts as CommonJS and **top-level `await` fails** there (`Top-level await is currently not supported with the "cjs" output format`). Wrap script bodies in an `async function main()`. Does not affect app code under `app/` — Next.js compiles that itself.
