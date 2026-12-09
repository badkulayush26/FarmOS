# FarmOS full release plan

Launch the complete application after its database, access controls and main
workflows pass verification. Decide module visibility independently from which
features are built. Use staging and synthetic accounts for release testing.

| Workstream | Release checks |
| --- | --- |
| Labour and Finance | Match earned wages, advances, payments and outstanding balances. Verify each payout creates one expense. Export a seasonal field statement and reconcile recorded costs, collections and amounts due. |
| Field operations | Verify job completion, stock use, cost posting and approvals with repeated requests. Check supervisor batch work and attendance. |
| Crop and harvest | Record crop stage, quantity, moisture and godown lot. Sell stock, collect partial payments and verify the outstanding balance. |
| Machinery | Reconcile diesel and service history, owned and hired job costs, and measured cost per hour and acre. |
| Farm access | Switch between two farm workspaces with different roles. Verify foreign records are inaccessible and stale forms cannot write into the other farm. |
| Farmer adoption | Verify Hindi navigation and forms on Android, email and phone onboarding, and offline planned-work capture, reconnect and deduplication. |
| Rewards | Verify the ₹1,200 bill, 200 points, ₹1,000 payable and ₹200 manual settlement. Exercise confirmation, cancellation and reversal. |
| AI and crop observations | Verify allowed read-only questions, model unavailable fallback, Hindi dictation and explicit submission. Test assigned crop reviewers. |
| Company offers | Verify farmer consent and withdrawal, callbacks visible only to assigned suppliers and campaign reports released only after the privacy threshold. |

## Configure optional modules

A database operator can switch modules off in staging or production using the
private release settings. App links and routes respect these settings. Rewards,
offer and crop review database APIs also enforce their switches.

```sql
SELECT feature, enabled FROM farmos_private.release_features ORDER BY feature;

UPDATE farmos_private.release_features
SET enabled = false
WHERE feature IN ('sponsored_offers', 'partner_portal');
```

Allow the privacy page to stay accessible so farmers can withdraw a reporting
choice or cancel a callback after a module is disabled. Turning off offline
entry stops server sync. Previously saved drafts remain on the farmer's device.

Phone OTP is off by default. Configure Supabase Phone Auth and an SMS provider
in the target environment, test with a staging number, then enable `phone_otp`.
For optional Ask FarmOS model routing, set server-side
`FARM_AI_OPENAI_API_KEY` and `FARM_AI_OPENAI_MODEL`. The app can answer its
supported deterministic questions without these settings.

Bootstrap an authorized FarmOS staff account once in
`farmos_partner.operators` using the database operator account. That staff
account can manage companies, campaigns, eligible farm IDs and partner roles
at `/offers/partner/manage`. Partner staff sign in at `/offers/partner`.
Schedule `farmos_partner.expire_callbacks()` so expired callback numbers are
removed from storage. Use the resulting thresholded reports for external sharing.

## Before public launch

1. Apply migrations in staging and run `./supabase/tests/run.sh` against a
   disposable PostgreSQL server. Verify the migration also works on a
   production-like copy with existing records.
2. Run production build, type checking and lint. Exercise the release checks
   above on mobile with synthetic owner, supervisor, dealer, farmer, analyst
   and supplier accounts.
3. Review dependency patches, backups, access, operational monitoring, and
   launch visibility. Configure the public domain once the release is verified.
