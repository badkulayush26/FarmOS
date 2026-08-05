# ADR-001: Multi-Tenant Architecture Phased Rollout

> **Implementation status (Aug 2026): IMPLEMENTED**
>
> organizations → organization_members → farms, with organization_id on every tenant table and RLS enforcing it.

## Status
Accepted

## Context
FarmOS must support single-farm deployment for Phase 1 (MVP speed and core operational validation) while scaling seamlessly to multi-tenant corporate agribusinesses (multiple farms under one organization) in Phase 2 without database rewrites.

## Decision
We will enforce `organization_id` and `farm_id` as non-null foreign keys on all primary database tables from Day 1. In Phase 1, these IDs will default to `DEFAULT_ORG_ID` and `DEFAULT_FARM_ID`. Supabase Row-Level Security (RLS) policies will filter queries based on these IDs.

## Consequences
* **Positive:** Phase 1 development proceeds at maximum speed without UI organization switcher complexity.
* **Positive:** Migrating to Phase 2 multi-tenancy requires zero database schema modifications or data migrations.
* **Negative:** All database creation scripts and queries must include `organization_id` and `farm_id`.
