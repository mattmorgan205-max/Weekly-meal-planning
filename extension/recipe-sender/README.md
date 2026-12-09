# Recipe sharing

## Desktop Chrome and Edge

Select up to 40 recipe tabs in one window. **Just send** saves their links and leaves the current page in place. **Send and open Weekwise** also opens the recipe inbox. Neither requires another confirmation, a shortcut key or the ASDA Helper. The sender uses the active household in Weekwise or, when signed out, this browser's inbox. It does not import recipe content until review.

The tabs permission reads the selected URLs and locates Weekwise. The extension runs a content script only on the production Weekwise site. If no connected Weekwise tab is open in the current window, it loads one in the background. Just send closes that temporary tab after a successful receipt. To upgrade, replace the unpacked files, reload the extension, allow access to Weekwise and refresh any open Weekwise tabs.

## Safari

Both choices send only the selected URLs to the paired household inbox. **Just send** stays in Safari with a notification. **Send and open Weekwise** opens the inbox after the server confirms the save or recognises duplicates. The inbox address contains neither recipe links nor a key. Ordinary unpaired share links still require confirmation.

The Safari shortcut accepts share-sheet input. When run without input, it finds Safari tabs, asks which to send, and uses only those tabs' URLs.

The shortcut accepts Safari webpages and URLs. If the share sheet supplies no usable address it offers the tab picker. An empty selection never opens a blank inbox.

For a new installation apply `supabase/shortcut-inbox.sql` after the household sync migrations. In Add recipe > Set up sharing, a signed-in editor creates a private key for their household, copies it, then enters it when installing the shortcut. One key per person per household; replacing or revoking it disconnects older copies. The key expires after one year and cannot read household data. Do not share a configured shortcut. When upgrading, reuse the key from the first Text action of the old shortcut before replacing it. After a connection error it is safe to retry. The queue accepts up to 40 URLs per request and 300 pending links via the shortcut.

The app also accepts the installed PWA's GET share target. All senders feed the same Add recipe inbox. Signed-in editors share a household queue; signed-out users have a browser-only queue. Recipe edits in progress use Weekwise's existing device-local saved drafts. Links are removed from the queue when a reviewed recipe is saved or someone explicitly removes the link.

## Rebuilding the downloads

Run from the project root after changing the senders:

```sh
zip -qjX public/weekwise-recipe-sender.zip extension/recipe-sender/{manifest.json,popup.html,popup.js,background.js,inbox.js}
node extension/recipe-sender/shortcut.mjs | plutil -convert binary1 -o /tmp/weekwise-unsigned.shortcut -
shortcuts sign --mode anyone --input /tmp/weekwise-unsigned.shortcut --output "public/Send to Weekwise.shortcut"
```

Signing uses macOS and Apple's signing service. The two downloads target the production origin, not the local preview. If the origin changes, update both senders before rebuilding them.

Run `node scripts/test-apple-recipe-shortcut.mjs` to check the Shortcuts input connections and the recipe inbox handoff. Updating the download does not update installed copies: replace the shortcut on the iPhone. To test, share one recipe and choose Just send. Check the receipt and the inbox on another device in the same household. Then run the shortcut from its tile, select two recipe tabs and choose Send and open Weekwise; both links should already be in the inbox.
