const destination = "https://weekly-meal-planning-alpha.vercel.app/";
const send = document.querySelector("#send");
const status = document.querySelector("#summary");
let urls = [];
async function loadTabs() {
  const tabs = await chrome.tabs.query({ currentWindow: true, highlighted: true });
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
  status.textContent = urls.length > 40 ? "Select up to 40 recipe tabs at a time." : urls.length ? `${urls.length} selected. Ctrl-click (Mac: Command-click) tabs to select several.` : "Select at least one recipe webpage.";
  send.disabled = !urls.length || urls.length > 40;
}
send.addEventListener("click", async () => {
  send.disabled = true;
  try { await chrome.tabs.create({ url: destination + "#share=" + encodeURIComponent(urls.join("\n")) }); window.close(); }
  catch { status.textContent = "Weekwise could not be opened. Please try again."; send.disabled = false; }
});
loadTabs().catch(() => { status.textContent = "The selected tabs could not be read. Reopen this button on a recipe page."; });
