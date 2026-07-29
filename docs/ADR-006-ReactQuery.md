# ADR-006: State Management Division of Responsibilities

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
