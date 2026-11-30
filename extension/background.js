// FormSaathi background service worker.
// Relays summarizer calls to the FormSaathi server (avoids page CORS).
// Payloads contain website text and form structure only — never the user's answers.

const DEFAULT_API = "http://localhost:8080";

async function apiBase() {
  const { apiUrl } = await chrome.storage.local.get("apiUrl");
  return (apiUrl || DEFAULT_API).replace(/\/$/, "");
}

async function call(path, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 60000);
  try {
    const res = await fetch((await apiBase()) + path, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    return await res.json();
  } catch (e) {
    return { error: `FormSaathi server not reachable (${e.message || e})` };
  } finally {
    clearTimeout(timer);
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "summarize") call("/api/summarize", msg.payload).then(sendResponse);
  else if (msg?.type === "health") call("/api/health").then(sendResponse);
  else return false;
  return true; // async response
});
