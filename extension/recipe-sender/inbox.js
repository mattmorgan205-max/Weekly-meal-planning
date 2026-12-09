// This bridge runs only on Weekwise. The app may still be loading the signed-in
// household, so wait for its listener before considering the request accepted.
chrome.runtime.onMessage.addListener((request, sender, respond) => {
  if (sender.id !== chrome.runtime.id || sender.tab || location.pathname !== "/" || location.hash || location.search) return;
  if (request.type === "inbox-check") {
    respond({ ready: true });
    return;
  }
  if (request.type !== "inbox-deliver") return;
  const id = crypto.randomUUID();
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const timeout = setTimeout(() => finish({ ok: false, message: "Weekwise did not confirm delivery. Refresh Weekwise and retry." }), 18000);
  function finish(receipt) {
    controller.abort();
    clearTimeout(timeout);
    respond(receipt);
  }
  function send() {
    const event = new CustomEvent("weekwise:inbox-send", {
      cancelable: true, detail: { id, urls: request.urls, open: request.open }
    });
    if (!window.dispatchEvent(event)) window.removeEventListener("weekwise:inbox-ready", send);
  }
  window.addEventListener("weekwise:inbox-result", event => {
    if (event.detail?.id === id) finish({ ok: event.detail.ok === true, message: event.detail.message });
  }, options);
  window.addEventListener("weekwise:inbox-ready", send, options);
  send();
  return true;
});
