// FormSaathi entry: detect forms automatically and show the floating mic. No per-form setup.
(() => {
  const FS = window.FS;
  if (FS.started || document.documentElement.dataset.formsaathi) return;
  FS.started = true;
  document.documentElement.dataset.formsaathi = FS.isExtension ? "extension" : "demo";

  let mounted = false;
  function looksLikeForm() {
    const { fields } = FS.scanner.scan();
    const visible = fields.filter((f) => FS.scanner.isVisible(f.type === "radio" ? f.els[0] : f.el));
    // a lone search box is not a form worth helping with
    return visible.length >= 2;
  }

  async function mountIfForm() {
    if (mounted || !looksLikeForm()) return;
    mounted = true;
    const lang = (await FS.store.getPref("lang")) || "hi";
    FS.ui.mount(FS.agent.handlers, lang);
    FS.agent.state.lang = lang;
    const rate = await FS.store.getPref("rate");
    if (rate) FS.voice.setRate(rate);
    FS.ui.setRate(FS.voice.getRate());
    FS.log("form detected, mic ready");
    // Offer help straight away ("Form detected — fill it by speaking?"), unless this is a tiny form
    // (a login box) or the person already said "Not now" on this page in this tab.
    const prompt = FS.isExtension || window.FORMSAATHI_PROMPT;
    let later = null;
    try { later = sessionStorage.getItem("formsaathi.later"); } catch {}
    if (prompt && later !== location.pathname && FS.scanner.scan().fields.filter((f) => FS.scanner.isVisible(f.type === "radio" ? f.els[0] : f.el)).length >= 3) FS.ui.detected();
  }

  mountIfForm();
  // Forms that appear later (single-page apps, multi-step forms). This runs on every page, so it
  // is kept light: it checks at most 30 times, stops after 2 minutes, and skips hidden tabs.
  let timer = null, checks = 0;
  const started = Date.now();
  const mo = new MutationObserver(() => {
    if (mounted || checks >= 30 || Date.now() - started > 120000) { mo.disconnect(); clearTimeout(timer); return; }
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (document.hidden) return; // checked again on the next change once the tab is visible
      checks++;
      mountIfForm();
    }, 700);
  });
  mo.observe(document.body || document.documentElement, { childList: true, subtree: true });

  // Demo mode: open straight away (the user clicked "Try FormSaathi")
  if (!FS.isExtension && !window.FORMSAATHI_PROMPT) setTimeout(() => { if (mounted) FS.agent.handlers.onMic(); }, 300);
})();
