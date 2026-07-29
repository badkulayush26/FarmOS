# ADR-005: Role-Based Access Control (RBAC) & Security

## Status
Accepted

## Context
FarmOS serves multiple user types ranging from Farm Owners needing full P&L visibility to Field Operators who only update task execution status.

## Decision
Implement a 5-tier RBAC system (`Owner`, `Farm Manager`, `Supervisor`, `Operator`, `Agronomist`). Permissions are checked at both the API layer (JWT claims / middleware) and database layer via Supabase Row-Level Security (RLS).

## Consequences
* **Positive:** Enterprise-grade security and data isolation.
* **Positive:** Simplified mobile view for operators while safeguarding sensitive financial data.
