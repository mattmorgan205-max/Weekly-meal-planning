"use strict";
(() => {
    const appSource = "weekwise-meal-planner";
    const extensionSource = "weekwise-asda-helper-extension";
    const invalidContextMessage = "Asda Helper was reloaded. Refresh this Weekwise tab, then click Send to Asda Helper again.";
    function safePostMessage(type, payload) {
        try {
            window.postMessage({
                source: extensionSource,
                type,
                payload
            }, "*");
        }
        catch {
        }
    }
    function postImportResult(payload) {
        safePostMessage("ASDA_HELPER_IMPORT_RESULT", payload);
    }
    function extensionContextReady() {
        try {
            return Boolean(chrome?.runtime?.id);
        }
        catch {
            return false;
        }
    }
    window.addEventListener("message", (event) => {
        if (event.source !== window || event.origin !== window.location.origin)
            return;
        const message = event.data;
        if (!message || message.source !== appSource || !message.payload)
            return;
        if (!extensionContextReady()) {
            postImportResult({ error: invalidContextMessage });
            return;
        }
        if (message.type === "ASDA_HELPER_SYNC_ITEM") {
            try {
                const payload = message.payload;
                chrome.runtime.sendMessage({ type: "SYNC_ITEM_STATUS", ...payload }, () => {
                    void chrome.runtime.lastError;
                });
            }
            catch {
            }
            return;
        }
        if (message.type !== "ASDA_HELPER_IMPORT_QUEUE")
            return;
        const queue = message.payload;
        try {
            chrome.runtime.sendMessage({ type: "IMPORT_QUEUE", queue }, (response) => {
                const runtimeError = chrome.runtime.lastError?.message;
                const itemCount = response?.state?.queue?.items.length ?? queue.items.length ?? 0;
                postImportResult(response?.ok
                    ? { itemCount }
                    : { error: runtimeError?.includes("Extension context invalidated") ? invalidContextMessage : response?.error ?? runtimeError ?? "Asda Helper could not import this list." });
            });
        }
        catch (error) {
            postImportResult({
                error: error instanceof Error && error.message.includes("Extension context invalidated") ? invalidContextMessage : "Asda Helper could not import this list."
            });
        }
    });
    if (!extensionContextReady())
        return;
    chrome.runtime.onMessage.addListener((message, sender, reply) => {
        if (sender.id !== chrome.runtime.id || !["BASKET_HOUSEHOLD", "CHECK_WITH_GEMINI"].includes(message.type ?? ""))
            return;
        const matches = !!message.householdId && document.querySelector("main[data-asda-household]")?.dataset.asdaHousehold === message.householdId;
        if (message.type === "BASKET_HOUSEHOLD" || !matches) {
            reply({ matches, status: "forbidden" });
            return;
        }
        const id = crypto.randomUUID();
        const done = (result) => { clearTimeout(timer); window.removeEventListener("message", receive); reply(result); };
        const receive = (event) => {
            if (event.source === window && event.origin === location.origin && event.data?.source === appSource &&
                event.data.type === "ASDA_GEMINI_RESPONSE" && event.data.id === id)
                done(event.data.result);
        };
        const timer = window.setTimeout(() => done({ status: "timeout" }), 40000);
        window.addEventListener("message", receive);
        window.postMessage({ source: extensionSource, type: "ASDA_GEMINI_REQUEST", id, householdId: message.householdId, basket: message.basket }, location.origin);
        return true;
    });
    try {
        chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
            if (message.type !== "APPLY_UPDATE")
                return;
            safePostMessage("ASDA_HELPER_UPDATE_ITEM", message.payload);
            sendResponse({ ok: true });
        });
    }
    catch {
        postImportResult({ error: invalidContextMessage });
    }
})();
