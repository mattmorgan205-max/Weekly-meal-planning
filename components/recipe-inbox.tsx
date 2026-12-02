"use client";

import { useState } from "react";
import { ArrowRight, Download, Inbox, Link as LinkIcon, Pause, SkipForward, Trash2 } from "lucide-react";
import type { sharedLinks } from "@/lib/recipe-inbox";

export function RecipeInboxPanel({ urls, incoming, destination, writable, readOnly, inLibrary, batch, busy, message, onCollect, onDismiss, onReview, onRemove, onPause, onSkip, onSignIn }: {
  urls: string[]; incoming: ReturnType<typeof sharedLinks> | null; destination: string; writable: boolean;
  readOnly: boolean; inLibrary: Set<string>; batch: {current: number; total: number; url: string} | null;
  busy: boolean; message: string; onCollect: (urls: string[]) => void; onDismiss: () => void;
  onReview: (urls: string[]) => void; onRemove: (url: string) => void; onPause: () => void; onSkip: () => void; onSignIn?: () => void;
}) {
  const [showLinks, setShowLinks] = useState(false);
  const fresh = incoming?.urls.filter(url => !urls.includes(url) && !inLibrary.has(url)) ?? [];
  return <section className="recipe-inbox" aria-label="Recipe inbox">
    <div className="inbox-bar"><h2><Inbox size={19}/> Recipe inbox <small>{urls.length}</small></h2>
      {!batch && urls.length > 0 && <button type="button" className="primary-button compact-button" disabled={!writable || busy} onClick={() => onReview(urls)}>Review batch <ArrowRight size={15}/></button>}
      {urls.length > 0 && !batch && <button type="button" className="text-button compact-button" aria-expanded={showLinks} onClick={() => setShowLinks(!showLinks)}>{showLinks ? "Hide links" : "Show links"}</button>}
      <details className="inbox-setup"><summary>Set up sharing</summary>
        <dl>
          <dt>iPhone, iPad or Mac Safari</dt><dd><a href="/Send%20to%20Weekwise.shortcut" download><Download size={14}/> Install the Weekwise shortcut</a>. Open the download in Shortcuts and choose Add Shortcut. For one page, choose Share → Send to Weekwise. For several open Safari tabs, run Send to Weekwise from the Shortcuts app and select the tabs together.</dd>
          <dt>Android Chrome</dt><dd>Install Weekwise from Chrome's menu. From a recipe page choose Share → Weekwise. You can share more pages before reviewing.</dd>
          <dt>Desktop Chrome or Edge</dt><dd><a href="/weekwise-recipe-sender.zip" download><Download size={14}/> Download the recipe tab sender</a>. Unzip it, open your browser's Extensions page, turn on Developer mode and choose Load unpacked. Select the unzipped folder. Ctrl-click tabs (Command-click on Mac), then open the sender and choose Open Weekwise inbox.</dd>
        </dl>
        <p>The downloads open the live Weekwise app. Sign in to the same household on both devices to share an inbox.</p>
      </details>
    </div>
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
    {!batch && showLinks && <ul className="inbox-links">{urls.map(url => <li key={url}><LinkIcon size={14}/><a href={url} rel="noreferrer" target="_blank">{displayLink(url)}</a>
      <button type="button" className="text-button compact-button" disabled={!writable || busy} onClick={() => onReview([url])}>Review</button>
      <button type="button" className="icon-button danger" title={`Remove ${displayLink(url)} from inbox`} disabled={!writable || busy} onClick={() => onRemove(url)}><Trash2 size={15}/></button></li>)}</ul>}
  </section>;
}
function displayLink(url: string) { return url.replace(/^https?:\/\/(www\.)?/, ""); }
