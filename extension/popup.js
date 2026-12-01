// FormSaathi popup: language preference, server URL, server/AI status.
(async () => {
  const { LANGS } = window.FS.i18n;
  const sel = document.getElementById("lang");
  const api = document.getElementById("api");
  const status = document.getElementById("status");
  for (const [k, v] of Object.entries(LANGS)) sel.add(new Option(v.name, k));
  const saved = await chrome.storage.local.get(["lang", "apiUrl"]);
  sel.value = saved.lang || "hi";
  api.value = saved.apiUrl || "";
  sel.addEventListener("change", () => chrome.storage.local.set({ lang: sel.value }));

  // A server URL is only accepted as https, or http on this computer.
  function parseServer(v) {
    if (!v) return { origin: "" };
    try {
      const u = new URL(v);
      const local = ["localhost", "127.0.0.1"].includes(u.hostname);
      if (u.protocol === "https:" || (u.protocol === "http:" && local)) return { origin: u.origin, local };
    } catch { /* fall through */ }
    return null;
  }

  function show(kind, text) {
    status.className = `status ${kind}`;
    status.textContent = text;
  }

  api.addEventListener("change", () => {
    const v = api.value.trim();
    const server = parseServer(v);
    if (!server) return show("bad", "Use an https:// address, or http://localhost for a server on this computer.");
    if (!server.origin || server.local) {
      chrome.storage.local.set({ apiUrl: v }).then(check);
      return;
    }
    // Ask for access to that one server only. This must be the first call after the user's change,
    // with nothing awaited before it, or Chrome refuses it as not coming from the user.
    chrome.permissions.request({ origins: [`${server.origin}/*`] }).then(async (granted) => {
      if (!granted) return show("bad", "FormSaathi needs permission to talk to that server. The address was not saved.");
      await chrome.storage.local.set({ apiUrl: v });
      check();
    }).catch(() => show("bad", "Could not get permission for that server. The address was not saved."));
  });

  async function check() {
    show("", "Checking server…");
    let res = null;
    try { res = await chrome.runtime.sendMessage({ type: "health" }); } catch { res = null; }
    if (!res || res.error) {
      show("bad", "Server not reachable. Voice still works using form labels only. Start it with: docker compose up");
    } else if (!res.llm) {
      show("warn", "Server OK. AI key not set — using the built-in form reader and site context files.");
    } else {
      show("ok", `Server OK. AI summarizer on (${res.model}).`);
    }
  }
  check();
})();
