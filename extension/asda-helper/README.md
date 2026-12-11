# Weekwise Asda Helper Extension

Private Chrome/Edge extension for guided Asda shopping from the Weekwise shopping list.

## Build

From the project root:

```bash
npm run build:extension
```

## Load In Chrome Or Edge

1. Open `chrome://extensions` or `edge://extensions`.
2. Enable Developer mode.
3. Choose Load unpacked.
4. Select this folder: `extension/asda-helper`.
5. Open Weekwise, go to Shopping, and click Send to Asda Helper.
6. Click the helper's toolbar icon to open its controls in a normal tab. Click again to return to it. You can also right-click the icon and choose **Options**, or bookmark the helper tab.

If your deployed Vercel URL changes, update the URL in `manifest.json`, then reload the extension.

The normal build only connects to the named Weekwise deployment and ASDA shopping hosts. It does not request general tab access or run on localhost or unrelated Vercel previews. To test a local Weekwise server, run `npm run build:extension:local` and load `dist/asda-helper-local` instead. Disable the production helper while testing so only one helper runs on ASDA. The local build does not modify the production manifest.

## Check the trolley with Gemini

Keep Weekwise open in Chrome, signed in as an editor or owner. Send the shopping list to the updated helper, open the full ASDA trolley, then click **Check shopping list with AI**. No chat tab or clipboard is needed. If ASDA does not expose a total, confirm that all products are visible first.

The extension sends only ingredient names, quantities, exclusions and trolley product names, pack counts and sizes to Gemini via the signed-in Weekwise tab. It does not send ASDA credentials, checkout information or payment details. The same server-side reservation used for recipe checks enforces one shared **£5 monthly budget**, not an additional basket allowance. No new key, website permission or database migration is needed. The local **Verify basket** still works without AI.

Gemini identifies matching products; the helper calculates quantities and does not count a pack twice. Confirm a shortage to increase that product. For a missing ingredient, confirm the saved pack or use **Find pack options** to select a verified ASDA product. Check manually when the pack size, availability or quantity is unclear. The helper never checks out or removes products. If ASDA does not acknowledge a change, refresh the trolley before trying again.

## Optional ChatGPT handoff

Open the ASDA trolley and select **Verify basket** in the Weekwise overlay. If anything is short, missing or uncertain, select **Copy remaining shop for ChatGPT**. Select your ASDA Chrome tab in ChatGPT and paste the brief. No shopping data is sent to ChatGPT by the button itself. Items marked **Looks ok** are omitted. Verify again after changing the trolley; checkout stays manual.

After updating an unpacked extension, click **Reload** in Chrome's extensions page and refresh the ASDA tab.

If a visible trolley line or quantity changes after verification, the helper drops the old results and choices and prompts you to verify again. A previously copied brief cannot be recalled; copy a new one after verifying. Changes made on another device are detected once they appear in the open ASDA trolley.

For unresolved items at the end of a shop, keep the trolley tab open. Choose **Verify basket**, then **Find product choices**. The helper reads ASDA search results in temporary tabs without adding products. Select one product per item, or **Skip this item**. Copy the updated brief back to ChatGPT to act on your choices. Choices are for this shop only, not saved favourites; refreshing product choices starts a new selection. Missing product information or no suitable results means manual review, not a guessed substitution.

Generic requests use standard products: a product advertised as gluten-free or Free From is not a default substitute. Request gluten-free explicitly when needed; always verify allergen information on the product.
