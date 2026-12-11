"use strict";
importScripts("background.js");
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage().catch((error) => {
    console.warn("Could not open the Weekwise Asda Helper tab:", error.message);
}));
(() => {
    chrome.runtime.onConnect.addListener((port) => {
        if (port.name !== "weekwise-basket")
            return;
        let senderUrl;
        try {
            senderUrl = new URL(port.sender.url);
        }
        catch {
            return port.disconnect();
        }
        if (port.sender.id !== chrome.runtime.id || port.sender.frameId !== 0 ||
            !(senderUrl.origin === "https://www.asda.com" && /^\/groceries\/(trolley|basket|cart)(\/|$)/i.test(senderUrl.pathname) ||
                senderUrl.origin === "https://groceries.asda.com" && /^\/(?:groceries\/)?(trolley|basket|cart)(\/|$)/i.test(senderUrl.pathname)))
            return port.disconnect();
        let used = false;
        port.onMessage.addListener(async (msg) => {
            if (used)
                return;
            used = true;
            const send = (data) => { try {
                port.postMessage(data);
            }
            catch { } };
            try {
                const { queue } = await chrome.storage.local.get("queue");
                if (!queue || queue.createdAt !== msg.shop)
                    return send({ status: "stale" });
                if (!queue.householdId)
                    return send({ status: "household" });
                if (msg.action === "add") {
                    const item = queue.items.find(i => i.itemId === msg.item);
                    if (!item || !msg.product || !Number.isSafeInteger(msg.count) || msg.count < 1 || msg.count > 20)
                        return send({ status: "invalid" });
                    const tab = await chrome.tabs.create({ url: "https://groceries.asda.com/search/" + encodeURIComponent(item.name), active: false });
                    try {
                        for (let i = 0; i < 12; i++) {
                            await new Promise(resolve => setTimeout(resolve, 500));
                            const ready = await chrome.tabs.sendMessage(tab.id, { type: "CHECK_ADD_TARGET", itemId: item.itemId, candidate: msg.product }, { frameId: 0 }).catch(() => null);
                            if (!ready?.ok)
                                continue;
                            if ((await chrome.storage.local.get("queue")).queue?.createdAt !== msg.shop)
                                return send({ status: "stale" });
                            const result = await chrome.tabs.sendMessage(tab.id, { type: "APPLY_ADD_TARGET", itemId: item.itemId, candidate: msg.product,
                                payload: { count: msg.count, shop: msg.shop } }, { frameId: 0 });
                            return send({ status: result?.ok ? "applied" : "unconfirmed" });
                        }
                        return send({ status: "unconfirmed" });
                    }
                    finally {
                        await chrome.tabs.remove(tab.id).catch(() => { });
                    }
                }
                const patterns = chrome.runtime.getManifest().content_scripts.find((s) => s.js.includes("build/app-content.js")).matches;
                const source = new URL(queue.sourceUrl).origin;
                if (source === "null")
                    return send({ status: "household" });
                const tabs = await chrome.tabs.query({ url: patterns });
                for (const tab of tabs) {
                    if (!tab.url || new URL(tab.url).origin !== source)
                        continue;
                    const householdId = queue.householdId;
                    const probe = await chrome.tabs.sendMessage(tab.id, { type: "BASKET_HOUSEHOLD", householdId }, { frameId: 0 }).catch(() => null);
                    if (!probe?.matches)
                        continue;
                    return send(await chrome.tabs.sendMessage(tab.id, { type: "CHECK_WITH_GEMINI", householdId, basket: msg.basket }, { frameId: 0 }));
                }
                send({ status: "household" });
            }
            catch {
                send({ status: "unavailable" });
            }
        });
    });
})();
