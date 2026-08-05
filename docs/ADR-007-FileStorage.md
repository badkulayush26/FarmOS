# ADR-007: File Storage & Asset Management Architecture

> **Implementation status (Aug 2026): NOT IMPLEMENTED**
>
> No uploads exist yet. Supabase Storage is not configured.

## Status
Accepted

## Context
FarmOS requires storing user-uploaded media including KML map files, ePOD photos, equipment repair receipts, and generated PDF reports.

## Decision
Use Supabase Storage with dedicated public and private buckets:
* `field-kml`: Public read for map rendering.
* `epod-photos`: Private bucket accessible via signed URLs.
* `invoices`: Private bucket for financial audit attachments.
* `reports-export`: Storage for generated PDF/Excel reports.

## Consequences
* **Positive:** Secure, scalable object storage integrated directly with database RLS policies.
* **Positive:** Client devices upload directly to storage via presigned S3/Supabase URLs.
