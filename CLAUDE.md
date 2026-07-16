# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev     # dev server on http://localhost:3000
npm run build   # production build
npm run start   # serve the production build
npm run lint    # eslint
```

No test runner is configured yet.

## State of the codebase

Essentially a `create-next-app` scaffold with Clerk auth layered on top. `app/page.tsx` is still the stock Next.js template page; nothing lifting-diary-specific exists yet beyond auth. Expect to be creating structure rather than fitting into it.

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

## Stack notes

- **Next.js 16 App Router** with React 19. Components under `app/` are Server Components by default — add `"use client"` only where interactivity requires it.
- **Tailwind CSS v4**, configured entirely in `app/globals.css` via `@import "tailwindcss"` and `@theme inline`. There is no `tailwind.config.js` and adding one is not how v4 works — define design tokens as CSS variables in the `@theme inline` block instead.
- `globals.css` currently sets both `--font-sans: var(--font-geist-sans)` and a `body { font-family: Arial, ... }` rule that overrides it. If Geist should actually apply, that `body` rule is the thing to remove.
- **Path alias**: `@/*` maps to the repo root, so `@/app/...`, `@/components/...`.
- ESLint uses flat config (`eslint.config.mjs`) extending `next/core-web-vitals` + `next/typescript`. `npm run lint` runs bare `eslint`, which lints the whole project.
- TypeScript is `strict`.
