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
  sel.onchange = () => chrome.storage.local.set({ lang: sel.value });
  api.onchange = async () => { await chrome.storage.local.set({ apiUrl: api.value.trim() }); check(); };

  async function check() {
    status.className = "status";
    status.textContent = "Checking server…";
    const res = await new Promise((r) => chrome.runtime.sendMessage({ type: "health" }, r));
    if (!res || res.error) {
      status.className = "status bad";
      status.textContent = "Server not reachable. Voice still works using form labels only. Start it with: docker compose up";
    } else if (!res.llm) {
      status.className = "status warn";
      status.textContent = "Server OK. AI key not set — using the built-in form reader and site context files.";
    } else {
      status.className = "status ok";
      status.textContent = `Server OK. AI summarizer on (${res.model}).`;
    }
  }
  check();
})();
