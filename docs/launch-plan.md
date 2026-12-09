# FarmOS launch plan

Start with one farmer workflow in Kesli–Sagar. Record the day's field work,
labour and diesel, see what is still payable, then follow the harvest through
storage, sale and collection. Use the same records for a farm owner and their
supervisor.

| Phase | Workstream | Acceptance |
| --- | --- | --- |
| Pilot foundation | Labour | Attendance earns wages. Advances and actual payments have receipts and affect the cash statement once. Historical calculations remain visible as earned wages. |
| Pilot foundation | Finance and reports | Complete date-scoped totals, navigable ledger, figures linked by field ID, and separate cash movements and outstanding balances. |
| Pilot foundation | Field operations | A retry of the same operation closes one job with one set of stock and expense entries. A failed machinery reassignment leaves the previous links intact. |
| Pilot foundation | Farmer home | Mobile access to attendance, money, work and harvest. Validate dates in India time and test on a low-cost Android phone. |
| Farm workflows | Crop and harvest | Field crop stages, quantity and moisture per lot, godown stock, sale and collection recorded against the same lot. |
| Farm workflows | Machinery | Diesel, hours, service due and optional field-job linkage. Reconcile against a real tractor's register. |
| Farm workflows | Larger farms | Verified farm switcher, per-farm permissions, supervisor approvals, bulk entries, and shareable statements. Prevent broader access when an account belongs to several farms. |
| Farmer adoption | Hindi, access and connectivity | Translate the core forms and summaries, validate assisted onboarding, configure a phone OTP provider, and test duplicate-safe offline queues and clear sync status. |
| Dealer pilot | Rewards | One capped campaign and enrolled dealer and farmer accounts. For a ₹1,200 eligible bill, 200 points leave ₹1,000 payable. Reconcile ₹200 in dealer settlement and verify duplicates, cancellations and reversals. |
| AI | Voice and farm questions | Ask FarmOS starts with three supported questions backed by role-scoped read tools and links to the records. The next step adds model-based routing, Hindi voice drafts with confirmation, and reviewed crop guidance with expert referral. |
| Company pilot | Opt-in offers and reporting | Validate in-app sponsored offers, farmer-requested callbacks, aggregate reporting, consent history and withdrawal. Verify anonymity thresholds and document which fields each partner receives. |

The pilot code includes labour payables, full-period finance, retry-safe
planner writes, Hindi home shortcuts, harvest lots and receipts, machinery
logs, dealer rewards and the first three Ask FarmOS questions. The production
build passes. The SQL regression suite and browser smoke tests still need a
staging environment before the pilot can use live records.

## Pilot and public launch

1. Walk through the existing registers with one family farm, 8–12 local
   farmers and 1–2 larger operators. Start with wheat and compare the app's
   figures against their actual registers each week.
2. On staging, use synthetic data to run all migrations, test roles and
   cross-farm access, and run a production build and mobile browser smoke
   tests. Exercise wage payment, activity retry, harvest checkout and the
   farmer and dealer rewards flows.
3. Review current framework security updates, staging logs, database backup
   and rollback, consent copy and brand availability before a public launch.
4. Use a 30-second median entry time, fourth-week unprompted usage by at least
   half the pilot farms, and one paid farm or FPO as pilot targets. Review them
   alongside a successful dealer reconciliation before expanding the rollout.
