# ADR-002: Next.js App Router Architecture

> **Implementation status (Aug 2026): IMPLEMENTED**
>
> Pages are Server Components; mutations go through Server Actions in `lib/actions.ts`.

## Status
Accepted

## Context
We need a robust, performant frontend architecture that supports Server-Side Rendering (SSR) for fast initial load times, client-side interactivity for maps and forms, and strict route grouping.

## Decision
Use Next.js 14 App Router with React Server Components (RSC) as the default. Client Components (`'use client'`) are strictly reserved for interactive forms, maps, and stateful UI widgets.

## Consequences
* **Positive:** High performance, optimal SEO, and reduced client JavaScript bundle size.
* **Positive:** Strict layout hierarchy with root and dashboard route groups.
* **Negative:** Requires clear separation of server-side data fetching and client-side event handlers.
