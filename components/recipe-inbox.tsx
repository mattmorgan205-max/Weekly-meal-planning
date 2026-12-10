"use client";

import { useState } from "react";
import { ArrowRight, Download, Inbox, Link as LinkIcon, Pause, SkipForward, Trash2 } from "lucide-react";
import type { sharedLinks } from "@/lib/recipe-inbox";
import { getSupabaseClient } from "@/lib/supabase-client";

function ShortcutPairing({ householdId }: { householdId: string }) {
  const [key, setKey] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function configure(revoke: boolean) {
    setBusy(true); setMessage(""); setKey("");
    try {
      const client = getSupabaseClient();
      if (!client) throw new Error();
      const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
      const secret = revoke ? "" : hex(crypto.getRandomValues(new Uint8Array(32)));
      const hash = revoke ? null : hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret))));
      const { error } = await client.rpc("set_shortcut_inbox_key", { target: householdId, key_hash: hash });
      if (error) throw error;
      setKey(secret); setMessage(revoke ? "Shortcut key revoked." : "Enter this private key when installing the shortcut.");
    } catch { setMessage("Could not update the key. Check your connection and that shortcut sharing is enabled for this household."); }
    finally { setBusy(false); }
  }
  return <div>
    <div className="button-row">
      <button type="button" className="text-button compact-button" disabled={busy} onClick={() => configure(false)}>Create or replace my shortcut key</button>
      <button type="button" className="text-button compact-button" disabled={busy} onClick={() => configure(true)}>Revoke my key</button>
    </div>
    {key && <label>Shortcut key<input readOnly value={key} onFocus={e => e.currentTarget.select()} /></label>}
    {key && <button type="button" className="text-button compact-button" onClick={async () => {
      try { await navigator.clipboard.writeText(key); setMessage("Key copied."); } catch { setMessage("Select and copy the key above."); }
    }}>Copy key</button>}
    <small role="status">{message}</small>
  </div>;
}

