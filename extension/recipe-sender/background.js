const destination = "https://weekly-meal-planning-alpha.vercel.app/";

function isWeekwise(tab) {
  return tab.url === destination && !tab.pendingUrl && !tab.discarded && !tab.frozen;
}

function waitForLoad(id) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => finish(false), 10000);
    function finish(loaded) {
      clearTimeout(timeout);
      chrome.tabs.onUpdated.removeListener(updated);
      chrome.tabs.onRemoved.removeListener(removed);
      if (loaded) resolve();
      else reject(new Error("Weekwise did not load"));
    }
    function updated(tabId, change, tab) {
      if (tabId === id && change.status === "complete") finish(isWeekwise(tab));
    }
    function removed(tabId) {
      if (tabId === id) finish(false);
    }
    chrome.tabs.onUpdated.addListener(updated);
    chrome.tabs.onRemoved.addListener(removed);
    chrome.tabs.get(id).then(tab => updated(id, tab, tab), () => finish(false));
  });
}

async function findInbox(windowId) {
  const tabs = await chrome.tabs.query({ windowId, url: destination + "*" });
  for (const tab of tabs.sort((a, b) => b.lastAccessed - a.lastAccessed)) {
    if (!isWeekwise(tab) || tab.status !== "complete") continue;
    try {
      const check = await chrome.tabs.sendMessage(tab.id, { type: "inbox-check" }, { frameId: 0 });
      if (check?.ready) return { id: tab.id, temporary: false };
    } catch {
      // A tab opened before the extension was installed has no receiver.
    }
  }
  const tab = await chrome.tabs.create({ windowId, url: destination, active: false });
  await waitForLoad(tab.id);
  return { id: tab.id, temporary: true };
}

async function send({ windowId, urls, open }) {
  const { id, temporary } = await findInbox(windowId);
  const result = await chrome.tabs.sendMessage(id, { type: "inbox-deliver", urls, open }, { frameId: 0 });
  if (!result?.ok) return result ?? { ok: false, message: "Check Weekwise and retry." };
  // Do not close an existing tab, a tab the user took over, or a pending sync.
  try {
    const tab = await chrome.tabs.get(id);
    if (isWeekwise(tab)) {
      if (open) await chrome.tabs.update(id, { active: true });
      else if (temporary && !tab.active && !tab.pinned) await chrome.tabs.remove(id);
    }
  } catch {
    // A tab closing after the receipt doesn't invalidate a successful save.
  }
  return result;
}

// Finish the handoff even when the user closes the popup while it is running.
chrome.runtime.onMessage.addListener((request, sender, respond) => {
  if (sender.url !== chrome.runtime.getURL("popup.html") || request?.type !== "send-recipes") return;
  send(request).then(respond, () => respond({
    ok: false, message: "Could not confirm delivery. Check site access, refresh Weekwise and try again."
  }));
  return true;
});
