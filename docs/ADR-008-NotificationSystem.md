# ADR-008: Notifications & Async Background Worker Architecture

## Status
Accepted

## Context
Long-running tasks such as generating monthly P&L PDF reports, compressing field photos, and dispatching SMS/Push weather alerts must not block the HTTP request thread.

## Decision
Use Supabase Edge Functions & Redis BullMQ worker queue for asynchronous task execution. Critical event triggers publish notifications to the `notifications` table, broadcasted via Supabase Realtime WebSockets to active client sessions.

## Consequences
* **Positive:** Sub-200ms API response times for all user actions.
* **Positive:** Resilient retry logic for external integrations (SMS gateways, Email delivery).
