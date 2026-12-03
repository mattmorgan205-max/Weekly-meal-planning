# Recipe sharing

These optional senders open the live Weekwise site with the selected URLs in a fragment. No account keys, page content or browsing history are sent. Weekwise asks where to keep the links before storing them. Installing the ASDA Helper is not required.

The Safari shortcut accepts share-sheet input. When run without input, it finds Safari tabs, asks which to send, and uses only those tabs' URLs. The Chromium popup requests highlighted tabs in the current window only. Its tabs permission is needed for their URLs; it has no host permissions or background script.

The share sheet supplies page addresses, not Safari page documents. Both the share-sheet path and the tab picker put the addresses in the same named variable before opening Weekwise. Unless the user cancels, even an empty handoff opens the inbox so the user can see that no links were received. If an older copy silently stays on the recipe, replace it rather than editing the last action.

The app also accepts the installed PWA's GET share target. All senders feed the same Add recipe inbox. Signed-in editors share a household queue; signed-out users have a browser-only queue. Recipe edits in progress use Weekwise's existing device-local saved drafts. Links are removed from the queue when a reviewed recipe is saved or someone explicitly removes the link.

## Rebuilding the downloads

Run from the project root after changing the senders:

```sh
zip -qjX public/weekwise-recipe-sender.zip extension/recipe-sender/{manifest.json,popup.html,popup.js}
plutil -convert binary1 -o /tmp/weekwise-unsigned.shortcut extension/recipe-sender/shortcut.json
shortcuts sign --mode anyone --input /tmp/weekwise-unsigned.shortcut --output "public/Send to Weekwise.shortcut"
```

Signing uses macOS and Apple's signing service. The two downloads target the production origin, not the local preview. If the origin changes, update both senders and the shortcut text attachment offset before rebuilding them.

Run `node scripts/test-apple-recipe-shortcut.mjs` to check the Shortcuts input connections and the recipe inbox handoff. Updating the download does not update installed copies: open the new file on the iPhone and replace the existing shortcut. To smoke-test on a phone, share one Safari page, then run the shortcut from its tile and select two tabs. Check the inbox preview before adding the links.
