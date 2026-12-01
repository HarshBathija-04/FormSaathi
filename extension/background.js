// FormSaathi background service worker.
// Relays calls to the FormSaathi server (avoids page CORS): the summarizer (website text and form
// structure only) and the conversation helper (what the person said when FormSaathi couldn't tell
// what they meant; long numbers masked, secret fields never sent).
// Service workers stop when idle, so nothing is kept in variables: the server URL is read
// from storage on every call.

const DEFAULT_API = "http://localhost:8080";

async function apiBase() {
  const { apiUrl } = await chrome.storage.local.get("apiUrl");
  return (apiUrl || DEFAULT_API).replace(/\/$/, "");
}

async function call(path, body, timeout = 60000) {
  try {
    const res = await fetch((await apiBase()) + path, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout),
    });
    return await res.json();
  } catch (e) {
    return { error: `FormSaathi server not reachable (${e.message || e})` };
  }
}

const ROUTES = {
  summarize: (msg) => call("/api/summarize", msg.payload),
  converse: (msg) => call("/api/converse", msg.payload, 10000),
  health: () => call("/api/health"),
};

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  const route = ROUTES[msg?.type];
  if (!route) return false;
  (async () => sendResponse(await route(msg)))();
  return true; // keeps the channel open for the async reply
});
