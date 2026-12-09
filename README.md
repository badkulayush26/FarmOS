# FarmOS 🌾

Farm records for Indian smallholdings. Fields, daily work, workers and wages,
stock, and money — written once, readable whenever you need it.

Built with Next.js App Router, TypeScript, Tailwind and Supabase.

---

## Getting started

You need Node 22+ and a Supabase project.

### 1. Create a Supabase project

Go to [supabase.com/dashboard](https://supabase.com/dashboard), create a
project, and note the **Project URL** and the **anon public** key from
*Project Settings → API*.

### 2. Configure the app

```bash
git clone https://github.com/badkulayush26/FarmOS.git
cd FarmOS
npm install
```

Create `.env` in the project root:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

`.env` is gitignored — the anon key is safe in the browser, but the file still
stays out of the repo.

### 3. Apply the database schema

Apply every migration in `supabase/migrations/` in filename order. The app
uses the newer migrations for labour, finance, harvest, machinery and rewards.
For local development with the Supabase CLI:

```bash
npx supabase start
npx supabase migration up --local
```

Use the local URL and public key from `npx supabase status` in your app's
`.env`. For a separate staging project, verify the project reference and run
`npx supabase db push --dry-run` before applying migrations there.

### 4. Turn off email confirmation (optional, for local testing)

*Authentication → Providers → Email* → disable **Confirm email**, so signup
signs you straight in instead of waiting on an email.

### 5. Run it

```bash
npm run dev
```

Open <http://localhost:3000>, click **Create an account**, and the app walks
you through naming your farm.

---

## How it fits together

```
Browser ──▶ Next.js Server Components ──▶ Supabase Postgres
             (lib/queries.ts, read)          │
        ──▶ Next.js Server Actions ──────────┤   RLS decides every row
             (lib/actions.ts, write)         │
                                             └── RPCs for multi-table writes
```

There is no separate API server. The parts that genuinely need a backend live
in two places:

| Concern | Where it lives |
|---|---|
| Reads | Server Components — `lib/queries.ts` |
| Simple writes | Server Actions — `lib/actions.ts` |
| Multi-table writes | Postgres functions — `complete_activity()`, `record_stock_purchase()`, `create_organization()` |
| Derived data | Triggers — the inventory balance is never written by hand |
| Authorization | RLS policies, not UI checks |

### Data model

```
organizations ──┬── organization_members (user ↔ org ↔ role)   ← keystone for RLS
                ├── farms ── fields ── field_seasons (crop history)
                ├── seasons                    (Kharif/Rabi — first class)
                ├── workers ── attendance
                ├── resources                  (tractors, pumps, implements)
                ├── activities ─┬── activity_workers
                │               └── activity_resources
                ├── inventory_items ── inventory_movements (append-only ledger)
                │                   └── inventory_balances  (trigger-maintained)
                └── transactions, budgets, suppliers
```

Three rules the schema sticks to:

1. **`organization_id` on every tenant table**, even where it is derivable, so
   each RLS policy is one indexed column compare instead of a join.
2. **Ledgers are append-only.** Stock quantity is never overwritten; the
   balance is derived by trigger, so it cannot drift.
3. **Activities are the spine.** Finishing a job writes the stock it consumed
   and the money it cost in the same transaction, so reports build themselves.

### Roles

| Role | Can do |
|---|---|
| Owner | Everything, including members and deletes |
| Manager | Farm operations, budgets, wage payments and adding members |
| Supervisor | Daily work, stock, attendance, job costs — no budgets |
| Worker | Read daily farm records |
| Viewer | Read only |

---

## Verifying security

Tenant isolation and role enforcement are tested against a throwaway local
Postgres — no Supabase project needed:

```bash
./supabase/tests/run.sh
```

The runner creates and cleans up a uniquely named database on the local
PostgreSQL server. It applies all migrations and stops on unexpected SQL
errors or failed assertions.

## Pilot roadmap

See the [launch plan](docs/launch-plan.md) for the Kesli–Sagar pilot,
outstanding work and staging checks.

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |

## Architecture decisions

ADRs live in [`docs/`](./docs). Each one now carries an implementation status
banner, because several were written ahead of the code and describe things
that are not built yet (PostGIS, file storage, notifications).
