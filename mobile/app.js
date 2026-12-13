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
    sessionStorage.removeItem("formsaathi.partial");
    localStorage.removeItem(key); // a finished form needs no draft
    location.href = "/app/done";
  });
  window.FORMSAATHI_PROMPT = true; // show "Form detected — fill it by speaking?" instead of opening straight away
  // Secrets are never written to a draft or printed early: the person types those at the very end.
  const secret = (el) => el.type === "password" || /otp|one-time|aadhaa?r|\bpin\b|cvv|card|password/i.test(`${el.name} ${el.id} ${el.autocomplete}`);
  const entries = () => [...new FormData(form)].filter(([k]) => { const el = form.elements[k]; return !(el && el.type && secret(el)); });
  const extra = document.createElement("div");
  extra.style.cssText = "display:flex;gap:10px;flex-wrap:wrap";
  // "Print what's filled so far": no checks, a page marked as partly filled
  const partial = Object.assign(document.createElement("button"), { type: "button", className: "btn alt", textContent: "Print what’s filled so far" });
  partial.style.flex = "1";
  partial.onclick = () => {
    sessionStorage.setItem("formsaathi.filled", JSON.stringify(entries()));
    sessionStorage.setItem("formsaathi.partial", "1");
    location.href = "/app/done";
  };
  extra.append(partial);
  // "Save draft": kept in this phone's storage only, never sent anywhere, and never on the shared kiosk
  const key = "formsaathi.draft." + (form.querySelector('[name="form"]')?.value || location.pathname);
  if (!KIOSK) {
    const save = Object.assign(document.createElement("button"), { type: "button", className: "btn alt", textContent: "Save draft on this phone" });
    save.style.flex = "1";
    save.onclick = () => { localStorage.setItem(key, JSON.stringify(entries())); save.textContent = "✓ Draft saved on this phone"; };
    extra.append(save);
    const draft = (() => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } })();
    if (draft?.length) {
      const bar = document.createElement("p");
      bar.className = "hint";
      bar.innerHTML = 'You have a saved draft of this form. <button type="button" class="btn alt" style="margin-top:8px">Continue my draft</button><button type="button" class="btn alt" style="margin-top:8px">Delete it</button>';
      const [use, del] = bar.querySelectorAll("button");
      use.onclick = () => {
        for (const [k, v] of draft) {
          const els = form.querySelectorAll(`[name="${CSS.escape(k)}"]`);
          els.forEach((el) => {
            if (el.type === "radio" || el.type === "checkbox") el.checked = el.value === v;
            else if (el.type !== "hidden") el.value = v;
            el.dispatchEvent(new Event("change", { bubbles: true }));
          });
        }
        bar.remove();
      };
      del.onclick = () => { localStorage.removeItem(key); bar.remove(); };
      form.before(bar);
    }
  }
  form.append(extra);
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
  sheet.innerHTML = '<a href="/app/scan">📷 Scan a paper form</a><a href="/app/bank">🏦 Open a bank account</a><a href="/app/hospital">🏥 Hospital registration</a><a href="/app/explain">📖 Explain a document</a><a href="/app/verify">🔏 Verify a signed form</a>';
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

