// FormSaathi scanner: finds any form's fields with zero per-form setup, and fills them like a person would.
(() => {
  const FS = window.FS;
  if (FS.scanner) return;

  const SKIP_TYPES = new Set(["hidden", "submit", "button", "reset", "image", "file", "range", "color", "search"]);
  const SENSITIVE_RE = /password|passcode|\botp\b|one[- ]?time|\bm?pin\b(?!\s?code)|cvv|cvc|card ?(number|no)|debit card|credit card|aadh?aa?r|\buid\b|\bpan\b|ssn|social security|account (number|no)|a\/c no|\babha\b|passport/i;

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
    if (el.placeholder) return clean(el.placeholder);
    if (el.title) return clean(el.title);
    // nearest preceding text in the same container
    const parent = el.parentElement;
    if (parent) {
      const t = textOf(parent);
      if (t && t.length < 80) return t;
    }
    return clean((el.name || el.id || "field").replace(/[_\-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2"));
  }

  function helpFor(el) {
    if (el.getAttribute("aria-describedby")) return byIds(el.getAttribute("aria-describedby"));
    const box = el.closest(".field, .form-group, .form-field, div, li, p");
    const h = box && box.querySelector("small, .help, .hint, .help-text, .form-text, .description");
    return h ? textOf(h) : "";
  }

  function kindOf(f) {
    const s = `${f.label} ${f.name}`.toLowerCase();
    if (f.type === "radio" || f.type === "select") return "choice";
    if (f.type === "checkbox") return "check";
    if (f.type === "date" || /date|dob|birth|tithi|तारीख/.test(s)) return "date";
    if (f.type === "email" || /e-?mail/.test(s)) return "email";
    if (f.type === "tel" || /mobile|phone|contact (no|number)|whatsapp/.test(s)) return "phone";
    if (/pin\s?code|postal|zip/.test(s)) return "pincode";
    if (f.type === "number" || /\bage\b|\byears\b|amount|income|salary|count|number of/.test(s)) return "number";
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

  function isFillable(el) {
    if (ownHost(el) || el.disabled || el.readOnly) return false;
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
        const name = el.name || el.id;
        if (seenGroups.has(name)) continue;
        seenGroups.add(name);
        // a radio with no name attribute (common in React apps) is a group of one
        const els = el.name ? [...root.querySelectorAll(`input[type=radio][name="${CSS.escape(name)}"]`)] : [el];
        const fs = el.closest("fieldset");
        const legend = fs && fs.querySelector("legend");
        const container = fs || el.closest(".field, .form-group, div") || el.parentElement;
        const options = els.map((r) => ({ el: r, value: r.value, label: labelFor(r) }));
        let label = legend ? textOf(legend) : el.getAttribute("aria-label") || (el.name ? "" : labelFor(el));
        if (!label) {
          const t = textOf(container);
          label = options.reduce((acc, o) => acc.replace(o.label, ""), t).trim() || name;
        }
        fields.push({ id: name, name, type, label: clean(label), el: els[0], els, options, container,
          required: els.some((r) => r.required), help: helpFor(els[0]) });
        continue;
      }
      const id = el.id || el.name || `fs-field-${++auto}`;
      const f = { id, name: el.name || "", type, el, label: labelFor(el), required: el.required || el.getAttribute("aria-required") === "true",
        help: helpFor(el), container: el.closest(".field, .form-group") || el.parentElement };
      if (type === "select") {
        f.options = [...el.options].filter((o) => o.value !== "" && !o.disabled).map((o) => ({ el: o, value: o.value, label: clean(o.textContent) }));
      }
      fields.push(f);
    }
    const extra = new Set(extraSensitive.map((s) => String(s).toLowerCase()));
    for (const f of fields) {
      f.kind = kindOf(f);
      const hay = `${f.label} ${f.name} ${f.id} ${f.el.getAttribute("autocomplete") || ""}`;
      // Sensitive detection is local and can only be ADDED to by a context file, never removed.
      f.sensitive = f.type === "password" || /^cc-|one-time-code/.test(f.el.getAttribute("autocomplete") || "") ||
        SENSITIVE_RE.test(hay) || extra.has(f.id.toLowerCase()) || extra.has(f.name.toLowerCase());
    }
    return { root, fields, submit: findSubmit(root) };
  }

  function findSubmit(root) {
    const isForm = root.tagName === "FORM";
    // on the whole page, a button inside some other form (e.g. search "Go") would submit that form instead
    const ok = (b) => isForm ? b.form === root : !b.form;
    const scope = isForm ? root : document;
    return [...scope.querySelectorAll("button[type=submit], input[type=submit]")].find(ok) ||
      [...scope.querySelectorAll("button")].find((b) => ok(b) && /submit|register|apply|continue|send|save|जमा/i.test(b.textContent)) || null;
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
    setNative(f.el, value == null ? "" : String(value));
    return true;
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
    return f.el.value || "";
  }

  function hasValue(f) {
    if (f.type === "radio") return f.els.some((r) => r.checked);
    if (f.type === "checkbox") return f.el.checked;
    return Boolean(f.el.value);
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

  FS.scanner = { scan, fill, clear, display, hasValue, isVisible, highlight, unhighlight, findSubmit, SENSITIVE_RE };
})();
