// Shared by every app page: offline support, the FormSaathi voice assistant on form pages, and kiosk mode.
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/app/sw.js", { scope: "/app/" }).catch(() => {});

// Kiosk (shared reception-desk screen): set once by /app/kiosk, kept for this tab only
const KIOSK = sessionStorage.getItem("formsaathi.kiosk") === "1";
if (KIOSK) {
  document.documentElement.classList.add("kiosk");
  // someone walked away: after 2 idle minutes, wipe their answers and go back to the start screen
  let idle;
  const reset = () => { clearTimeout(idle); idle = setTimeout(() => { sessionStorage.removeItem("formsaathi.filled"); location.href = "/app/kiosk"; }, 120000); };
  // "input" too: voice answers fill fields with no touch or key, and must not count as idle
  ["pointerdown", "keydown", "input"].forEach((e) => addEventListener(e, reset, true));
  if (!/\/kiosk$/.test(location.pathname)) reset();
}

// Loads the same scripts as the extension (extension/content/*.js) once the page's form exists.
function startAssistant() {
  const form = document.querySelector("form");
  if (!form || form.dataset.fs) return;
  form.dataset.fs = "1";
  // answers go to the result page through this tab's memory only: never in a URL, a log or a cache
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    sessionStorage.setItem("formsaathi.filled", JSON.stringify([...new FormData(form)]));
    location.href = "/app/done";
  });
  window.FORMSAATHI_PROMPT = true; // show "Form detected — fill it by speaking?" instead of opening straight away
  const s = document.createElement("script");
  s.src = "/ext/demo-loader.js";
  document.body.appendChild(s);
}
startAssistant();

// Pages without a form still get the floating FormSaathi mic, so it is always one tap away:
// tapping it offers the forms (on form pages the assistant's own mic takes this place).
if (!document.querySelector("form") && !KIOSK && !/\/scan$/.test(location.pathname)) {
  const css = document.createElement("style");
  css.textContent = `.fs-bub{position:fixed;right:16px;bottom:16px;width:64px;height:64px;border-radius:50%;border:1px solid #1A1A1A;background:#FFFDF9;color:#1A1A1A;display:grid;place-items:center;box-shadow:0 4px 12px rgba(26,26,26,.25);z-index:9;cursor:pointer}
  .fs-sheet{position:fixed;right:16px;bottom:92px;width:280px;max-width:calc(100vw - 32px);background:#FFFDF9;border:1px solid #1A1A1A;border-radius:18px;padding:8px;box-shadow:0 8px 24px rgba(26,26,26,.18);z-index:9}
  .fs-sheet a{display:flex;gap:10px;align-items:center;min-height:48px;padding:0 12px;border-radius:12px;color:#1A1A1A;text-decoration:none;font-weight:600}
  .fs-sheet a:hover{background:#F0D7FF}`;
  document.head.appendChild(css);
  const sheet = Object.assign(document.createElement("nav"), { className: "fs-sheet", hidden: true, ariaLabel: "Fill a form" });
  sheet.innerHTML = '<a href="/app/scan">📷 Scan a paper form</a><a href="/app/bank">🏦 Open a bank account</a><a href="/app/hospital">🏥 Hospital registration</a><a href="/app/explain">📖 Explain a document</a>';
  const bub = Object.assign(document.createElement("button"), { className: "fs-bub", ariaLabel: "FormSaathi: fill a form by voice" });
  bub.setAttribute("aria-expanded", "false");
  bub.innerHTML = '<img src="/favicon.png" alt="" width="38" height="38" style="display:block">'; // the FormSaathi favicon mark
  bub.onclick = () => { sheet.hidden = !sheet.hidden; bub.setAttribute("aria-expanded", String(!sheet.hidden)); };
  document.body.append(sheet, bub);
}

  // phone photos are large: shrink to 1600px JPEG before upload
function shrink(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

