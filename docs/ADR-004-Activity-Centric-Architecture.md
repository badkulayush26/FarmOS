# ADR-004: Activity-Centric Event-Driven Model

## Status
Accepted

## Context
Farm operations consist of atomic events (e.g. Spraying, Harvesting, Maintenance) that trigger side effects across multiple domains (inventory deduction, machinery engine hours, financial expense logging).

## Decision
All operational state mutations originate from an `Activity`. Completing an Activity emits an asynchronous event processed by event handlers to update dependent domains atomically.

## Consequences
* **Positive:** Decoupled, event-driven system architecture with clean audit logs.
* **Positive:** Prevents manual, inconsistent updates across inventory and financial ledgers.
