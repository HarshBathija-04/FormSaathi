// Shared by every app page: offline support, the FormSaathi voice assistant on form pages, and kiosk mode.
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/app/sw.js", { scope: "/app/" }).catch(() => {});

// Kiosk (shared reception-desk screen): set once by /app/kiosk, kept for this tab only
const KIOSK = sessionStorage.getItem("formsaathi.kiosk") === "1";
if (KIOSK) {
  document.documentElement.classList.add("kiosk");
  // someone walked away: after 2 idle minutes, wipe their answers and go back to the start screen
  let idle;
  const reset = () => { clearTimeout(idle); idle = setTimeout(() => { ["formsaathi.filled", "formsaathi.partial", "formsaathi.sign"].forEach((k) => sessionStorage.removeItem(k)); location.href = "/app/kiosk"; }, 120000); };
  // "input" too: voice answers fill fields with no touch or key, and must not count as idle
  ["pointerdown", "keydown", "input"].forEach((e) => addEventListener(e, reset, true));
  if (!/\/kiosk$/.test(location.pathname)) reset();
}

// Loads the same scripts as the extension (extension/content/*.js) once the page's form exists.
function startAssistant() {
  const form = document.querySelector("form");
  if (!form || form.dataset.fs) return;
  form.dataset.fs = "1";
  // a scanned form's signature box (scan.html sets data-sign) goes with the answers; any other form clears an older one
  const carrySign = () => (form.dataset.sign ? sessionStorage.setItem("formsaathi.sign", form.dataset.sign) : sessionStorage.removeItem("formsaathi.sign"));
  // answers go to the result page through this tab's memory only: never in a URL, a log or a cache
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    sessionStorage.setItem("formsaathi.filled", JSON.stringify(entries()));
    carrySign();
    sessionStorage.removeItem("formsaathi.partial");
    localStorage.removeItem(key); // a finished form needs no draft
    location.href = "/app/done";
  });
  // Submit stays off in the page until this guard is on: without it the browser would send the answers in the address
  form.querySelectorAll("[data-fs-submit]").forEach((b) => (b.disabled = false));
  window.FORMSAATHI_PROMPT = true; // show "Form detected — fill it by speaking?" instead of opening straight away
  // Secrets are never written to a draft or printed early: the person types those at the very end.
  // Copy of FS.scanner.SENSITIVE_RE (extension/content/scanner.js), which loads later or not at all
  // offline; server/test/mobile.test.js keeps the two in step.
  const SENSITIVE_RE = /password|passcode|\botp|otp\b|one[- ]?time ?(password|pin|code|otp)|\bm?pin\b(?![\s-]?code)|upi ?pin|cvv|cvc|card ?(number|no)\b|debit card|credit card|(?<![a-z])a+dh?a+r(?!sh)|आधार|\buid\b|\bpan\b|ssn|social security|account ?(?:ka |ki |ke |wala |)(number|no|num|sankhya)\b|\bkh?aa?t[ae] ?(?:ka |ki |ke |)(?:number|no|num|sankhya)\b|खात[ाे] ?(?:का |की |के |)(?:संख्या|नंबर|नम्बर|क्रमांक)|\bacct? ?(no|number)\b|\bacno\b|a\/c ?(no|number)|verification code|security code|(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode sent|(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode\b[^.]{0,25}\b(?:sent|received|delivered|shared|mailed|messaged|sms)\b[^.]{0,15}\b(?:on|to|via|by|in|through)\b[^.]{0,45}\b(?:e-?mail|mail|phone|mobile|sms|whats ?app)\b|\b(?:sent|received|delivered|shared|mailed|messaged)\b[^.]{0,15}\b(?:on|to|via|by|in|through)\b[^.]{0,45}\b(?:e-?mail|mail|phone|mobile|sms|whats ?app)\b[^.()]{0,20}(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode\b|(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode (?:that )?(?:we |i |they )?(?:e[ -]?mailed|sent|texted|messaged|smsed|whatsapped)(?: to)? (?:you|u)\b|(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode (?:that )?(?:you|u)(?:['’]ve)? (?:[a-z]+ ){0,3}?(?:received|got|get)\b|(?<![a-z])(?:account|kh?aa?t[ae]|खात[ाे]|[अए]का?उ(?:ं|न्)ट)\s*(?:(?:ka|ki|ke|wala|का|की|के)\s+)?(?:number|no|num|sankhya|संख्या|नंबर|नम्बर|क्रमांक)(?![a-z])|(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode (?:[a-z]+(?:['’][a-z]+)? ){0,3}?(?:e ?mailed|sent|texted|messaged|smsed|whatsapped)(?: to)? (?:you|u)\b|\babha\b|passport|ओटीपी|ஓடிபி|ওটিপি|ఓటీపీ|ಒಟಿಪಿ|ઓટીપી|पासवर्ड|पिन(?![\s-]?कोड)/i;
  // "AccountNumber", "OTPCode", "otp1", "Bank account #", "Enter O T P" read as words; same copy as scanner.js
  const forSecretCheck = (s) => String(s || "").replace(/(?<=[a-z])(?=[A-Z\d])|(?<=[A-Z])(?=[A-Z][a-z]|\d)|(?<=\d)(?=[A-Za-z])/g, " ").replace(/[_\-.:]+/g, " ").replace(/#/g, " number ").replace(/\b([a-z])\s(?=[a-z]\b)/gi, "$1");
  // spaces squeezed after it: "account #" becomes "account  number", which the rule's single space would miss
  const looksSecret = (s) => SENSITIVE_RE.test(forSecretCheck(s).replace(/\s+/g, " "));
  const labelOf = (el) => [...(el.labels || [])].map((l) => l.textContent).join(" ") + " " + (el.closest("fieldset")?.querySelector("legend")?.textContent || "") + " " + (el.getAttribute("aria-label") || "") + " " + (el.placeholder || "");
  // a code split into 4-8 one-character boxes side by side (an OTP) is secret even with no labels; same rule as scanner.js
  const oneChar = (el) => el.getAttribute?.("maxlength") === "1" || el.getAttribute?.("size") === "1";
  const boxOf = (el) => el.closest?.(".field, .form-group") || el.parentElement;
  const otpBox = (el) => {
    if (!oneChar(el)) return false;
    const all = [...form.elements], i = all.indexOf(el), c = boxOf(el), same = (x) => x && oneChar(x) && boxOf(x) === c;
    let a = i, b = i;
    while (same(all[a - 1])) a--;
    while (same(all[b + 1])) b++;
    return b - a + 1 >= 4 && b - a + 1 <= 8;
  };
  const secret = (el) => el.type === "password" || /^cc-|one-time-code/.test(el.autocomplete || "") || otpBox(el) || looksSecret(`${labelOf(el)} ${el.name} ${el.id} ${el.autocomplete || ""}`);
  // what FormData would send, but decided control by control so a secret never rides on a shared name
  const entries = () => [...form.elements].flatMap((el) => {
    if (!el.name || el.disabled || el.tagName === "BUTTON" || /^(submit|button|reset|image|file)$/.test(el.type) || secret(el)) return [];
    if ((el.type === "checkbox" || el.type === "radio") && !el.checked) return [];
    if (el.type === "select-multiple") return [...el.selectedOptions].map((o) => [el.name, o.value]);
    return [[el.name, el.value]];
  });
  const extra = document.createElement("div");
  extra.style.cssText = "display:flex;gap:10px;flex-wrap:wrap";
  // "Print what's filled so far": no checks, a page marked as partly filled
  const partial = Object.assign(document.createElement("button"), { type: "button", className: "btn alt", textContent: "Print what’s filled so far" });
  partial.style.flex = "1";
  partial.onclick = () => {
    sessionStorage.setItem("formsaathi.filled", JSON.stringify(entries()));
    sessionStorage.setItem("formsaathi.partial", "1");
    carrySign();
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
    let draft = (() => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } })();
    if (!Array.isArray(draft)) { localStorage.removeItem(key); draft = null; }
    else {
      // a draft from an older version, or of a form that has changed since, may hold a secret: keep only answers
      // whose name is not secret-looking and still belongs to a field here that is not secret; the rest leaves this phone now
      const fields = (k) => [...form.querySelectorAll(`[name="${CSS.escape(k)}"]`)];
      const clean = draft.filter((p) => Array.isArray(p) && !looksSecret(String(p[0])) && fields(String(p[0])).length > 0 && !fields(String(p[0])).some(secret));
      if (!clean.length) localStorage.removeItem(key);
      else if (clean.length !== draft.length) localStorage.setItem(key, JSON.stringify(clean));
      draft = clean;
    }
    if (draft?.length) {
      const bar = document.createElement("p");
      bar.className = "hint";
      bar.innerHTML = 'You have a saved draft of this form. <button type="button" class="btn alt" style="margin-top:8px">Continue my draft</button><button type="button" class="btn alt" style="margin-top:8px">Delete it</button>';
      const [use, del] = bar.querySelectorAll("button");
      use.onclick = () => {
        // all saved values of a name together: several ticked boxes of one name all come back
        const saved = new Map();
        for (const [k, v] of draft) saved.set(String(k), [...(saved.get(String(k)) || []), String(v)]);
        for (const [k, vals] of saved) {
          let i = 0; // repeated text fields of one name get their values back in order
          form.querySelectorAll(`[name="${CSS.escape(k)}"]`).forEach((el) => {
            if (secret(el) || el.type === "hidden") return;
            if (el.type === "checkbox") el.checked = vals.includes(el.value);
            else if (el.type === "radio") el.checked = el.value === vals[vals.length - 1];
            else if (el.type === "select-multiple") [...el.options].forEach((o) => { o.selected = vals.includes(o.value); });
            else if (i < vals.length) el.value = vals[i++];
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

