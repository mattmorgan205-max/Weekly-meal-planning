# Family kitchen dashboard

The kitchen API exposes dinner choices, planned dinners and manual shopping extras for one configured household. Weekwise owns the data. The dashboard can choose a recipe for an empty evening, swap two planned dinners, and add an extra. The full recipe library, private images, invitations and retailer controls stay in Weekwise.

## Try the Mac preview

Run `npm ci` in the feature checkout, then `WEEKWISE_KITCHEN_FIXTURE=1 npm run dev -- --webpack --hostname 127.0.0.1 --port 3018`. Open [the test household](http://127.0.0.1:3018/?kitchen-demo=1). Use the ByteHomeDash Weekwise preview on port 8767 for the wall. The test server holds a synthetic household in memory. Browser refreshes keep shared changes. Restarting the Weekwise process starts a new sample week. Use an isolated checkout without production environment files for this preview.

Open **Guided shop → Snacks and extras** to see wall additions. **Finish list** prepares the current shop. **Shopping complete** sends later additions to a queue. **New shop → Start next shop** assigns those extras to the new shopping dates. Dashboard submissions are visible immediately in Snacks and extras. Between shops, look under **Dashboard extras for the next shop**. The wall shows only its own requests. Ticking an item in Review & shop and confirming Shopping complete clears it from the wall. Unticked requests carry forward. A purchased combined row also clears its dashboard requests. Changing shop dates moves that shop's extras with it.

When extras are waiting after a completed shop, **Review & shop** shows the next shop’s buy list automatically. The first basket tick starts that shop. **Finish list** records its manual extras in the shopper’s Common extras tracker, once per item name per shop. The previous buy list and basket ticks are available under **Completed shops**.

## Configure a household deployment

Confirm the target household UUID and that the deployed database has the project's conflict-safe snapshot revision migration. The Weekwise server needs its existing Supabase URL and a server-side Supabase secret, plus two new private deployment settings:

- `WEEKWISE_KITCHEN_HOUSEHOLD_ID` binds this deployment's kitchen API to one household.
- `WEEKWISE_KITCHEN_TOKEN_SHA256` holds the hex SHA-256 digest of a new 32-byte random, base64url-encoded pairing token. Give the original token only to Home Assistant through its private configuration.

Deploy the feature branch with these settings. Changing or removing the hash revokes the existing screen credential. Without these settings the route is disabled. The test household route only operates on the designated loopback development server. The Supabase server key belongs only on the Weekwise server.

Home Assistant sends authenticated HTTPS requests to `/api/kitchen?start=YYYY-MM-DD`. A read returns the seven requested days, other swap targets in the open shop, dinner recipe names, shopping extras and the snapshot revision. Dinner writes use that revision and fail with HTTP 409 after a concurrent edit. Shopping additions use an independent request ID, retry against the latest shop and retain the entered quantity. Run `npm run test:guided-shop` for the contract tests.
