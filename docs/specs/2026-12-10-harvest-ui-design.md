# Harvest UI design

Open Harvest with stock and sale actions near the top of the page. Keep crop stages easy to find without requiring users to scroll through every field first.

## Screen and roles

- Show three views in this order: **Stock**, **Sales & payments**, and **Crop stages**. Open **Stock** by default. Keep the selected view in the URL so refresh and Back work.
- Keep **Record harvest lot** in the page header for owners, managers, and supervisors when a field crop has compatible storage.
- In **Stock**, show lot code, crop, remaining stock, and **Record sale** on each mobile card. Include the field, season, godown, harvest date, original quantity, and moisture. Keep the desktop table.
- In **Sales & payments**, show buyer, sale total, received, and due on each mobile card. Include the sale date, lot code, and quantity. Show **Record payment** when an editor can collect a balance. Keep the desktop table.
- In **Crop stages**, show the existing field list and **Update stage** for editors. Show the active season when one exists.
- Read-only users see the same records and navigation. Their create, sale, payment, and stage editing controls are hidden.

## Rules and edge cases

| Case | Expected behaviour |
| --- | --- |
| Inventory opens a specific lot | Preserve existing `/harvest#lot-…` links and scroll to that lot in Stock on mobile and desktop. |
| Stock is zero | Show the remaining stock and hide **Record sale**. |
| Sale paid in full | Show **Paid** and hide **Record payment**. |
| No stock | Show **No harvest lots** and **Record a harvest to add produce to godown stock.** |
| No sales | Show **No crop sales** and **Record a sale from a harvest lot to track stock sold and the amount due.** |
| Missing crop or storage | Preserve the existing instructions to open Fields, Settings, or Inventory. Existing stock and sales stay accessible. |
| Unknown view URL | Open **Stock**. |
| Missing moisture or lot label | Show **—**. |
| Save failure | Keep the form open and show the existing validation or server error. |
| Mixed units | Show each lot in its recorded unit. |

## Data and API

The redesign uses the existing Harvest queries, permissions, and server actions. It introduces no tables, columns, API changes, or migrations. Finance, Inventory, and unrelated screens are out of scope.

## Acceptance

Check populated and empty views at 320 px, 375 px, and desktop width. Verify that direct lot links, browser Back, keyboard navigation, editor and read-only controls, and the existing sale and payment flows continue to work. Run the existing checks against local test data.
