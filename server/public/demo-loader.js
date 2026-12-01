// "Try without installing" — loads the same FormSaathi scripts into a demo page.
// Used by the demo websites and the live link; the real product is the Chrome extension.
(() => {
  if (document.documentElement.dataset.formsaathi) {
    alert("FormSaathi is already running on this page — tap the orange mic.");
    return;
  }
  const me = document.currentScript || [...document.scripts].find((s) => /demo-loader\.js/.test(s.src));
  const base = new URL(".", me.src).href; // …/ext/
  window.FORMSAATHI_API = new URL("..", base).href.replace(/\/$/, "");
  const files = ["core", "i18n", "scanner", "parser", "context", "voice", "ui", "agent", "main"];
  (async () => {
    for (const f of files) {
      await new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = `${base}content/${f}.js`;
        s.onload = resolve;
        s.onerror = reject;
        document.head.appendChild(s);
      });
    }
  })().catch((e) => alert("Could not load FormSaathi: " + e));
})();
