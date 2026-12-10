# Harvest views

Goal. Put stock and sales near the top of Harvest and retain existing actions.

Architecture

- Resolve the current view from the Harvest URL in the Next.js page.
- Use links for view navigation and one responsive row per stock lot or sale.
- Preserve the existing server actions, form validation, and database queries.

Stack. Next.js, React, TypeScript, Tailwind, Supabase.  
Spec. [Harvest UI design](../specs/2026-12-10-harvest-ui-design.md).  
Repo. FarmOS. Current feature branch is `feat/wire-everything`. The filesystem prevents creating `feat/harvest-views`.

| Rule | Expected behaviour |
| --- | --- |
| Default view | Stock. Missing, malformed, and unknown view values resolve to Stock. |
| Actions | Existing permissions, eligibility, and error messages apply. |
| Lot links | One stable fragment per lot at every viewport. |
| Safety | Use the local QA database. No deployment, schema, or environment changes. |

Review focus. Verify URL default and Back, Inventory fragments, narrow populated records, and positive/zero stock or due action gating.

## Task 1. Harvest navigation and responsive records

- Modify `app/harvest/page.tsx` and `app/harvest/harvest-client.tsx`.
- Create the view resolver and its Node regression tests.
- Route interface. Optional `view` query key. Supported values are `sales` and `stages`. Stock uses the base URL. Existing `#lot-<id>` fragments are supported.
- [x] Run a failing view-resolution regression test and verify the existing mobile issue.
- [x] Implement the views and responsive rows.
- [x] Run view tests, lint, type-check, build, and local owner browser checks.
- [x] Re-run the SQL suite and check a read-only account in the browser. All 12 SQL files passed in isolated PostgreSQL. A local viewer saw populated records and zero edit controls in all three views at 375 px and 1280 px.
- [ ] Commit `feat: put harvest stock and sales up front`.

Deploy note. Ship as a FarmOS application change. No migrations or environment changes.
