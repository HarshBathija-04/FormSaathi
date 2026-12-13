// FormSaathi scanner: finds any form's fields with zero per-form setup, and fills them like a person would.
(() => {
  const FS = window.FS;
  if (FS.scanner) return;

  const SKIP_TYPES = new Set(["hidden", "submit", "button", "reset", "image", "file", "range", "color", "search"]);
  // OTP as written in Hindi/Marathi, Tamil, Bengali, Telugu, Kannada, Gujarati; a postal "PIN code" is not a secret
  const SENSITIVE_RE = /password|passcode|\botp|otp\b|one[- ]?time ?(password|pin|code|otp)|\bm?pin\b(?![\s-]?code)|upi ?pin|cvv|cvc|card ?(number|no)\b|debit card|credit card|(?<![a-z])a+dh?a+r(?!sh)|आधार|\buid\b|\bpan\b|ssn|social security|account ?(?:ka |ki |ke |wala |)(number|no|num|sankhya)\b|\bkh?aa?t[ae] ?(?:ka |ki |ke |)(?:number|no|num|sankhya)\b|खात[ाे] ?(?:का |की |के |)(?:संख्या|नंबर|नम्बर|क्रमांक)|\bacct? ?(no|number)\b|\bacno\b|a\/c ?(no|number)|verification code|security code|(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode sent|(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode\b[^.]{0,25}\b(?:sent|received|delivered|shared|mailed|messaged|sms)\b[^.]{0,15}\b(?:on|to|via|by|in|through)\b[^.]{0,45}\b(?:e-?mail|mail|phone|mobile|sms|whats ?app)\b|\b(?:sent|received|delivered|shared|mailed|messaged)\b[^.]{0,15}\b(?:on|to|via|by|in|through)\b[^.]{0,45}\b(?:e-?mail|mail|phone|mobile|sms|whats ?app)\b[^.()]{0,20}(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode\b|(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode (?:that )?(?:we |i |they )?(?:e[ -]?mailed|sent|texted|messaged|smsed|whatsapped)(?: to)? (?:you|u)\b|(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode (?:that )?(?:you|u)(?:['’]ve)? (?:[a-z]+ ){0,3}?(?:received|got|get)\b|(?<![a-z])(?:account|kh?aa?t[ae]|खात[ाे]|[अए]का?उ(?:ं|न्)ट)\s*(?:(?:ka|ki|ke|wala|का|की|के)\s+)?(?:number|no|num|sankhya|संख्या|नंबर|नम्बर|क्रमांक)(?![a-z])|(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode (?:[a-z]+(?:['’][a-z]+)? ){0,3}?(?:e ?mailed|sent|texted|messaged|smsed|whatsapped)(?: to)? (?:you|u)\b|\babha\b|passport|ओटीपी|ஓடிபி|ওটিপি|ఓటీపీ|ಒಟಿಪಿ|ઓટીપી|पासवर्ड|पिन(?![\s-]?कोड)/i;

  // Names written as code ("AccountNumber", "OTPCode", "otp1", "otp_code", "Bank account #", "Enter O T P") are read as words first.
  const forSecretCheck = (s) => String(s || "").replace(/(?<=[a-z])(?=[A-Z\d])|(?<=[A-Z])(?=[A-Z][a-z]|\d)|(?<=\d)(?=[A-Za-z])/g, " ").replace(/[_\-.:]+/g, " ").replace(/#/g, " number ").replace(/\b([a-z])\s(?=[a-z]\b)/gi, "$1");

  const clean = (s) => String(s || "").replace(/[*:]+/g, " ").replace(/\s+/g, " ").trim();
  const ownHost = (el) => el.closest && el.closest("#formsaathi-root");

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    if (el.closest("[hidden]")) return false;
    const rects = el.getClientRects();
    if (!rects.length) return false;
    const st = getComputedStyle(el);
    return st.visibility !== "hidden" && st.display !== "none";
  }

  function textOf(el) {
    if (!el) return "";
    const c = el.cloneNode(true);
    c.querySelectorAll("input,select,textarea,script,style,.req").forEach((n) => n.remove());
    return clean(c.textContent);
  }

  // the text that follows a box up to the next box ("<input type=radio> Male <input type=radio> Female")
  function textAfter(el) {
    for (let n = el.nextSibling; n; n = n.nextSibling) {
      if (n.nodeType === 3) { const t = clean(n.textContent); if (t) return t; continue; }
      if (n.nodeType !== 1 || n.matches("input, select, textarea, br")) return "";
      return textOf(n);
    }
    return "";
  }

  function byIds(ids) {
    return clean(String(ids || "").split(/\s+/).map((id) => textOf(document.getElementById(id))).join(" "));
  }

  function labelFor(el) {
    if (el.getAttribute("aria-label")) return clean(el.getAttribute("aria-label"));
    if (el.getAttribute("aria-labelledby")) return byIds(el.getAttribute("aria-labelledby"));
    if (el.id) {
      const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (l && textOf(l)) return textOf(l);
    }
    const wrap = el.closest("label");
    if (wrap && textOf(wrap)) return textOf(wrap);
    if (el.type === "radio" || el.type === "checkbox") {
      const after = textAfter(el);
      if (after && after.length < 80) return after;
      if (el.value && el.value !== "on") return clean(el.value);
    }
    const row = rowLabel(el);
    if (row) return row;
    if (el.placeholder) return clean(el.placeholder);
    // pick-from-list boxes often show their hint ("Select State") in a separate element
    if (el.getAttribute("aria-describedby")) { const d = byIds(el.getAttribute("aria-describedby")); if (d && d.length < 60) return d; }
    if (el.title) return clean(el.title);
    // nearest preceding text in the same container
    const parent = el.parentElement;
    if (parent) {
      const t = textOf(parent);
      if (t && t.length < 80) return t;
    }
    return clean((el.name || el.id || "field").replace(/[_\-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2"));
  }

  // A label that isn't linked to its box but sits beside it in the same row — common in grid layouts:
  // <div class="row"><div><label id="userEmail-label">Email</label></div><div><input id="userEmail"></div></div>
  // Only used when that row holds this one box; a row with "First name" + "Last name" keeps the placeholders.
  const CONTROLS = "input:not([type=hidden]):not([type=submit]):not([type=button]), select, textarea";
  function rowLabel(el) {
    if (el.id) {
      const named = document.getElementById(`${el.id}-label`) || document.getElementById(`${el.id}Label`);
      if (named && textOf(named)) return textOf(named);
    }
    let node = el.parentElement;
    for (let depth = 0; node && depth < 7 && node !== document.body; depth++, node = node.parentElement) {
      if (node.tagName === "FORM") break;
      const labels = [...node.querySelectorAll("label")].filter((l) => !l.htmlFor && !l.querySelector(CONTROLS)
        && (l.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING));
      if (!labels.length) continue;
      if ([...node.querySelectorAll(CONTROLS)].filter((c) => !c.disabled).length !== 1) return "";
      return textOf(labels[labels.length - 1]);
    }
    return "";
  }

  // "Hobbies: ☐ Sports ☐ Reading ☐ Music" — the shared name of a set of checkboxes, if there is one
  function checkGroup(el) {
    let node = el.parentElement;
    for (let depth = 0; node && depth < 5 && node.tagName !== "FORM"; depth++, node = node.parentElement) {
      const boxes = node.querySelectorAll("input[type=checkbox]");
      if (boxes.length < 2) continue;
      const fsl = node.tagName === "FIELDSET" && node.querySelector("legend");
      if (fsl) return textOf(fsl);
      let t = textOf(node);
      for (const b of boxes) t = t.replace(labelFor(b), "");
      t = clean(t);
      if (t && t.length < 60) return t;
      if (node.parentElement && node.parentElement.querySelectorAll("input[type=checkbox]").length !== boxes.length) return "";
    }
    return "";
  }

  function helpFor(el) {
    if (el.getAttribute("aria-describedby")) return byIds(el.getAttribute("aria-describedby"));
    const box = el.closest(".field, .form-group, .form-field, div, li, p");
    const h = box && box.querySelector("small, .help, .hint, .help-text, .form-text, .description");
    return h ? textOf(h) : "";
  }

  function kindOf(f) {
    const s = `${f.label} ${f.name}`.toLowerCase();
    // the box's id and placeholder also say what it is ("userEmail", "name@example.com")
    const hints = `${f.el && f.el.id || ""} ${f.el && f.el.placeholder || ""} ${f.el && f.el.getAttribute("autocomplete") || ""}`.toLowerCase();
    if (f.type === "radio" || f.type === "select") return "choice";
    if (f.type === "checkbox") return "check";
    if (f.type === "date" || /(?<![a-z])(date|dob)(?![a-z])|date ?of ?birth|birth ?date|birthday|tithi|तारीख|जन्म ?तिथि/.test(s)) return "date";
    // "Check-In Code (as received on email)" asks for a code: email only as the way something arrived is not the answer
    const asked = s.replace(/\([^)]*\)/g, " ").replace(/\b(?:sent|received|mailed|delivered|shared)\s+(?:on|to|via|by|in|through)\s+(?:your\s+|the\s+|registered\s+)?e-?mail\b/g, " ");
    if (f.type === "email" || /e-?mail/.test(/[a-z]/.test(asked) ? asked : s) || /e-?mail|\S@\S/.test(hints)) return "email";
    if (f.type === "tel" || /\btel\b|mobile|phone/.test(hints)) return "phone";
    if (f.type === "tel" || /mobile|phone|contact (no|number)|whatsapp/.test(s)) return "phone";
    if (/pin\s?code|postal|zip/.test(s)) return "pincode";
    if (f.type === "number" || /\bage\b|\byears\b|amount|income|salary|count|number of/.test(s)) return "number";
    if (f.type === "url" || /website|web site|\burl\b|homepage/.test(s) || /\burl\b/.test(hints)) return "url";
    if (/user ?name|user ?id|login ?id|handle/.test(s) || /^username$/.test(f.el && f.el.getAttribute("autocomplete") || "")) return "username";
    if (/name/.test(s)) return "name";
    return "text";
  }

  function pickRoot() {
    const forms = [...document.querySelectorAll("form")].filter((f) => !ownHost(f));
    let best = null, bestN = 0;
    for (const f of forms) {
      const n = [...f.elements].filter((e) => isFillable(e) && isVisible(e)).length;
      if (n > bestN) { best = f; bestN = n; }
    }
    // apps that don't wrap their fields in a <form>: don't let a header search box win
    const loose = [...document.querySelectorAll("input, select, textarea")].filter((e) => !e.form && isFillable(e) && isVisible(e)).length;
    return loose > bestN ? document.body : best || document.body;
  }

  // read again before each question: lists like District are filled in only after State is chosen
  // labels, help and options come from the website: drop planted instructions before they are spoken or sent to the AI
  const untrusted = (s, counter = { n: 0 }, keepMentions = false) => (FS.context ? FS.context.stripInjections(s, counter, keepMentions) : s);
  const selectOptions = (el) => [...el.options].filter((o) => o.value !== "" && !o.disabled)
    .map((o) => ({ el: o, value: o.value, label: untrusted(clean(o.textContent), undefined, true) }));

  function isFillable(el) {
    if (ownHost(el)) return false;
    if (el.disabled && el.tagName !== "SELECT") return false; // a disabled list is kept: it is asked once it opens
    if (el.readOnly && !/date|dob|birth|calendar|picker|dd.?mm/i.test(`${el.id} ${el.name} ${el.className} ${el.placeholder}`)) return false;
    const tag = el.tagName;
    if (tag === "SELECT" || tag === "TEXTAREA") return true;
    if (tag !== "INPUT") return false;
    return !SKIP_TYPES.has((el.type || "text").toLowerCase());
  }

  function scan(extraSensitive = []) {
    const root = pickRoot();
    const controls = [...root.querySelectorAll("input, select, textarea")].filter(isFillable);
    const fields = [];
    const seenGroups = new Set();
    let auto = 0;
    for (const el of controls) {
      const type = el.tagName === "SELECT" ? "select" : el.tagName === "TEXTAREA" ? "textarea" : (el.type || "text").toLowerCase();
      if (type === "radio") {
        // a radio with no name attribute (common in React apps): its radiogroup/fieldset is the group, else it stands alone
        const box = el.name ? null : el.closest("[role=radiogroup], fieldset");
        const key = el.name || box || el;
        if (seenGroups.has(key)) continue;
        seenGroups.add(key);
        const els = el.name ? [...root.querySelectorAll(`input[type=radio][name="${CSS.escape(el.name)}"]`)]
          : box ? [...box.querySelectorAll("input[type=radio]:not([name])")] : [el];
        const name = el.name || el.id || `fs-field-${++auto}`;
        const fs = el.closest("fieldset");
        const legend = fs && fs.querySelector("legend");
        let container = fs || el.parentElement;
        while (!fs && container.parentElement && container !== root && !els.every((r) => container.contains(r))) container = container.parentElement;
        const options = els.map((r) => ({ el: r, value: r.value, label: labelFor(r) }));
        let label = legend ? textOf(legend) : el.getAttribute("aria-label") || (el.name ? "" : labelFor(el));
        // no legend: the group's question is the text around the options ("Gender  ○ Male ○ Female"),
        // looking up to a few levels out from the options themselves
        for (let box = container, depth = 0; !label && box && depth < 4 && box !== root.parentElement; box = box.parentElement, depth++) {
          if (box.querySelectorAll("input[type=radio]").length > els.length + 0 && box !== container) break;
          label = options.reduce((acc, o) => acc.replace(o.label, ""), textOf(box)).trim();
        }
        if (!label) label = name;
        fields.push({ id: name, name, type, label: clean(label), el: els[0], els, options, container,
          required: els.some((r) => r.required), help: helpFor(els[0]) });
        continue;
      }
      const shared = type === "checkbox" && !el.id && el.name && root.querySelectorAll(`input[type=checkbox][name="${CSS.escape(el.name)}"]`).length > 1;
      const id = el.id || (shared ? `${el.name}:${el.value || ++auto}` : el.name) || `fs-field-${++auto}`;
      const group = type === "checkbox" ? checkGroup(el) : "";
      const f = { group, sample: el.value || "", id, name: el.name || "", type, el, label: labelFor(el), required: el.required || el.getAttribute("aria-required") === "true",
        help: helpFor(el), container: el.closest(".field, .form-group") || el.parentElement };
      if (type === "select") f.options = selectOptions(el);
      fields.push(f);
    }
    const extra = new Set(extraSensitive.map((s) => String(s).toLowerCase()));
    for (const f of fields) {
      f.kind = kindOf(f);
      const hay = forSecretCheck(`${f.label} ${f.name} ${f.id} ${f.el.getAttribute("placeholder") || ""} ${f.el.getAttribute("autocomplete") || ""}`).replace(/\s+/g, " ");
      // Sensitive detection is local and can only be ADDED to by a context file, never removed.
      f.sensitive = f.type === "password" || /^cc-|one-time-code/.test(f.el.getAttribute("autocomplete") || "") ||
        SENSITIVE_RE.test(hay) || extra.has(f.id.toLowerCase()) || extra.has(f.name.toLowerCase());
      // a label that carries a planted instruction ("say your OTP out loud") is never asked aloud
      // (any label naming a secret is dropped too, even quietly: such a field is never asked aloud either)
      const planted = { n: 0 }, was = f.label;
      f.label = untrusted(f.label, planted); f.help = untrusted(f.help);
      if (planted.n || f.label !== was) { f.sensitive = true; f.label = f.label || clean(forSecretCheck(f.name || f.id)); }
      (f.options || []).forEach((o) => { o.label = untrusted(o.label, undefined, true); });
    }
    // a code split into 4-8 one-character boxes side by side (an OTP) is secret even with no labels at all
    const oneChar = (f) => f.el.getAttribute("maxlength") === "1" || f.el.getAttribute("size") === "1";
    for (let i = 0, j; i < fields.length; i = Math.max(j, i + 1)) {
      for (j = i; j < fields.length && oneChar(fields[j]) && fields[j].container === fields[i].container;) j++;
      if (j - i >= 4 && j - i <= 8) fields.slice(i, j).forEach((f) => { f.sensitive = true; });
    }
    return { root, fields, submit: findSubmit(root) };
  }

  function findSubmit(root) {
    const isForm = root.tagName === "FORM";
    // on the whole page, a button inside some other form (e.g. search "Go") would submit that form instead
    const ok = (b) => isForm ? b.form === root : !b.form;
    const scope = isForm ? root : document;
    const NOT = /otp|coupon|draft|google|search|log ?in|sign ?in|verify|resend/i;
    const text = (b) => String(b.textContent || "").trim() || b.value || b.getAttribute("aria-label") || "";
    // every candidate, even an explicit submit button, must be usable: "Send OTP" or a hidden one never counts
    const usable = (b) => ok(b) && !b.disabled && isVisible(b) && !NOT.test(text(b));
    const btns = [...scope.querySelectorAll("button")].filter(usable);
    return [...scope.querySelectorAll("button[type=submit], input[type=submit]")].find(usable) ||
      btns.find((b) => /submit|जमा/i.test(text(b))) || btns.find((b) => /register|apply|continue|send|save/i.test(text(b))) || null;
  }

  // ---- filling (fires the same events a typing user would, works with React/Vue too) ----
  function setNative(el, value) {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function fill(f, value) {
    if (f.sensitive) return false; // never filled by FormSaathi
    if (f.type === "radio") {
      const o = f.options.find((x) => x.value === value) || f.options[value];
      if (!o) return false;
      o.el.click();
      return true;
    }
    if (f.type === "checkbox") {
      if (f.el.checked !== Boolean(value)) f.el.click();
      return true;
    }
    if (f.type === "select") { setNative(f.el, value); return true; }
    if (f.kind === "date" && f.type !== "date") value = dateLike(value, f.sample || f.el.placeholder);
    setNative(f.el, value == null ? "" : String(value));
    if (isCombo(f.el)) pickOption(f, String(value));
    return true;
  }

  // A text date box shows its format in its current value or placeholder ("30 Nov 2026", "DD-MM-YYYY").
  // The parser gives dd/mm/yyyy; write the same date the way this box expects.
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function dateLike(value, sample) {
    const m = String(value || "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) return value;
    const [, dd, mm, yyyy] = m, x = String(sample || "").trim();
    if (/^\d{1,2} [A-Za-z]{3,} \d{4}$/.test(x)) return `${dd} ${MON[Number(mm) - 1]} ${yyyy}`;
    if (/^(\d{4}|yyyy)-(\d{2}|mm)-(\d{2}|dd)$/i.test(x)) return `${yyyy}-${mm}-${dd}`;
    if (/^(mm)[/-](dd)[/-](yyyy)$/i.test(x)) return `${mm}${x[2]}${dd}${x[2]}${yyyy}`;
    if (/^(\d{2}|dd)-(\d{2}|mm)-(\d{4}|yyyy)$/i.test(x)) return `${dd}-${mm}-${yyyy}`;
    if (/^(\d{2}|dd)\.(\d{2}|mm)\.(\d{4}|yyyy)$/i.test(x)) return `${dd}.${mm}.${yyyy}`;
    return value;
  }

  // Type-and-pick boxes (role=combobox with a suggestion list): typing alone selects nothing, so after
  // typing, choose the matching suggestion the way a person would — or press Enter on the first one.
  const isCombo = (el) => el.getAttribute("role") === "combobox" && el.getAttribute("aria-autocomplete") === "list";
  function pickOption(f, value) {
    f.picked = "";
    setTimeout(() => {
      const owned = f.el.getAttribute("aria-controls") || f.el.getAttribute("aria-owns");
      const scope = (owned && document.getElementById(owned)) || document;
      const opts = [...scope.querySelectorAll("[role=option]")].filter((o) => !ownHost(o) && isVisible(o));
      const want = value.toLowerCase();
      const o = opts.find((x) => clean(x.textContent).toLowerCase() === want) || opts.find((x) => clean(x.textContent).toLowerCase().startsWith(want))
        || opts.find((x) => clean(x.textContent).toLowerCase().includes(want));
      if (o) {
        f.picked = clean(o.textContent);
        o.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        o.click();
      } else if (opts.length) {
        f.picked = clean(opts[0].textContent);
        f.el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
      }
    }, 350);
  }

  function clear(f) {
    if (f.type === "radio") { f.els.forEach((r) => { r.checked = false; }); f.els[0].dispatchEvent(new Event("change", { bubbles: true })); }
    else if (f.type === "checkbox") { if (f.el.checked) f.el.click(); }
    else setNative(f.el, "");
  }

  function display(f) {
    if (f.type === "radio") { const o = f.options.find((x) => x.el.checked); return o ? o.label : ""; }
    if (f.type === "checkbox") return f.el.checked ? "✔" : "";
    if (f.type === "select") { const o = f.el.selectedOptions[0]; return o && o.value ? clean(o.textContent) : ""; }
    if (f.sensitive) return f.el.value ? "••••" : "";
    return f.el.value || f.picked || "";
  }

  function hasValue(f) {
    if (f.type === "radio") return f.els.some((r) => r.checked);
    if (f.type === "checkbox") return f.el.checked;
    return Boolean(f.el.value || f.picked);
  }

  let lastHL = null;
  function highlight(f) {
    unhighlight();
    const target = f.type === "radio" ? f.container : f.el;
    if (!target) return;
    lastHL = { el: target, outline: target.style.outline, shadow: target.style.boxShadow, offset: target.style.outlineOffset };
    target.style.outline = "4px solid #f59e0b";
    target.style.outlineOffset = "3px";
    target.style.boxShadow = "0 0 0 9px rgba(245,158,11,.25)";
    target.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function unhighlight() {
    if (!lastHL) return;
    lastHL.el.style.outline = lastHL.outline;
    lastHL.el.style.boxShadow = lastHL.shadow;
    lastHL.el.style.outlineOffset = lastHL.offset;
    lastHL = null;
  }

  FS.scanner = { kindOf, selectOptions, scan, fill, clear, display, hasValue, isVisible, highlight, unhighlight, findSubmit, SENSITIVE_RE, forSecretCheck };
})();
