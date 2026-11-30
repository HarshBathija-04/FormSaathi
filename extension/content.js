// FormSaathi content script: finds the form, reads the website for context, talks the user
// through one question at a time, fills each confirmed answer, and submits only after a clear yes.
(() => {
  if (window.top !== window || window.__formSaathi) return;
  window.__formSaathi = true;

  const I = globalThis.FS_I18N;
  class Stop extends Error {}
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const norm = I.norm;

  const S = {
    lang: null, form: null, fields: [], ctxFile: null, pages: null, ctxPromise: null,
    understanding: {}, pendingU: {}, userPurpose: '', answers: new Map(), skipped: new Set(),
    active: false, paused: false, stopped: false, signal: null, resumeWaiters: [], gen: 0, current: null, lastQ: '', test: false,
  };
  const t = (key, vars) => I.t(key, S.lang || 'en', vars);
  const L = (key) => I.ui(key, S.lang || 'en');

  const bg = (type, extra = {}) => new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage({ type, ...extra }, (r) => {
        if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
        r && r.ok ? resolve(r.data) : reject(new Error((r && r.error) || 'no response'));
      });
    } catch (e) { reject(e); }
  });

  // ================================================================ form detection
  const SKIP_TYPES = new Set(['hidden', 'submit', 'button', 'reset', 'image', 'file', 'search', 'range', 'color']);
  // Never spoken, stored or sent: passwords, OTPs, PINs, card numbers, ID numbers.
  // Secrets match anywhere; ID cards only when the box asks for the NUMBER ("Name as on Aadhaar card" is not private).
  const SECRET_RX = /pass ?word|passwd|\bpwd\b|\botp\b|one[\s-]?time|(?<!postal )\b(m|upi[\s-]?)?pin\b(?!\s*-?\s*code)|cvv|cvc|security code|पासवर्ड|ओटीपी/i;
  const ID_NUMBER_RX = /(aadh?aa?r|uidai|\bpan\b|passport|ayushman|\babha\b|account|a\/c|card|\bssn\b|social security|आधार|कार्ड|खाता)[\w\s./()-]{0,20}?(\bno\b|\bnum|number|#|नंबर|संख्या)/i;
  const ID_ATTR_RX = /aadh?aa?r|uidai|^pan(_?(no|num|number))?$|passport|ayushman|\babha|cc-?(num|csc|exp)|card_?(no|num)|acc(oun)?t_?(no|num)|cvv|otp|passw/i;
  const isSensitive = (el, label) => el.type === 'password'
    || /one-time-code|^cc-|password/.test(el.getAttribute('autocomplete') || '')
    || SECRET_RX.test(label) || ID_NUMBER_RX.test(label)
    || [el.name, el.id].some((a) => a && ID_ATTR_RX.test(a));

  const fillables = (root) => [...root.querySelectorAll('input, select, textarea')]
    .filter((el) => !SKIP_TYPES.has((el.type || '').toLowerCase()));

  function pickRoot() {
    const forms = [...document.forms].map((f) => [f, fillables(f).length]).sort((a, b) => b[1] - a[1]);
    if (forms[0] && forms[0][1] >= 2) return forms[0][0];
    return document.body && fillables(document.body).length >= 2 ? document.body : null;
  }

  function labelFor(el) {
    let s = '';
    const lab = el.labels && el.labels[0];
    if (lab) {
      const c = lab.cloneNode(true);
      c.querySelectorAll('input, select, textarea, .fs-ignore').forEach((n) => n.remove());
      s = clean(c.textContent);
    }
    const by = el.getAttribute('aria-labelledby');
    if (!s && by) s = clean(by.split(/\s+/).map((id) => document.getElementById(id)?.textContent).join(' '));
    if (!s) s = clean(el.getAttribute('aria-label') || el.placeholder || el.title);
    if (!s) {
      const p = el.previousElementSibling;
      if (p && !/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(p.tagName)) s = clean(p.textContent).slice(0, 120);
    }
    if (!s) s = clean((el.name || el.id || '').replace(/[_\-[\]]+/g, ' '));
    return s.replace(/\*/g, '').replace(/[:\s]+$/, '').trim().slice(0, 200);
  }

  function helpFor(el) {
    const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
    let s = ids.map((id) => document.getElementById(id)?.textContent).join(' ');
    if (!s) {
      const box = el.closest('.field, .form-group, .form-row, fieldset, li') || el.parentElement;
      const h = box && box.querySelector('small, .help, .hint, .form-text, .description');
      if (h && !h.contains(el)) s = h.textContent;
    }
    return clean(s).slice(0, 300);
  }

  function commonBox(els) {
    let box = els[0].parentElement;
    while (box && !els.every((e) => box.contains(e))) box = box.parentElement;
    return box || els[0];
  }

  function groupLabel(radios) {
    const fs = radios[0].closest('fieldset');
    const legend = fs && fs.querySelector('legend');
    if (legend) return clean(legend.textContent).replace(/\*/g, '').trim();
    const rg = radios[0].closest('[role=radiogroup], [role=group]');
    const aria = rg && (rg.getAttribute('aria-label') || document.getElementById(rg.getAttribute('aria-labelledby') || '')?.textContent);
    if (aria) return clean(aria);
    const box = commonBox(radios);
    for (const child of box.children) {
      if (radios.some((r) => child.contains(r) || (r.labels && [...r.labels].includes(child)))) continue;
      const s = clean(child.textContent);
      if (s) return s.replace(/\*/g, '').slice(0, 200);
    }
    return clean((radios[0].name || '').replace(/[_\-]+/g, ' '));
  }

  function kindOf(el) {
    if (el.tagName === 'TEXTAREA') return 'textarea';
    if (el.tagName === 'SELECT') return 'select';
    const ty = (el.type || 'text').toLowerCase();
    return ['email', 'tel', 'number', 'date', 'time', 'password', 'url', 'checkbox', 'radio'].includes(ty) ? ty : 'text';
  }

  function scan() {
    const out = [], seenGroups = new Set(), seenKeys = new Set();
    for (const el of fillables(S.form)) {
      const kind = kindOf(el);
      let els = [el], label, options = [];
      if (kind === 'radio') {
        const name = el.name || el.id;
        if (seenGroups.has(name)) continue;
        seenGroups.add(name);
        els = el.name ? [...S.form.querySelectorAll('input[type=radio]')].filter((r) => r.name === el.name) : [el];
        label = groupLabel(els);
        options = els.map((r) => ({ value: r.value, label: labelFor(r) || r.value }));
      } else if (kind === 'select') {
        label = labelFor(el);
        options = [...el.options].filter((o) => o.value !== '' && !o.disabled).map((o) => ({ value: o.value, label: clean(o.textContent) }));
      } else label = labelFor(el);
      let key = (kind === 'radio' ? el.name : el.name || el.id) || `${kind}-${out.length}`;
      while (seenKeys.has(key)) key += '_';
      seenKeys.add(key);
      const sensitive = isSensitive(el, `${label} ${el.placeholder || ''}`)
        || !!(S.ctxFile && S.ctxFile.sensitive.some((n) => n === key || n === el.name || n === el.id));
      out.push({
        key, kind, el, els, label, options, help: helpFor(el), sensitive,
        required: els.some((e) => e.required || e.getAttribute('aria-required') === 'true'),
      });
    }
    return out;
  }

  function shown(el) {
    if (!el || el.disabled) return false;
    if (!el.getClientRects().length) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }
  const isShown = (f) => f.els.some((e) => shown(e) || (e.labels && [...e.labels].some(shown)));

  function currentValue(f) {
    if (f.kind === 'radio') return (f.els.find((e) => e.checked) || {}).value || '';
    if (f.kind === 'checkbox') return f.el.checked ? 'yes' : '';
    return f.el.value || '';
  }

  // Rules from the site's context file: only ever used to skip a question that does not apply.
  function applies(f) {
    const rules = (S.ctxFile && S.ctxFile.rules) || [];
    const rule = rules.find((r) => [f.key, f.el.name, f.el.id].includes(r.field));
    if (!rule) return true;
    const other = S.fields.find((x) => [x.key, x.el.name, x.el.id].includes(rule.askIf.field));
    if (!other) return true;
    const raw = currentValue(other);
    if (raw === '') return true; // not known yet: ask
    const want = rule.askIf.value;
    const num = !isNaN(parseFloat(raw)) && !isNaN(parseFloat(want));
    const a = num ? parseFloat(raw) : String(raw).toLowerCase();
    const b = num ? parseFloat(want) : String(want).toLowerCase();
    const list = (Array.isArray(want) ? want : [want]).map((v) => String(v).toLowerCase());
    switch (rule.askIf.op) {
      case 'eq': return a === b; case 'ne': return a !== b;
      case 'lt': return a < b; case 'lte': return a <= b; case 'gt': return a > b; case 'gte': return a >= b;
      case 'in': return list.includes(String(raw).toLowerCase());
      case 'notIn': return !list.includes(String(raw).toLowerCase());
      default: return true;
    }
  }
  const askable = (f) => !f.sensitive && isShown(f) && applies(f);

  // ================================================================ reading the website (untrusted data)
  function sanitizeCtx(j) {
    if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
    const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
    const out = { purpose: str(j.purpose, 400), fields: {}, rules: [], documents: [], sensitive: [] };
    if (j.fields && typeof j.fields === 'object') {
      for (const [k, v] of Object.entries(j.fields).slice(0, 80)) {
        if (v && typeof v === 'object') out.fields[String(k).slice(0, 100)] = { explain: str(v.explain, 300), why: str(v.why, 200) };
      }
    }
    const OPS = ['eq', 'ne', 'lt', 'lte', 'gt', 'gte', 'in', 'notIn'];
    if (Array.isArray(j.rules)) {
      for (const r of j.rules.slice(0, 40)) {
        const c = r && r.askIf;
        if (typeof r.field === 'string' && c && typeof c.field === 'string' && OPS.includes(c.op)) {
          const value = Array.isArray(c.value) ? c.value.slice(0, 20).map((v) => String(v).slice(0, 60)) : String(c.value).slice(0, 60);
          out.rules.push({ field: r.field.slice(0, 100), askIf: { field: c.field.slice(0, 100), op: c.op, value }, why: str(r.why, 200) });
        }
      }
    }
    if (Array.isArray(j.documents)) out.documents = j.documents.filter((d) => typeof d === 'string').slice(0, 12).map((d) => d.slice(0, 120));
    // The file can only ADD private fields, never mark one as safe.
    if (Array.isArray(j.sensitive)) out.sensitive = j.sensitive.filter((d) => typeof d === 'string').slice(0, 40).map((d) => d.slice(0, 100));
    return out;
  }

  const sameOrigin = (u) => { try { return new URL(u, location.href).origin === location.origin; } catch { return false; } };
  const RELEVANT = /about|faq|help|instruction|guide|how|contact|eligib|document|rule|terms|support|info|scheme|apply|policy|जानकारी|सहायता|मदद|नियम/i;

  async function fetchDoc(url) {
    try {
      const r = await fetch(url, { credentials: 'same-origin', signal: AbortSignal.timeout(4000) });
      if (!r.ok || !sameOrigin(r.url) || !/text\/html/i.test(r.headers.get('content-type') || '')) return null;
      const html = await r.text();
      return html.length > 800000 ? null : new DOMParser().parseFromString(html, 'text/html');
    } catch { return null; }
  }

  function docText(doc) {
    const b = doc.body && doc.body.cloneNode(true);
    if (!b) return '';
    // Drop scripts and anything hidden: hidden text is a common place for injected instructions.
    b.querySelectorAll('script, style, noscript, template, svg, iframe, [hidden], [aria-hidden="true"], [style*="display:none"], [style*="display: none"], [style*="visibility:hidden"], [style*="visibility: hidden"]').forEach((n) => n.remove());
    return clean((b.querySelector('main') || b).textContent).slice(0, 2500);
  }

  async function gatherContext() {
    const origin = location.origin;
    try {
      const r = await fetch(`${origin}/.well-known/formsaathi.json`, { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(3000) });
      if (r.ok && sameOrigin(r.url)) {
        const txt = await r.text();
        if (txt.length < 65536) S.ctxFile = sanitizeCtx(JSON.parse(txt));
      }
    } catch { /* no context file */ }
    if (S.ctxFile) S.fields = scan(); // the file may mark extra private fields

    const here = location.href.split('#')[0];
    const pages = [{ url: here, title: document.title, text: clean((document.querySelector('main') || document.body).innerText).slice(0, 3000) }];
    const candidates = new Map();
    const addLink = (href, text, bonus = 0) => {
      try {
        const u = new URL(href, location.href);
        if (u.origin !== origin || /\.(pdf|jpe?g|png|gif|zip|docx?|xlsx?|mp4)$/i.test(u.pathname)) return;
        u.hash = '';
        const score = (RELEVANT.test(u.pathname) ? 3 : 0) + (RELEVANT.test(text || '') ? 3 : 0) + bonus;
        if (score > 0) candidates.set(u.href, Math.max(candidates.get(u.href) || 0, score));
      } catch { /* bad link */ }
    };
    const addLinks = (doc) => doc.querySelectorAll('a[href]').forEach((a) => addLink(a.getAttribute('href'), a.textContent));
    addLinks(document);
    const home = `${origin}/`;
    if (here !== home) {
      const homeDoc = await fetchDoc(home);
      if (homeDoc) { pages.push({ url: home, title: homeDoc.title, text: docText(homeDoc) }); addLinks(homeDoc); }
    }
    try {
      const r = await fetch(`${origin}/sitemap.xml`, { signal: AbortSignal.timeout(3000) });
      if (r.ok) {
        const xml = new DOMParser().parseFromString(await r.text(), 'application/xml');
        xml.querySelectorAll('loc').forEach((l) => addLink(l.textContent.trim(), '', 1));
      }
    } catch { /* no sitemap */ }
    const picks = [...candidates].filter(([u]) => u !== here && u !== home)
      .sort((a, b) => b[1] - a[1]).slice(0, 10 - pages.length).map(([u]) => u);
    const docs = await Promise.all(picks.map(fetchDoc));
    docs.forEach((d, i) => d && pages.push({ url: picks[i], title: d.title, text: docText(d) }));
    S.pages = pages;
  }

  const fieldMeta = (f) => ({ key: f.key, label: f.label, kind: f.kind, options: f.options.map((o) => o.label), help: f.help, required: f.required });

  // Hinglish reuses the Hindi wording: shown in Roman letters, spoken from the Devanagari.
  const uLang = (lang) => (lang === 'hinglish' ? 'hi' : lang);
  const show = (s) => (S.lang === 'hinglish' ? I.toRoman(s) : s);
  const pair = (s) => ({ text: show(s), say: s });

  // Purpose first (the conversation waits only for this), then field wording in small chunks in the background.
  function ensureUnderstanding(lang) {
    const ul = uLang(lang);
    if (S.pendingU[ul]) return S.pendingU[ul];
    S.pendingU[ul] = (async () => {
      await (S.ctxPromise ||= gatherContext());
      // Only website text, labels and structure go to the summarizer, never anything the user said or typed.
      const meta = S.fields.filter((f) => !f.sensitive).map(fieldMeta);
      const base = { lang: ul, pages: S.pages, contextFile: S.ctxFile };
      const p = await bg('understand', { body: { ...base, part: 'purpose', fields: meta } });
      const u = (S.understanding[ul] = { purpose: p.purpose, clear: p.clear, fields: {} });
      if (uLang(S.lang) === ul) { ui.purpose(show(u.purpose)); ui.badge(sourceKind()); }
      // Small chunks, starting at the question being asked now, so an answer never waits long behind them.
      (async () => {
        const failed = new Set();
        while (uLang(S.lang) === ul) {
          const todo = meta.filter((m) => !(m.key in u.fields) && !failed.has(m.key));
          if (!todo.length) return;
          const at = S.current ? Math.max(0, meta.findIndex((m) => m.key === S.current.key)) : 0;
          const chunk = [...todo.filter((m) => meta.indexOf(m) >= at), ...todo.filter((m) => meta.indexOf(m) < at)].slice(0, 8);
          try { Object.assign(u.fields, (await bg('understand', { body: { ...base, part: 'fields', fields: chunk } })).fields); }
          catch (e) { console.warn('FormSaathi: field wording failed:', e.message); }
          chunk.forEach((m) => { if (!(m.key in u.fields)) failed.add(m.key); });
        }
      })();
      return u;
    })().catch((e) => { console.warn('FormSaathi: could not read the website:', e.message); delete S.pendingU[ul]; return null; });
    return S.pendingU[ul];
  }

  function sourceKind() {
    if (S.ctxFile) return 'File';
    if (S.userPurpose) return 'User';
    const u = S.understanding[uLang(S.lang)];
    return u && u.clear ? 'Site' : 'Labels';
  }

  // ================================================================ wording for each field
  const U = (f) => (S.understanding[uLang(S.lang)] && S.understanding[uLang(S.lang)].fields[f.key]) || null;
  const fileField = (f) => (S.ctxFile && (S.ctxFile.fields[f.key] || S.ctxFile.fields[f.el.name] || S.ctxFile.fields[f.el.id])) || null;
  const fieldName = (f) => (U(f) && U(f).name ? show(U(f).name) : f.label);
  const fieldNameSay = (f) => (U(f) && U(f).name) || f.label;

  function question(f) {
    const u = U(f);
    let q = u && u.question ? pair(u.question) : null;
    if (!q) q = f.kind === 'checkbox' ? t('askYesNo', { name: f.label }) : t('askFor', { name: f.label });
    if (f.options.length && f.options.length <= 8) {
      const opts = f.options.map((o) => o.label).join(', ');
      if (!f.options.every((o) => q.text.toLowerCase().includes(o.label.toLowerCase()))) q = I.join(q, t('choose', { options: opts }));
    }
    return q;
  }
  function explanation(f) {
    const u = U(f);
    if (u && u.explain) return pair(u.explain);
    const s = (S.lang === 'en' && fileField(f) && fileField(f).explain) || f.help;
    return s ? { text: s, say: s } : t('noExplain', { name: fieldName(f), nameSay: fieldNameSay(f) });
  }
  // "Why is this needed?" / "What is this form for?": the helper reads the live page (ScrapingDog when a key is set,
  // else the page text already read here) and the local LLM answers. Falls back to the prepared explanation.
  async function askAbout(f, heard) {
    const wait = t('checking');
    ui.question(wait.text);
    const speaking = speak(wait);
    try {
      const u = S.understanding[uLang(S.lang)];
      const a = await bg('ask', {
        body: {
          lang: uLang(S.lang), question: heard, url: location.href, field: f ? fieldMeta(f) : null,
          purpose: (u && u.purpose) || S.userPurpose || '', pages: S.pages || [],
        },
      });
      await speaking;
      if (a.answer) { if (a.source === 'scrapingdog') ui.badge('Web'); return pair(a.answer); }
    } catch (e) { console.warn('FormSaathi: could not answer from the website:', e.message); }
    await speaking;
    return f ? explanation(f) : t('noExplain', { name: '', nameSay: '' });
  }

  function why(f) {
    const u = U(f);
    if (u && u.why) return t('why', { why: show(u.why), whySay: u.why });
    const rule = S.ctxFile && S.ctxFile.rules.find((r) => [f.key, f.el.name].includes(r.field));
    const w = (rule && rule.why) || (fileField(f) && fileField(f).why);
    return w && S.lang === 'en' ? t('why', { why: w }) : null;
  }

  const isNumeric = (f) => ['tel', 'number'].includes(f.kind) || /pin ?code|pincode|zip|postal|mobile|phone|age\b|umar|उम्र/i.test(`${f.label} ${f.el.name}`);
  function displayValue(f, v) {
    if (f.kind === 'checkbox') return v ? L('yes') : L('no');
    if (f.options.length) return (f.options.find((o) => o.value === v) || {}).label || v;
    if (f.kind === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v.split('-').reverse().join('/');
    return String(v);
  }
  // Numbers, dates and phone numbers are always read back digit by digit.
  function spokenValue(f, v) {
    const d = displayValue(f, v);
    if (isNumeric(f) || f.kind === 'date') return d.replace(/\d/g, '$& ').replace(/\s+/g, ' ').replace(/ \//g, ', ').trim();
    return d;
  }

  // ================================================================ understanding replies
  function matchOption(f, raw) {
    const n = ` ${norm(raw)} `;
    const SYN = { male: /purush|aadmi|ladka|mard|पुरुष|आदमी|लड़का|मर्द/, female: /mahila|aurat|stree|ladki|महिला|औरत|स्त्री|लड़की/ };
    const hits = f.options.filter((o) => {
      const lab = norm(o.label), val = norm(o.value);
      if ((lab && n.includes(` ${lab} `)) || (val && n.includes(` ${val} `))) return true;
      const syn = SYN[lab] || SYN[val];
      return syn ? syn.test(n) : false;
    });
    if (hits.length === 1) return hits[0];
    const yes = f.options.find((o) => /^(yes|haan|हाँ|हां)$/i.test(o.label)), no = f.options.find((o) => /^(no|nahi|नहीं)$/i.test(o.label));
    if (yes && no) { if (I.isYes(raw)) return yes; if (I.isNo(raw)) return no; }
    return null;
  }

  // The Hinglish recogniser writes phone/PIN digits as words ("nau aath saat").
  const DIGIT_WORDS = new Map(Object.entries({
    zero: 0, shunya: 0, shoonya: 0, shoony: 0, shuny: 0, sunya: 0, one: 1, ek: 1, two: 2, do: 2, three: 3, teen: 3, tin: 3, four: 4, char: 4, chaar: 4,
    five: 5, panch: 5, paanch: 5, paach: 5, six: 6, chhah: 6, chhe: 6, chah: 6, che: 6, cheh: 6, chhai: 6, seven: 7,
    saat: 7, sat: 7, eight: 8, aath: 8, ath: 8, aat: 8, nine: 9, nau: 9, 'शून्य': 0, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4,
    'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9,
  }).map(([w, d]) => [w, String(d)]));

  function quickIntent(raw, f, stage) {
    const n = norm(raw);
    if (!n) return { intent: 'unclear' };
    if (stage === 'confirm') { // "yes" here confirms, even when "Yes" is also one of the options
      if (I.isYes(raw)) return { intent: 'yes', value: 'yes', confidence: 1 };
      if (I.isNo(raw)) return { intent: 'no', value: '', confidence: 1 };
    }
    if (f && f.options.length) {
      const o = matchOption(f, raw);
      if (o) return { intent: stage === 'confirm' ? 'correction' : 'answer', value: o.label, confidence: 0.95 };
    }
    const lang = I.langSwitch(raw);
    if (lang) return { intent: 'switch_language', language: lang };
    if (I.isYes(raw)) return { intent: 'yes', value: 'yes', confidence: 1 };
    if (I.isNo(raw)) return { intent: 'no', value: '', confidence: 1 };
    const cmd = I.command(raw);
    if (cmd) return { intent: cmd };
    if (f && isNumeric(f)) {
      const joinDigits = f.kind === 'tel' || /pin|zip|postal|mobile|phone/i.test(`${f.label} ${f.el.name}`);
      const said = joinDigits ? n.split(' ').map((w) => DIGIT_WORDS.get(w) ?? w).join(' ') : n;
      const groups = said.match(joinDigits ? /\d[\d ]*\d|\d/g : /\d+/g);
      const words = said.replace(/\d/g, '').trim().split(/\s+/).filter(Boolean).length;
      const value = groups && groups[groups.length - 1].replace(/ /g, '');
      // "why do you need my phone" must not become "2": Hindi "do" is also an English word, so phone/PIN need 3+ digits.
      if (groups && words <= 6 && (!joinDigits || value.length >= 3)) {
        return { intent: stage === 'confirm' ? 'correction' : 'answer', value, confidence: 0.9 };
      }
    }
    if (f && f.kind === 'email' && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(raw.trim())) return { intent: 'answer', value: raw.trim(), confidence: 0.9 };
    return null;
  }

  // Never guess a name: every word of it must have been said (Devanagari compared in Roman letters).
  function wasSaid(f, value, heard) {
    if (f.kind !== 'text' || !/name|naam|नाम/i.test(`${f.label} ${f.el.name}`)) return true;
    const said = ` ${norm(heard)} ${norm(I.toRoman(heard))} `;
    const stem = (w) => w.replace(/(aa|a|ee|i)$/, '').slice(0, 3);
    return norm(value).split(' ').filter((w) => w.length >= 3)
      .every((w) => said.includes(` ${stem(w)}`) || said.includes(w));
  }

  async function interpret(f, text, stage, pending = '') {
    const quick = quickIntent(text, f, stage);
    if (quick) return quick;
    try {
      const a = await bg('interpret', {
        body: {
          lang: S.lang, stage, heard: text, field: f ? fieldMeta(f) : null, pending,
          today: `${new Date().toLocaleDateString('en-CA')} (${new Date().toLocaleDateString('en', { weekday: 'long' })})`,
          fields: S.fields.filter((x) => !x.sensitive).map((x) => ({ key: x.key, name: `${fieldName(x)} / ${x.label}` })),
        },
      });
      if (['answer', 'correction'].includes(a.intent) && !(a.confidence >= 0.5)) a.intent = 'unclear';
      if (['answer', 'correction'].includes(a.intent) && f && !wasSaid(f, a.value, text)) a.intent = 'unclear';
      // Only switch language when the user actually named one.
      if (a.intent === 'switch_language' && !I.langMentioned(text)) a.intent = 'unclear';
      return a;
    } catch { return { intent: 'unclear' }; }
  }

  function normalize(f, value, intent) {
    let v = I.toAscii(String(value == null ? '' : value)).trim();
    switch (f.kind) {
      case 'checkbox':
        if (intent === 'yes' || I.isYes(v)) return true;
        if (intent === 'no' || I.isNo(v)) return false;
        return null;
      case 'radio': case 'select': {
        const o = f.options.find((x) => norm(x.label) === norm(v) || norm(x.value) === norm(v)) || matchOption(f, v);
        return o ? o.value : null;
      }
      case 'email':
        v = v.replace(/\s+/g, '').toLowerCase();
        return /^[^@]+@[^@]+\.[a-z]{2,}$/.test(v) ? v : null;
      case 'tel': {
        let d = v.replace(/\D/g, '');
        if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
        if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
        return d.length >= 7 && d.length <= 13 ? d : null;
      }
      case 'number': {
        const m = v.match(/-?\d+(\.\d+)?/);
        if (!m) return null;
        const x = Number(m[0]);
        if (f.el.min !== '' && x < Number(f.el.min)) return null;
        if (f.el.max !== '' && x > Number(f.el.max)) return null;
        return m[0];
      }
      case 'date': {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(new Date(v))) return null;
        return v;
      }
      case 'time': { // <input type=time> only accepts 24-hour HH:MM; the LLM may say "7:30 PM"
        const m = v.match(/(\d{1,2})(?:[:.](\d{2}))?\s*([ap])?\.?\s*m?\b/i);
        if (!m) return null;
        let h = Number(m[1]);
        const min = Number(m[2] || 0), ap = (m[3] || '').toLowerCase();
        if (ap === 'p' && h < 12) h += 12;
        if (ap === 'a' && h === 12) h = 0;
        return h < 24 && min < 60 ? `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` : null;
      }
      default: {
        if (!v || I.isYes(v) || I.isNo(v)) return null;
        if (/pin ?code|pincode|postal|zip/i.test(`${f.label} ${f.el.name}`)) { v = v.replace(/\D/g, ''); if (v.length !== 6) return null; }
        if (f.el.maxLength > 0) v = v.slice(0, f.el.maxLength);
        if (f.el.pattern) { try { if (!new RegExp(`^(?:${f.el.pattern})$`).test(v)) return null; } catch { /* bad pattern */ } }
        return v;
      }
    }
  }

  // ================================================================ filling the page
  const PROTO = { INPUT: HTMLInputElement.prototype, SELECT: HTMLSelectElement.prototype, TEXTAREA: HTMLTextAreaElement.prototype };
  function setValue(el, v, change = true) {
    Object.getOwnPropertyDescriptor(PROTO[el.tagName], 'value').set.call(el, v); // works with React-style inputs too
    el.dispatchEvent(new Event('input', { bubbles: true }));
    if (change) el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async function fillField(f, v) {
    if (f.kind === 'radio') { const r = f.els.find((e) => e.value === v); if (r && !r.checked) r.click(); }
    else if (f.kind === 'checkbox') { if (f.el.checked !== v) f.el.click(); }
    else if (['select', 'date', 'time', 'number'].includes(f.kind)) setValue(f.el, v);
    else { // type it in so the user sees it being filled
      const step = Math.max(1, Math.ceil(v.length / 18));
      for (let i = step; i < v.length + step; i += step) { setValue(f.el, v.slice(0, i), false); await sleep(30); }
      setValue(f.el, v);
    }
    S.answers.set(f.key, { value: v, display: displayValue(f, v) });
  }

  // Highlight with inline styles (works even when the page's CSP blocks injected style sheets).
  let lit = [];
  function highlight(f, color = '#004ce5') {
    unlight();
    const target = f.kind === 'radio' ? (f.el.closest('fieldset') || commonBox(f.els)) : f.el;
    const props = ['outline', 'outline-offset', 'box-shadow'];
    lit.push([target, props.map((p) => [p, target.style.getPropertyValue(p), target.style.getPropertyPriority(p)])]);
    target.style.setProperty('outline', `4px solid ${color}`, 'important');
    target.style.setProperty('outline-offset', '3px', 'important');
    target.style.setProperty('box-shadow', '0 0 0 10px rgba(245, 158, 11, 0.28)', 'important');
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function unlight() {
    for (const [el, saved] of lit) for (const [p, v, prio] of saved) v ? el.style.setProperty(p, v, prio) : el.style.removeProperty(p);
    lit = [];
  }

  // ================================================================ speaking and listening
  async function speak(msg) {
    if (S.stopped || S.signal || S.paused) return;
    ui.status('speaking');
    try {
      const r = await bg('speak', { text: msg.say || msg.text, lang: S.lang });
      ui.note(r && r.spoken === false ? L('noVoice') : '');
    } catch { /* keep going with on-screen text */ }
  }

  function takeSignal() {
    const s = S.signal;
    S.signal = null;
    return typeof s === 'object' ? s : { repeat: true };
  }
  // "Type instead" arrives as { goto, manual }: let the user type, then move on.
  async function signalled() {
    const s = takeSignal();
    const f = s.manual && S.fields.find((x) => x.key === s.goto);
    if (f) { await manual(f); return { typed: f.key }; }
    return s;
  }
  const waitResume = () => new Promise((r) => S.resumeWaiters.push(r));

  async function hear(opts) {
    const gen = S.gen;
    for (;;) {
      if (S.stopped) throw new Stop();
      if (S.signal) return signalled();
      if (S.paused) { ui.status('paused'); await waitResume(); return { repeat: true }; }
      ui.status('listening');
      let r;
      try { r = (await bg('listen', { lang: S.lang, opts })) || { error: 'no audio' }; } catch (e) { r = { error: e.message }; }
      if (gen !== S.gen) return { cancelled: true }; // another part of the UI took over
      if (S.stopped) throw new Stop();
      if (S.signal) return signalled();
      if (r.stopped) continue;
      ui.status('thinking');
      if (r.error === 'mic-permission') { ui.note(L('micDenied')); bg('openSetup').catch(() => {}); throw new Stop(); }
      if (r.error) { ui.note(`⚠ ${r.error}`); throw new Stop(); }
      if (r.text) ui.heard(r.text);
      if (r.test) { S.test = true; console.log('[FormSaathi test] Q:', S.lastQ, '| A:', r.text || (r.silence ? '(silence)' : '')); }
      return r;
    }
  }
  // A reply we cannot trust: empty, mostly noise, or low confidence. Never guess from it.
  const unsure = (h) => !h.text || h.confidence < 0.35 || (h.noSpeech > 0.6 && h.confidence < 0.6);

  function interrupt(sig) {
    S.signal = sig;
    bg('hush').catch(() => {});
  }
  function pause() { S.paused = true; ui.status('paused'); bg('hush').catch(() => {}); }
  function resume() { S.paused = false; S.resumeWaiters.splice(0).forEach((r) => r()); }

  // ================================================================ the conversation
  async function startSession() {
    if (S.active) return;
    Object.assign(S, { active: true, stopped: false, paused: false, signal: null });
    ui.open();
    try {
      const health = await bg('health').catch(() => null);
      if (!health || !health.ok) { ui.note(L('serverDown')); return; }
      if (!health.llm) { ui.note(L('noKey')); return; }
      if (!S.lang) S.lang = await bg('getLang').catch(() => null);
      if (!S.lang) {
        S.lang = await ui.choose(I.LANGS.map((l) => ({ label: l.name, value: l.code })), L('chooseLang'));
        bg('setLang', { lang: S.lang }).catch(() => {});
      }
      ui.setLang(S.lang);
      S.fields = scan();
      const understood = ensureUnderstanding(S.lang);

      ui.question(t('greet').text);
      await speak(t('greet'));
      const h = await hear();
      if (h.text) {
        const a = quickIntent(h.text, null, 'start') || {};
        if (a.intent === 'switch_language') await switchLang(a.language);
        if (a.intent === 'no' || a.intent === 'stop') throw new Stop();
      }

      let u = S.understanding[uLang(S.lang)];
      if (!u) {
        ui.question(t('readingSite').text);
        ui.status('thinking');
        const slow = setTimeout(() => speak(t('readingSite')), 1500);
        u = await Promise.race([understood, sleep(60000).then(() => null)]);
        clearTimeout(slow);
      }
      ui.badge(sourceKind());
      const n = S.fields.filter(askable).length;
      if (u && (u.clear || S.ctxFile) && u.purpose) {
        const m = t('intro', { purpose: show(u.purpose), purposeSay: u.purpose, n });
        ui.question(m.text);
        await speak(m);
      } else {
        ui.question(t('askPurpose').text);
        await speak(t('askPurpose'));
        const p = await hear();
        if (p.text && !unsure(p)) { S.userPurpose = p.text.slice(0, 200); ui.purpose(S.userPurpose); ui.badge('User'); }
      }
      const priv = S.fields.filter((f) => f.sensitive && isShown(f));
      if (priv.length) {
        ui.locks(priv);
        const m = t('sensitive', { names: priv.map((f) => f.label).join(', ') });
        ui.question(m.text);
        await speak(m);
      }
      await walk();
    } catch (e) {
      if (!(e instanceof Stop)) { console.error('FormSaathi:', e); ui.note(`⚠ ${e.message}`); }
      else if (S.active) { S.stopped = false; S.signal = null; ui.question(t('stopped').text); await speak(t('stopped')); }
    } finally {
      endSession();
    }
  }

  function endSession() {
    Object.assign(S, { active: false, paused: false, stopped: false, signal: null });
    S.resumeWaiters.splice(0).forEach((r) => r());
    unlight();
    ui.status('idle');
    bg('release').catch(() => {}); // switch the microphone off
  }

  async function walk() {
    let forceKey = null;
    for (;;) {
      S.fields = scan();
      const list = S.fields.filter(askable);
      const f = forceKey ? S.fields.find((x) => x.key === forceKey) : list.find((x) => !S.answers.has(x.key) && !S.skipped.has(x.key));
      forceKey = null;
      if (!f) {
        const r = await review();
        if (r && r.goto) { forceKey = r.goto; continue; }
        return;
      }
      ui.summaryHide();
      const r = await askField(f, list);
      if (r.back) { const i = list.indexOf(f); forceKey = (list[i - 1] || f).key; continue; }
      if (r.goto) forceKey = r.goto;
    }
  }

  function findField(target) {
    if (!target) return null;
    const exact = S.fields.find((f) => f.key === target);
    if (exact && !exact.sensitive) return exact.key;
    const tn = norm(target);
    const hit = tn && S.fields.find((f) => !f.sensitive && [fieldName(f), f.label, f.key].some((s) => { const x = norm(s); return x && (x.includes(tn) || tn.includes(x)); }));
    return hit ? hit.key : null;
  }

  async function askField(f, list) {
    S.current = f;
    highlight(f);
    ui.progress(Math.max(1, list.indexOf(f) + 1), list.length);
    S.skipped.delete(f.key);
    let q = question(f);
    const w = why(f);
    let prompt = w ? I.join(q, w) : q;
    let fails = 0, silences = 0;
    for (;;) {
      ui.question(prompt.text);
      await speak(prompt);
      const h = await hear();
      if (h.typed) return {};
      if (h.goto) return { goto: h.goto };
      if (h.repeat) { q = question(f); prompt = q; continue; }
      if (h.silence) { // wait, gently repeat, and after a while pause until the user taps the mic
        if (++silences >= 3) { ui.question(t('pausedSilence').text); await speak(t('pausedSilence')); pause(); silences = 0; }
        prompt = I.join(t('stillThere'), q);
        continue;
      }
      if (unsure(h)) {
        if (++fails >= 2) { const m = await offerManual(f); if (m) return m; fails = 0; prompt = q; continue; }
        prompt = t('notHeard');
        continue;
      }
      const a = await interpret(f, h.text, 'answer');
      switch (a.intent) {
        case 'explain': prompt = I.join(await askAbout(f, h.text), q); continue;
        case 'repeat': prompt = q; continue;
        case 'back': return { back: true };
        case 'goto': { const k = findField(a.target); if (k) return { goto: k }; prompt = t('notHeard'); continue; }
        case 'skip': case 'not_applicable':
          if (f.required) { prompt = I.join(t('required'), q); continue; }
          S.skipped.add(f.key);
          ui.question(t('skipped').text);
          await speak(t('skipped'));
          return {};
        case 'stop': throw new Stop();
        case 'switch_language': await switchLang(a.language); q = question(f); prompt = q; continue;
        case 'type_myself': return manual(f);
        case 'answer': case 'correction': case 'yes': case 'no': {
          const v = normalize(f, a.value, a.intent);
          if (v == null) {
            if (++fails >= 2) { const m = await offerManual(f); if (m) return m; fails = 0; prompt = q; continue; }
            prompt = t('notHeard');
            continue;
          }
          const c = await confirm(f, v);
          if (c.ok) { await fillField(f, c.value); return {}; }
          if (c.typed) return {};
          if (c.back || c.goto) return c;
          prompt = I.join(c.prompt || t('reAsk'), q);
          continue;
        }
        default:
          if (++fails >= 2) { const m = await offerManual(f); if (m) return m; fails = 0; prompt = q; continue; }
          prompt = t('notHeard');
      }
    }
  }

  // "Aapki umar 35 hai, sahi?" — nothing is filled until the user agrees.
  async function confirm(f, v) {
    let value = v;
    for (let tries = 0; tries < 4; tries++) {
      const m = t('confirm', { name: fieldName(f), value: displayValue(f, value), valueSay: spokenValue(f, value), nameSay: fieldNameSay(f) });
      ui.question(m.text);
      await speak(m);
      const h = await hear();
      if (h.typed) return { typed: true };
      if (h.goto) return { goto: h.goto };
      if (h.repeat || h.silence) continue;
      if (unsure(h)) return { prompt: t('notHeard') };
      const a = await interpret(f, h.text, 'confirm', displayValue(f, value));
      if (a.intent === 'yes') return { ok: true, value };
      if (a.intent === 'no') { // "nahi, 35 nahi, 53" carries the corrected value
        const nv = a.value ? normalize(f, a.value, 'correction') : null;
        if (nv != null && nv !== value && f.kind !== 'checkbox') { value = nv; continue; }
        return { prompt: t('reAsk') };
      }
      if (['correction', 'answer'].includes(a.intent)) {
        const nv = normalize(f, a.value, a.intent);
        if (nv != null) { value = nv; continue; }
        return { prompt: t('notHeard') };
      }
      if (a.intent === 'back') return { back: true };
      if (a.intent === 'goto') { const k = findField(a.target); if (k) return { goto: k }; }
      if (a.intent === 'stop') throw new Stop();
      if (a.intent === 'explain') { const e = await askAbout(f, h.text); ui.question(e.text); await speak(e); }
    }
    return { prompt: t('reAsk') };
  }

  async function offerManual(f) {
    ui.question(t('offerType').text);
    const pick = ui.choose([{ label: `⌨ ${L('type')}`, value: 'type' }, { label: `🎙 ${L('tryVoice')}`, value: 'voice' }]);
    await speak(t('offerType'));
    const h = await Promise.race([pick.then((v) => ({ pick: v })), hear()]);
    if (h.pick) { S.gen++; bg('hush').catch(() => {}); } // end the listening that lost the race
    ui.chooseHide();
    if (h.typed) return {};
    if (h.goto) return { goto: h.goto };
    const cmd = h.text && I.command(h.text); // "skip" / "stop" here must not loop back to the same question
    if (cmd === 'stop') throw new Stop();
    if (cmd === 'skip' && !f.required) { S.skipped.add(f.key); ui.question(t('skipped').text); await speak(t('skipped')); return {}; }
    const wantsType = h.pick === 'type' || (h.text && (I.command(h.text) === 'type_myself' || I.isYes(h.text)));
    return wantsType ? manual(f) : null;
  }

  async function manual(f) {
    highlight(f);
    (f.kind === 'radio' ? f.els[0] : f.el).focus({ preventScroll: true });
    ui.question(t('typeNow').text);
    await speak(t('typeNow'));
    const r = await ui.waitDone();
    if (r && r.goto) return { goto: r.goto };
    const v = currentValue(f);
    if (v) S.answers.set(f.key, { value: v, display: f.sensitive ? L('typedByYou') : displayValue(f, f.kind === 'checkbox' ? true : v) });
    else if (!f.required) S.skipped.add(f.key);
    return {};
  }

  async function switchLang(code) {
    if (!code || !I.LANGS.some((l) => l.code === code) || code === S.lang) return;
    S.lang = code;
    bg('setLang', { lang: code }).catch(() => {});
    ui.setLang(code);
    ensureUnderstanding(code);
    ui.question(t('langChanged').text);
    await speak(t('langChanged'));
  }

  // Raise a goto/stop signal that arrived while speaking (for example from an Edit button).
  function checkpoint() {
    if (S.stopped) throw new Stop();
    if (S.signal && typeof S.signal === 'object' && S.signal.goto) return takeSignal();
    return null;
  }

  async function review() {
    unlight();
    const list = S.fields.filter((f) => isShown(f) && (askable(f) || f.sensitive));
    ui.progress(list.filter((f) => !f.sensitive).length, list.filter((f) => !f.sensitive).length);
    const value = (f) => {
      if (f.sensitive) return currentValue(f) ? L('typedByYou') : L('notYet');
      const a = S.answers.get(f.key);
      if (a) return a.display;
      if (S.skipped.has(f.key)) return L('skippedV');
      return currentValue(f) ? displayValue(f, f.kind === 'checkbox' ? true : currentValue(f)) : L('notYet');
    };
    ui.summary(list.map((f) => ({ key: f.key, name: fieldName(f), value: value(f), locked: f.sensitive })));
    ui.question(t('readBack').text);
    await speak(t('readBack'));
    for (const f of list) {
      let g = checkpoint();
      if (g) return g;
      if (f.sensitive) continue;
      ui.summaryMark(f.key);
      const a = S.answers.get(f.key);
      await speak({ text: `${fieldName(f)}: ${value(f)}`, say: `${fieldNameSay(f)}: ${a ? spokenValue(f, a.value) : value(f)}` });
      g = checkpoint();
      if (g) return g;
    }
    ui.summaryMark(null);

    const missing = S.fields.filter((f) => f.sensitive && isShown(f) && f.required && !currentValue(f));
    if (missing.length) {
      ui.locks(missing);
      highlight(missing[0], '#c2381b');
      const m = t('typeSensitiveFirst', { names: missing.map((f) => f.label).join(', ') });
      ui.question(m.text);
      await speak(m);
      // Continue on "Done", or by itself once every private box holds a valid value.
      const r = await ui.waitDone(() => missing.every((f) => currentValue(f) && f.els.every((e) => e.checkValidity())));
      if (r && r.goto) return r;
      unlight();
      return review();
    }

    let ask = true;
    for (;;) {
      ui.showSubmit(true);
      if (ask) { ui.question(t('askSubmit').text); await speak(t('askSubmit')); }
      ask = true;
      const h = await hear();
      if (h.goto) { ui.showSubmit(false); return h; }
      let yes = !!h.submit;
      if (!yes) {
        if (h.repeat || h.silence) continue;
        if (unsure(h)) { await speak(t('notHeard')); continue; }
        const a = await interpret(null, h.text, 'review');
        if (a.intent === 'goto') { const k = findField(a.target); if (k) { ui.showSubmit(false); return { goto: k }; } }
        if (a.intent === 'stop') throw new Stop();
        if (a.intent === 'switch_language') { await switchLang(a.language); continue; }
        if (a.intent !== 'yes') { ui.question(t('notSubmitted').text); await speak(t('notSubmitted')); ask = false; continue; }
        yes = true;
      }
      ui.showSubmit(false);
      const form = S.form instanceof HTMLFormElement ? S.form : S.fields[0] && S.fields[0].el.form;
      if (form && !form.checkValidity()) {
        const bad = S.fields.find((f) => f.els.some((e) => !e.checkValidity()));
        if (bad) {
          const m = t('missing', { name: fieldName(bad) });
          ui.question(m.text);
          await speak(m);
          if (bad.sensitive) { highlight(bad, '#c2381b'); await ui.waitDone(); return review(); }
          return { goto: bad.key };
        }
      }
      ui.question(t('submitted').text);
      await speak(t('submitted'));
      submitForm(form);
      S.answers.clear();
      S.skipped.clear();
      return null;
    }
  }

  function submitForm(form) {
    const scope = form || document;
    const btn = scope.querySelector('button[type=submit], input[type=submit], button:not([type])');
    if (form && form.requestSubmit) form.requestSubmit(btn && form.contains(btn) ? btn : undefined);
    else if (btn) btn.click();
  }

  // ================================================================ on-screen UI (closed shadow DOM)
  const ui = (() => {
    const host = document.createElement('div');
    host.id = 'formsaathi-root';
    host.style.cssText = 'all: initial; position: absolute; top: 0; left: 0; width: 0; height: 0; z-index: 2147483647;';
    const root = host.attachShadow({ mode: 'closed' });
    const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 1 0-7 0v6A3.5 3.5 0 0 0 12 15Zm6-3.5a1 1 0 1 0-2 0 4 4 0 0 1-8 0 1 1 0 1 0-2 0 6 6 0 0 0 5 5.91V20H8.5a1 1 0 1 0 0 2h7a1 1 0 1 0 0-2H13v-2.59a6 6 0 0 0 5-5.91Z"/></svg>';
    root.innerHTML = `
<style>
  /* Theme: Wispr Flow paper and serif voice, Scaler blue and square buttons, ScrapingDog green for web knowledge. */
  :host { all: initial; --ink: #1a1a1a; --paper: #ffffeb; --line: #e4e4d0; --muted: #5c5c57; --blue: #004ce5; --navy: #011a53;
    --lav: #f0d7ff; --pink: #ffbcf2; --coral: #ff6c4c; --amber: #ffa946; --green: #3ea380; --green-ink: #1f6b51; --mint: #ecf6f3; }
  * { box-sizing: border-box; font-family: Figtree, "Plus Jakarta Sans", "Segoe UI", "Nirmala UI", "Noto Sans", system-ui, sans-serif; }
  .mic { position: fixed; right: 28px; bottom: 40px; width: 84px; height: 84px; border-radius: 50%; border: 3px solid var(--paper);
    background: var(--blue); color: #fff; cursor: pointer; display: grid; place-items: center;
    box-shadow: 0 10px 28px rgba(0, 76, 229, .45); transition: transform .15s, background .2s; }
  .mic[hidden] { display: none; }
  .mic:hover { transform: scale(1.06); }
  .mic:focus-visible { outline: 4px solid var(--amber); outline-offset: 4px; }
  .mic svg { width: 42px; height: 42px; }
  .mic .tag { position: absolute; top: 92px; right: -4px; white-space: nowrap; font-size: 12px; font-weight: 700; letter-spacing: 1.4px; text-transform: uppercase;
    color: #fff; background: var(--navy); padding: 4px 12px; border-radius: 2px; box-shadow: 0 2px 8px rgba(0,0,0,.2); }
  .mic.listening { background: var(--coral); animation: pulse 1.2s infinite; }
  .mic.thinking { background: var(--green); }
  .mic.speaking { background: var(--navy); box-shadow: 0 0 0 6px var(--lav), 0 10px 28px rgba(1, 26, 83, .4); }
  .mic.paused { background: #71716e; }
  @keyframes pulse { 0% { box-shadow: 0 0 0 0 rgba(255,108,76,.6); } 70% { box-shadow: 0 0 0 24px rgba(255,108,76,0); } 100% { box-shadow: 0 0 0 0 rgba(255,108,76,0); } }
  @media (prefers-reduced-motion: reduce) { .mic.listening { animation: none; outline: 5px solid var(--pink); } }
  .panel { position: fixed; top: 16px; right: 16px; width: 380px; max-height: calc(100vh - 170px); overflow: auto;
    background: var(--paper); color: var(--ink); border-radius: 6px; padding: 16px 18px; font-size: 16px; line-height: 1.45;
    box-shadow: 0 18px 50px rgba(1, 26, 83, .3); border: 1px solid var(--line); }
  .panel[hidden] { display: none; }
  header { display: flex; align-items: center; gap: 8px; margin: -16px -18px 0; padding: 12px 14px 12px 18px; background: var(--navy);
    border-bottom: 4px solid; border-image: linear-gradient(90deg, var(--blue) 0 34%, var(--lav) 34% 67%, var(--green) 67%) 1; }
  .brand { font-weight: 800; font-size: 15px; letter-spacing: 2px; text-transform: uppercase; color: #fff; flex: 1; display: flex; align-items: center; gap: 8px; }
  .brand svg { width: 20px; height: 20px; color: var(--lav); }
  select.lang { font: inherit; font-size: 14px; padding: 4px 6px; border-radius: 2px; border: 1px solid #fff; background: #fff; color: var(--ink); }
  .x { border: 1px solid rgba(255,255,255,.35); background: transparent; border-radius: 2px; width: 34px; height: 34px; cursor: pointer; font-size: 16px; color: #fff; }
  .badge { display: inline-block; margin-top: 12px; font-size: 13px; font-weight: 600; background: var(--mint); color: var(--green-ink); border: 1px solid #bfe3d4; padding: 2px 12px; border-radius: 999px; }
  .badge.User { background: var(--lav); color: #4b1f6b; border-color: #e1b8fa; }
  .badge.Web { background: var(--green-ink); color: #fff; border-color: var(--green-ink); }
  .badge.Labels { background: #fff1dd; color: #8a4b00; border-color: #ffd29c; }
  .purpose { font-size: 14px; color: var(--muted); margin: 6px 0 0; }
  .progress { display: flex; align-items: center; gap: 10px; margin-top: 12px; font-weight: 700; font-size: 13px; letter-spacing: 1px; color: var(--navy); }
  .bar { flex: 1; height: 6px; background: var(--line); overflow: hidden; }
  .bar i { display: block; height: 100%; width: 0; background: var(--blue); transition: width .3s; }
  .status { display: flex; align-items: center; gap: 8px; margin-top: 12px; font-size: 13px; font-weight: 700; letter-spacing: .6px; text-transform: uppercase; color: var(--muted); }
  .dot { width: 12px; height: 12px; border-radius: 50%; background: #a8a89c; }
  .status.listening .dot { background: var(--coral); animation: blink 1s infinite; } .status.listening { color: #b8331a; }
  .status.speaking .dot { background: var(--navy); box-shadow: 0 0 0 3px var(--lav); } .status.thinking .dot { background: var(--green); } .status.thinking { color: var(--green-ink); }
  @keyframes blink { 50% { opacity: .25; } }
  .question { font-family: "EB Garamond", Garamond, Georgia, "Nirmala UI", serif; font-size: 25px; font-weight: 500; line-height: 1.3; margin: 10px 0 8px; color: var(--ink); }
  .heard { margin: 6px 0; padding: 8px 12px; background: #fff; border: 1px solid var(--line); border-left: 4px solid var(--lav); border-radius: 0; font-size: 15px; color: var(--ink); }
  .heard b { color: var(--muted); font-weight: 600; margin-right: 4px; }
  .note { font-size: 14px; color: #a4310f; margin: 6px 0; }
  .note:empty { display: none; }
  .choices { display: grid; grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); gap: 8px; margin: 10px 0; }
  .choices[hidden] { display: none; }
  .choices .title { grid-column: 1 / -1; font-weight: 700; }
  button.c, .controls button, .done, .submit { font: inherit; font-weight: 700; min-height: 46px; border-radius: 2px; border: 1.5px solid var(--ink); background: #fff; color: var(--ink); cursor: pointer; padding: 6px 10px; }
  button.c { border-radius: 999px; border-color: #d9b3f2; background: var(--lav); }
  button.c:hover { background: var(--pink); }
  .controls button { font-size: 13px; letter-spacing: 1.2px; text-transform: uppercase; }
  .controls button:hover { background: var(--navy); border-color: var(--navy); color: #fff; }
  button:focus-visible { outline: 3px solid var(--blue); outline-offset: 2px; }
  .controls { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }
  .done, .submit { width: 100%; margin-top: 10px; background: var(--blue); border-color: var(--blue); color: #fff; font-size: 16px; letter-spacing: 1.6px; text-transform: uppercase; }
  .done:hover, .submit:hover { background: var(--navy); border-color: var(--navy); }
  .done[hidden], .submit[hidden], .heard[hidden], .progress[hidden], .badge[hidden], .purpose[hidden], .summary[hidden] { display: none; }
  .summary h3 { margin: 12px 0 6px; font-family: "EB Garamond", Georgia, "Nirmala UI", serif; font-weight: 500; font-size: 21px; }
  .summary ol { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
  .summary li { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; align-items: center; padding: 8px 10px; background: #fff; border: 1px solid var(--line); border-radius: 2px; }
  .summary li.on { border-color: var(--blue); background: #eef3ff; }
  .summary .n { font-size: 12px; letter-spacing: .8px; text-transform: uppercase; color: var(--muted); grid-column: 1; }
  .summary .v { font-weight: 700; grid-column: 1; word-break: break-word; }
  .summary .e { grid-column: 2; grid-row: 1 / span 2; min-height: 40px; font: inherit; font-size: 13px; font-weight: 700; border-radius: 2px; border: 1.5px solid var(--ink); background: var(--paper); cursor: pointer; padding: 4px 10px; }
  footer { margin-top: 12px; font-size: 12.5px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 8px; }
  .lockTag { position: absolute; transform: translate(-100%, -100%); background: #c2381b; color: #fff; font: 700 12px "Segoe UI", system-ui, sans-serif; padding: 2px 8px; border-radius: 2px; pointer-events: none; white-space: nowrap; }
  @media (max-width: 640px) {
    .panel { top: auto; left: 8px; right: 8px; bottom: 150px; width: auto; max-height: 52vh; }
    .mic { right: 16px; bottom: 34px; }
  }
</style>
<div class="layer"></div>
<button class="mic" hidden aria-label="FormSaathi">${MIC}<span class="tag"></span></button>
<section class="panel" role="dialog" aria-label="FormSaathi" hidden>
  <header>
    <div class="brand">${MIC}<span>FormSaathi</span></div>
    <select class="lang" aria-label="Language"></select>
    <button class="x" aria-label="Close">✕</button>
  </header>
  <span class="badge" hidden></span>
  <p class="purpose" hidden></p>
  <div class="progress" hidden><span class="count"></span><div class="bar"><i></i></div></div>
  <div class="status" role="status"><span class="dot"></span><span class="st"></span></div>
  <p class="question" aria-live="polite"></p>
  <p class="heard" hidden><b></b><span></span></p>
  <p class="note" aria-live="polite"></p>
  <div class="choices" hidden></div>
  <button class="done" hidden></button>
  <button class="submit" hidden></button>
  <div class="summary" hidden><h3></h3><ol></ol></div>
  <div class="controls">
    <button data-act="repeat"></button><button data-act="pause"></button>
    <button data-act="type"></button><button data-act="stop"></button>
  </div>
  <footer></footer>
</section>`;
    const $ = (s) => root.querySelector(s);
    const mic = $('.mic'), panel = $('.panel'), layer = $('.layer');
    let doneResolve = null, chooseResolve = null, lockFields = [], lastStatus = 'idle';

    const langSel = $('.lang');
    I.LANGS.forEach((l) => langSel.append(new Option(l.name, l.code)));
    langSel.addEventListener('change', async () => {
      const code = langSel.value;
      if (S.active) { await switchLang(code); interrupt('repeat'); }
      else { S.lang = code; bg('setLang', { lang: code }).catch(() => {}); api.setLang(code); }
    });

    mic.addEventListener('click', () => {
      if (!S.active) startSession();
      else if (S.paused) resume();
      else pause();
    });
    const prefetch = () => { if (S.lang) ensureUnderstanding(S.lang); };
    mic.addEventListener('pointerenter', prefetch);
    mic.addEventListener('focus', prefetch);
    $('.x').addEventListener('click', () => { if (S.active) { S.stopped = true; bg('hush').catch(() => {}); } panel.hidden = true; });
    $('.controls').addEventListener('click', (e) => {
      const act = e.target.closest('button') && e.target.closest('button').dataset.act;
      if (act === 'repeat') interrupt('repeat');
      if (act === 'pause') (S.paused ? resume() : pause());
      if (act === 'stop') { S.stopped = true; bg('hush').catch(() => {}); }
      if (act === 'type' && S.active && S.current) interrupt({ goto: S.current.key, manual: true });
    });
    $('.done').addEventListener('click', () => { const r = doneResolve; doneResolve = null; $('.done').hidden = true; r && r(); });
    $('.submit').addEventListener('click', () => interrupt({ submit: true }));

    function placeLocks() {
      layer.replaceChildren();
      for (const f of lockFields) {
        if (!isShown(f)) continue;
        const r = f.el.getBoundingClientRect();
        const tag = document.createElement('div');
        tag.className = 'lockTag';
        tag.textContent = L('lock');
        tag.style.left = `${r.right + scrollX}px`; // top-right corner, so the field's own label stays readable
        tag.style.top = `${r.top + scrollY - 2}px`;
        layer.append(tag);
        f.el.style.setProperty('outline', '3px dashed #c2381b', 'important');
      }
    }
    let raf = 0;
    const relayout = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(placeLocks); };
    addEventListener('scroll', relayout, { passive: true });
    addEventListener('resize', relayout);

    const api = {
      mount() { if (!host.isConnected) document.documentElement.append(host); },
      showMic(on) { mic.hidden = !on; },
      open() { panel.hidden = false; },
      setLang(code) {
        langSel.value = code;
        $('.tag').textContent = L('micLabel');
        mic.setAttribute('aria-label', `FormSaathi: ${L('micLabel')}`);
        $('.heard b').textContent = L('youSaid');
        root.querySelectorAll('.controls button').forEach((b) => {
          const act = b.dataset.act === 'pause' && S.paused ? 'resume' : b.dataset.act;
          b.textContent = { repeat: '🔁 ', pause: '⏸ ', resume: '▶ ', type: '⌨ ', stop: '⏹ ' }[act] + L(act);
        });
        $('.done').textContent = `✅ ${L('done')}`;
        $('.submit').textContent = `✅ ${L('submit')}`;
        $('.summary h3').textContent = L('summary');
        $('footer').textContent = L('privacy');
        api.status(lastStatus);
        if (S.understanding[uLang(code)]) api.purpose(show(S.understanding[uLang(code)].purpose));
        relayout();
      },
      status(kind) {
        lastStatus = kind;
        mic.className = `mic ${kind}`;
        $('.status').className = `status ${kind}`;
        $('.st').textContent = L(kind);
        const pb = root.querySelector('[data-act=pause]');
        if (pb) pb.textContent = S.paused ? `▶ ${L('resume')}` : `⏸ ${L('pause')}`;
      },
      question(text) { $('.question').textContent = text; S.lastQ = text; },
      heard(text) { $('.heard').hidden = false; $('.heard span').textContent = text; },
      note(text) { $('.note').textContent = text || ''; },
      purpose(text) { const p = $('.purpose'); p.hidden = !text; p.textContent = text || ''; },
      badge(kind) { const b = $('.badge'); b.hidden = false; b.className = `badge ${kind}`; b.textContent = L(`badge${kind}`); },
      progress(pos, n) { $('.progress').hidden = false; $('.count').textContent = `${pos} / ${n}`; $('.bar i').style.width = `${n ? (100 * pos) / n : 0}%`; },
      choose(items, title) {
        const box = $('.choices');
        box.replaceChildren();
        if (title) { const h = document.createElement('div'); h.className = 'title'; h.textContent = title; box.append(h); }
        box.hidden = false;
        const p = new Promise((res) => { chooseResolve = res; });
        for (const it of items) {
          const b = document.createElement('button');
          b.className = 'c';
          b.textContent = it.label;
          b.addEventListener('click', () => { box.hidden = true; const r = chooseResolve; chooseResolve = null; r && r(it.value); });
          box.append(b);
        }
        return p;
      },
      chooseHide() { $('.choices').hidden = true; },
      waitDone(ready) {
        $('.done').hidden = false;
        return new Promise((res) => {
          doneResolve = res;
          const poll = setInterval(() => { // also finish when `ready()` says so, or give up on Stop / an Edit tap
            if (!doneResolve) return clearInterval(poll);
            if (ready && ready()) { clearInterval(poll); doneResolve = null; $('.done').hidden = true; return res(null); }
            if (S.stopped || (S.signal && S.signal.goto)) {
              clearInterval(poll); doneResolve = null; $('.done').hidden = true;
              res(S.signal && S.signal.goto ? takeSignal() : null);
            }
          }, 200);
        });
      },
      summary(items) {
        const ol = $('.summary ol');
        ol.replaceChildren();
        for (const it of items) {
          const li = document.createElement('li');
          li.dataset.key = it.key;
          const n = document.createElement('span'); n.className = 'n'; n.textContent = (it.locked ? '🔒 ' : '') + it.name;
          const v = document.createElement('span'); v.className = 'v'; v.textContent = it.value;
          li.append(n, v);
          if (!it.locked) {
            const e = document.createElement('button');
            e.className = 'e';
            e.textContent = `✏️ ${L('edit')}`;
            e.setAttribute('aria-label', `${L('edit')}: ${it.name}`);
            e.addEventListener('click', () => interrupt({ goto: it.key }));
            li.append(e);
          }
          ol.append(li);
        }
        $('.summary').hidden = false;
      },
      summaryMark(key) { root.querySelectorAll('.summary li').forEach((li) => li.classList.toggle('on', li.dataset.key === key)); },
      summaryHide() { $('.summary').hidden = true; },
      showSubmit(on) { $('.submit').hidden = !on; },
      locks(fields) { lockFields = fields; placeLocks(); },
    };
    return api;
  })();

  // ================================================================ start-up
  function detect() {
    if (S.active) return;
    const root = pickRoot();
    if (root) {
      if (root !== S.form) { S.form = root; S.fields = scan(); }
      ui.mount();
      ui.showMic(true);
      // Returning users (language already chosen): start reading the site now so the first questions are ready.
      if (!S.lang) {
        bg('getLang').then((l) => {
          S.lang = l || null;
          if (!l) return;
          ui.setLang(l);
          if (S.fields.filter((f) => !f.sensitive).length >= 3) ensureUnderstanding(l);
        }).catch(() => {});
      }
    } else ui.showMic(false);
  }
  let timer = 0;
  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(detect, 700); })
    .observe(document.body || document.documentElement, { childList: true, subtree: true });
  detect();

  // Toolbar icon click.
  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== 'fs-start') return;
    ui.mount();
    if (!S.form) detect();
    if (S.form) startSession();
    else { ui.open(); ui.note(L('noForm')); }
  });

  // Store nothing after the session: forget everything when the page goes away.
  addEventListener('pagehide', () => { S.answers.clear(); S.skipped.clear(); S.understanding = {}; if (S.active) bg('release').catch(() => {}); });
})();
