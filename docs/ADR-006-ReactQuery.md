# ADR-006: State Management Division of Responsibilities

> **Implementation status (Aug 2026): SUPERSEDED**
>
> React Query, Zustand and React Hook Form are not used and are not installed. Server state is fetched in Server Components (`lib/queries.ts`) and mutated via Server Actions; only local UI state uses `useState`.

## Status
Accepted

## Context
Mixing server data caching, UI transient state, and form input states leads to unmaintainable code and render performance issues.

## Decision
Strictly separate state into three distinct layers:
1. **Server State:** Managed exclusively via TanStack (React) Query & Supabase Realtime subscriptions.
2. **Global UI State:** Managed via Zustand (e.g. sidebar collapsed, active modal, active filter drawer).
3. **Form State:** Managed via React Hook Form with Zod schema validation.

## Consequences
* **Positive:** Clear, predictable state flow with zero unnecessary re-renders.
* **Positive:** Consistent patterns for all developers and AI code generation.
