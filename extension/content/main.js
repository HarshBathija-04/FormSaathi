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
  }

  mountIfForm();
  // Forms that appear later (single-page apps, multi-step forms)
  let timer = null;
  const mo = new MutationObserver(() => {
    if (mounted) { mo.disconnect(); return; }
    clearTimeout(timer);
    timer = setTimeout(mountIfForm, 700);
  });
  mo.observe(document.body || document.documentElement, { childList: true, subtree: true });

  // Demo mode: open straight away (the user clicked "Try FormSaathi")
  if (!FS.isExtension) setTimeout(() => { if (mounted) FS.agent.handlers.onMic(); }, 300);
})();