export function RecipeInboxPanel({ urls, incoming, destination, writable, readOnly, pairingHousehold, browserTransfer, inLibrary, batch, busy, message, onCollect, onDismiss, onReview, onRemove, onPause, onSkip, onSignIn }: {
  urls: string[]; incoming: ReturnType<typeof sharedLinks> | null; destination: string; writable: boolean;
  readOnly: boolean; pairingHousehold?: string; inLibrary: Set<string>; batch: {current: number; total: number; url: string} | null;
  browserTransfer?: { count: number; move: () => Promise<void> };
  busy: boolean; message: string; onCollect: (urls: string[]) => void; onDismiss: () => void;
  onReview: (urls: string[]) => void; onRemove: (url: string) => void; onPause: () => void; onSkip: () => void; onSignIn?: () => void;
}) {
  const [showLinks, setShowLinks] = useState(true);
  const [moving, setMoving] = useState(false);
  const fresh = incoming?.urls.filter(url => !urls.includes(url) && !inLibrary.has(url)) ?? [];
  return <section className="recipe-inbox" aria-label="Recipe inbox">
    <div className="inbox-bar"><h2><Inbox size={19}/> Recipe inbox <small>{urls.length}</small></h2>
      {!batch && urls.length > 0 && <button type="button" className="primary-button compact-button" disabled={!writable || busy} onClick={() => onReview(urls)}>Review batch <ArrowRight size={15}/></button>}
      {urls.length > 0 && !batch && <button type="button" className="text-button compact-button" aria-expanded={showLinks} onClick={() => setShowLinks(!showLinks)}>{showLinks ? "Hide links" : "Show links"}</button>}
      <details className="inbox-setup"><summary>Set up sharing</summary>
        <dl>
          <dt>iPhone, iPad or Mac Safari</dt><dd>
            {pairingHousehold ? <><p>Both options save directly to {destination}. Reuse your current shortcut key or create a new one. Replacing the key disconnects your previous shortcut for this household.</p><ShortcutPairing key={pairingHousehold} householdId={pairingHousehold}/></> : <p>Sign in as a household editor to create the key required for both options.</p>}
            <a href="/Send%20to%20Weekwise.shortcut?v=5" download><Download size={14}/> Install the Weekwise shortcut</a>. Replace any older copy and paste the key during setup. Share from Safari or run the shortcut to select several tabs, then choose Just send or Send and open Weekwise.</dd>
          <dt>Android Chrome</dt><dd>Install Weekwise from Chrome's menu. From a recipe page choose Share → Weekwise. You can share more pages before reviewing.</dd>
          <dt>Desktop Chrome or Edge</dt><dd><a href="/weekwise-recipe-sender.zip?v=1.1.0" download><Download size={14}/> Download the recipe tab sender</a>. Unzip it, open your browser's Extensions page, turn on Developer mode and choose Load unpacked. Select the unzipped folder. Ctrl-click tabs (Command-click on Mac), then choose Just send or Send and open Weekwise. Both save directly to the inbox.</dd>
        </dl>
        <p>Sign in to the same Weekwise household on both devices to share an inbox.</p>
      </details>
    </div>
    {browserTransfer && <p>{browserTransfer.count} {browserTransfer.count === 1 ? "link was" : "links were"} saved in this browser while signed out.{" "}
      <button type="button" className="text-button compact-button" disabled={busy || moving || !writable} onClick={async () => {
        setMoving(true);
        try { await browserTransfer.move(); } finally { setMoving(false); }
      }}><Inbox size={14}/> Move to {destination}</button></p>}
    {incoming && <div className="inbox-incoming"><strong>{incoming.urls.length ? `Send to ${destination}?` : "No recipe links found"}</strong>
      <ul>{incoming.urls.map(url => <li key={url}><a href={url} target="_blank" rel="noreferrer">{displayLink(url)}</a> {inLibrary.has(url) ? "(already in recipes)" : urls.includes(url) ? "(already in inbox)" : ""}</li>)}</ul>
      {incoming.extra > 0 && <p>Only the first 40 links are shown. Send the other {incoming.extra} separately.</p>}
      <div className="button-row">{fresh.length > 0 && <button type="button" disabled={!writable} className="primary-button compact-button" onClick={() => onCollect(fresh)}><Inbox size={15}/> Add {fresh.length} {fresh.length === 1 ? "link" : "links"} to inbox</button>}
      {onSignIn && <button type="button" className="text-button compact-button" onClick={onSignIn}>Sign in for household inbox</button>}
      <button type="button" className="text-button compact-button" onClick={onDismiss}>{fresh.length ? "Cancel" : "Done"}</button></div>
    </div>}
    {readOnly && <p>Only household editors can add or review links.</p>}
    {!!message && <p role="status">{message}</p>}
    {batch && <div className="inbox-bar inbox-progress"><strong>Reviewing {batch.current} of {batch.total}</strong><a href={batch.url} target="_blank" rel="noreferrer">{displayLink(batch.url)}</a>
      <button type="button" className="text-button compact-button" disabled={busy} onClick={onSkip}><SkipForward size={15}/> Skip for now</button>
      <button type="button" className="text-button compact-button" disabled={busy} onClick={onPause}><Pause size={15}/> Pause</button></div>}
    {!batch && showLinks && urls.length > 0 && <ul className="inbox-links">{urls.map(url => <li key={url}><LinkIcon size={14}/><a href={url} rel="noreferrer" target="_blank">{displayLink(url)}</a>
      <button type="button" className="text-button compact-button" disabled={!writable || busy} onClick={() => onReview([url])}>Review</button>
      <button type="button" className="icon-button danger" title={`Remove ${displayLink(url)} from inbox`} disabled={!writable || busy} onClick={() => onRemove(url)}><Trash2 size={15}/></button></li>)}</ul>}
  </section>;
}
function displayLink(url: string) { return url.replace(/^https?:\/\/(www\.)?/, ""); }
