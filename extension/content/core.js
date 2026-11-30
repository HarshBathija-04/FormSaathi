// FormSaathi core: shared namespace, storage and API bridge.
// Works both as a Chrome extension content script and in "demo mode" (scripts injected by a demo page).
(() => {
  if (window.FS) return;
  const isExtension = typeof chrome !== "undefined" && !!(chrome.runtime && chrome.runtime.id);
  const FS = (window.FS = { isExtension, version: "0.1.0" });

  // Only preferences (language, speaking speed) are remembered. No answers are ever stored.
  FS.store = {
    async getPref(key) {
      try {
        if (isExtension) return (await chrome.storage.local.get(key))[key] ?? null;
        return localStorage.getItem("formsaathi." + key);
      } catch { return null; }
    },
    async setPref(key, value) {
      try {
        if (isExtension) await chrome.storage.local.set({ [key]: value });
        else localStorage.setItem("formsaathi." + key, String(value));
      } catch { /* preference is optional */ }
    },
    async getLang() {
      try {
        if (isExtension) return (await chrome.storage.local.get("lang")).lang || null;
        return localStorage.getItem("formsaathi.lang");
      } catch { return null; }
    },
    async setLang(lang) {
      try {
        if (isExtension) await chrome.storage.local.set({ lang });
        else localStorage.setItem("formsaathi.lang", lang);
      } catch { /* preference is optional */ }
    },
  };

  function apiBase() {
    return (window.FORMSAATHI_API || "http://localhost:8080").replace(/\/$/, "");
  }

  async function viaBackground(type, payload) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type, payload }, (res) => {
          if (chrome.runtime.lastError) resolve({ error: chrome.runtime.lastError.message });
          else resolve(res || { error: "no response" });
        });
      } catch (e) { resolve({ error: String(e) }); }
    });
  }

  async function direct(path, body) {
    try {
      const res = await fetch(apiBase() + path, body
        ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
        : {});
      return await res.json();
    } catch (e) { return { error: String(e) }; }
  }

  FS.api = {
    // Sends ONLY website text + form structure. Never user speech or typed answers.
    summarize: (payload) => (isExtension ? viaBackground("summarize", payload) : direct("/api/summarize", payload)),
    health: () => (isExtension ? viaBackground("health") : direct("/api/health")),
  };

  FS.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  FS.log = (...a) => console.debug("[FormSaathi]", ...a);
})();
