# Family kitchen dashboard

The kitchen API exposes dinner choices, planned dinners and manual shopping extras for one configured household. Weekwise owns the data. The dashboard can choose a recipe for an empty evening, swap two planned dinners, and add an extra. Only dinners planned for the displayed week include meal pictures. Private uploads use expiring links scoped to the paired household.

Tap a planned dinner on Home or Meals to read its Weekwise recipe card and start **Cooking mode**. With multiple dishes, select the one you want. The screen fetches that dish on demand through the household pairing. Ingredients use the planned portions, alternatives and sides. For leftovers or zero planned portions the card shows the original recipe yield. **Swap dinners** remains available in the card for editable evenings.

## Try the Mac preview

Run `npm ci` in the feature checkout, then `WEEKWISE_KITCHEN_FIXTURE=1 npm run dev -- --webpack --hostname 127.0.0.1 --port 3018`. Open [the test household](http://127.0.0.1:3018/?kitchen-demo=1). Use the ByteHomeDash Weekwise preview on port 8767 for the wall. The test server holds a synthetic household in memory. Browser refreshes keep shared changes. Restarting the Weekwise process starts a new sample week. Use an isolated checkout without production environment files for this preview.

Open **Guided shop → Snacks and extras → Ingredients and extras** to see dashboard items immediately, even between shops. They belong to the household and stay there through shop date changes. Tap a dashboard item or its pencil on Home or Lists to change its name or quantity. Choose **Delete** in the editor and confirm to withdraw that request from both apps. The wall shows the household’s dashboard requests. Ticking an item in **Review & shop** keeps it on the wall until you confirm **Shopping complete**. Confirmation clears purchased requests from the wall and Ingredients and extras. Unticked requests stay on both. Deleting a dashboard extra in Weekwise withdraws it from the wall on its next refresh. On a combined buy-list row this removes the dashboard contributions and keeps the other ingredients. Buying a combined row also fulfils its dashboard contributions.

If the previous shop is complete, **Review & shop** automatically shows outstanding items in the next buy list. The first basket tick starts that shop. **Finish list** records its manual extras in the shopper’s Common extras tracker once per item name per shop. Past buy lists and basket ticks remain available under **Completed shops**.

## Configure a household deployment

Confirm the target household UUID and that the deployed database has the project's conflict-safe snapshot revision migration. The Weekwise server needs its existing Supabase URL and a server-side Supabase secret, plus two new private deployment settings:

- `WEEKWISE_KITCHEN_HOUSEHOLD_ID` binds this deployment's kitchen API to one household.
- `WEEKWISE_KITCHEN_TOKEN_SHA256` holds the hex SHA-256 digest of a new 32-byte random, base64url-encoded pairing token. Give the original token only to Home Assistant through its private configuration.

Deploy the feature branch with these settings. Changing or removing the hash revokes the existing screen credential. Without these settings the route is disabled. The test household route only operates on the designated loopback development server. The Supabase server key belongs only on the Weekwise server.

Home Assistant sends authenticated HTTPS requests to `/api/kitchen?start=YYYY-MM-DD`. A read returns the seven requested days, other swap targets in the open shop, dinner recipe names, shopping extras and the snapshot revision. Dinner writes use that revision and fail with HTTP 409 after a concurrent edit. Shopping additions use an independent request ID, retry against the latest shop and retain the entered quantity. Run `npm run test:guided-shop` for the contract tests.
