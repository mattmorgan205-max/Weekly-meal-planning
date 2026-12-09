const destination = "https://weekly-meal-planning-alpha.vercel.app/";
const actions = document.querySelectorAll("button");
const status = document.querySelector("#summary");
let urls = [];
let windowId;
function enableActions(enabled) {
  for (const button of actions) button.setAttribute("aria-disabled", String(!enabled));
}
async function loadTabs() {
  const tabs = await chrome.tabs.query({ currentWindow: true, highlighted: true });
  windowId = tabs[0]?.windowId;
  const pages = new Map();
  for (const tab of tabs) {
    if (!tab.url || !/^https?:\/\//i.test(tab.url)) continue;
    const url = new URL(tab.url);
    if (url.username || url.password || url.origin === new URL(destination).origin) continue;
    pages.set(url.href, tab.title || url.hostname);
  }
  urls = [...pages.keys()];
  for (const title of pages.values()) {
    const li = document.createElement("li");
    li.textContent = title;
    document.querySelector("#pages").append(li);
  }
  status.textContent = urls.length > 40 ? "Select up to 40 recipe tabs at a time." : urls.length ? `${urls.length} ${urls.length === 1 ? "page" : "pages"} selected` : "Select at least one recipe webpage.";
  enableActions(urls.length > 0 && urls.length <= 40);
}
for (const button of actions) button.addEventListener("click", async () => {
  if (button.getAttribute("aria-disabled") === "true") return;
  enableActions(false);
  status.textContent = "Sending to Weekwise...";
  try {
    const result = await chrome.runtime.sendMessage({ type: "send-recipes", windowId, urls, open: button.id === "open" });
    status.textContent = result.message;
    if (!result.ok) enableActions(true);
    else if (button.id === "open") window.close();
  } catch {
    status.textContent = "Could not confirm delivery. Check Weekwise and try again.";
    enableActions(true);
  }
});
loadTabs().catch(() => { status.textContent = "The selected tabs could not be read. Reopen this button on a recipe page."; });
