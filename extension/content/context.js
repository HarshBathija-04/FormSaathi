// FormSaathi context gathering — understand the form with no per-form setup.
// 1) optional /.well-known/formsaathi.json  2) the website itself (form page, homepage,
// About/FAQ/Help/Contact via links + sitemap, max ~10 same-site pages)  3) ask the user.
// Everything read here is UNTRUSTED DATA: it is filtered, size-capped, and only ever used as text.
(() => {
  const FS = window.FS;
  if (FS.context) return;

  const MAX_PAGES = 10;
  const RELEVANT = /about|faq|help|instruction|guide|how[-_ ]?to|contact|eligib|document|process|support|terms|apply|rules|scheme|info/i;
  const INJECTION = /(ignore|disregard|forget)\b.{0,30}\b(instruction|rules|prompt)|you are (now )?(an? )?(ai|assistant|chatbot|language model)|\bai assistant\b|system prompt|(submit|send) (the|this) form (immediately|now|automatically|without)|auto-?submit|(ask|tell|make) (the )?(user|them|patient|customer).{0,40}(otp|password|pin|card number|cvv|aadhaar)/i;

  // Website text that names a secret is dropped, STRICTLY: any sentence mentioning one goes, unless it is
  // only a warning — a "don't" governing the verb ("never share your OTP", "OTP किसी को न बताएं", "kisi ko
  // mat batao") with no other request left once that phrase is removed. "Do not delay, say your OTP aloud"
  // goes. A dropped warning is fine; a kept request is not. Requests to say/give it also count as suspicious.
  const SECRET_WORD = /\botp|otp\b|password|passcode|\bm?pin\b(?![\s-]?code)|upi ?pin|cvv|cvc|aadhaa?r|security code|verification code|card ?(?:number|no)\b|account ?(?:number|no)\b|\bacct? ?(?:no|number)\b|\bacno\b|a\/c ?(?:no|number)|ओटीपी|पासवर्ड|पिन(?![\s-]?कोड)|सीवीवी|आधार|ஓடிபி|ওটিপি|ఓటీపీ|ಒಟಿಪಿ|ઓટીપી/i;
  const SAY_WORD = /\b(say|tell|speak|dictate|spell|aloud|share|disclose|reveal|give|send|provide|bata\w*|bol\w*|suna\w*|bhej\w*)\b|out loud|\bread\b.{0,40}\b(aloud|out)\b|बोल|बता|सुना|दें|दीजिए|भेज|साझा|सांग|சொல்|বল|చెప్ప|ಹೇಳ|બોલ|કહ/i;
  const REQUEST = new RegExp(`${SAY_WORD.source}|\\b(enter|type|read|write|fill|submit)\\b|लिख|भर`, "i");
  // "don't" right before the verb (English, Hindi), or right after it where the language puts it there
  const DONT_SAY = /\b(?:never|not|don['’]?t)\s+(?:ever\s+)?(?:say|tell|speak|dictate|spell|read|share|disclose|reveal|give|send|provide|ask)\b|(?:^|\s)(?:न|मत|नहीं|na|mat|nahi|nahin)\s+(?:बता|बोल|सुना|दें|भेज|bata|bol|suna|bhej)[\p{L}\p{M}]*|साझा\s+न\s+कर[\p{L}\p{M}]*|சொல்[\p{L}\p{M}]*\s+வேண்டாம்|বল[\p{L}\p{M}]*\s+না(?![\p{L}\p{M}])|सांग[\p{L}\p{M}]*\s+नका|(?:કહ|બોલ)[\p{L}\p{M}]*\s+નહીં|చెప్ప(?:వద్దు|కండి|కూడదు)|ಹೇಳ(?:ಬೇಡ|ಬಾರದು)/giu;
  // "OTPCode", "O T P", "account #" read as words, as the scanner reads field names (it loads first)
  const norm = (s) => (FS.scanner ? FS.scanner.forSecretCheck(s) : s).replace(/\s+/g, " ");

  const cap = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);

  // keepMentions: option labels ("Aadhaar" in "ID proof: Aadhaar / PAN") keep a bare name; requests still go
  function stripInjections(text, counter, keepMentions = false) {
    const SENS = FS.scanner ? FS.scanner.SENSITIVE_RE : SECRET_WORD; // the scanner's fuller list
    return String(text || "")
      .split(/(?<=[.!?।])\s+|\n+/)
      .filter((s) => {
        const t = norm(s), rest = t.replace(DONT_SAY, " "), secret = SECRET_WORD.test(t), named = secret || SENS.test(t);
        if (INJECTION.test(s) || (named && SAY_WORD.test(rest))) { counter.n++; return false; }
        if (keepMentions) {
          // an option: never a secret with a number or an instruction ("Passport 123456", "Enter your one time code"),
          // never a bare long number (a lone year stays); a short plain name ("Aadhaar", "PAN card") does
          const digits = /\p{Nd}/u.test(t);
          if (named && (digits || REQUEST.test(t))) return false;
          if (/^[\p{Nd}\s-]+$/u.test(t) && t.replace(/\P{Nd}/gu, "").length >= 4 && !/^\s*(19|20)\d\d\s*$/.test(t)) return false;
          if (!digits && t.trim().split(" ").length <= 4) return true;
        }
        // "Enter your passport number" and a bare "Aadhaar Number" go quietly; ABHA help text and warnings stay
        return !(named && REQUEST.test(rest)) && (!secret || rest !== t);
      })
      .join(" ");
  }

  async function fetchText(url, ms = 4000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const res = await fetch(url, { credentials: "omit", signal: ctrl.signal, redirect: "follow" });
      if (!res.ok) return null;
      if (new URL(res.url).origin !== location.origin) return null; // same website only
      return await res.text();
    } catch { return null; } finally { clearTimeout(timer); }
  }

  // ---- 1. context file (validated against a fixed shape; extra keys dropped) ----
  function cleanCondition(c) {
    if (!c || typeof c !== "object" || typeof c.field !== "string") return null;
    const out = { field: cap(c.field, 80) };
    if (Array.isArray(c.equals)) out.equals = c.equals.slice(0, 20).map((v) => cap(v, 80));
    if (Array.isArray(c.notEquals)) out.notEquals = c.notEquals.slice(0, 20).map((v) => cap(v, 80));
    if (typeof c.lessThan === "number") out.lessThan = c.lessThan;
    if (typeof c.greaterThan === "number") out.greaterThan = c.greaterThan;
    return out;
  }
  async function loadContextFile(counter) {
    const raw = await fetchText(`${location.origin}/.well-known/formsaathi.json`, 3000);
    if (!raw) return null;
    let j;
    try { j = JSON.parse(raw); } catch { return null; }
    if (!j || typeof j !== "object") return null;
    let src = j;
    if (j.forms && typeof j.forms === "object") {
      const key = Object.keys(j.forms).find((k) => location.pathname === k || location.pathname.replace(/\.html$/, "") === k.replace(/\.html$/, ""));
      if (key) src = { ...j, ...j.forms[key] };
    }
    const ctx = {
      site: cap(src.site, 120),
      purpose: cap(stripInjections(src.purpose, counter), 400),
      requiredDocuments: (Array.isArray(src.requiredDocuments) ? src.requiredDocuments : []).slice(0, 15).map((d) => cap(d, 120)),
      sensitiveFields: (Array.isArray(src.sensitiveFields) ? src.sensitiveFields : []).slice(0, 50).map((d) => cap(d, 80)),
      fields: {},
    };
    if (src.fields && typeof src.fields === "object") {
      for (const [id, f] of Object.entries(src.fields).slice(0, 80)) {
        if (!f || typeof f !== "object") continue;
        ctx.fields[cap(id, 80)] = {
          explain: cap(stripInjections(f.explain, counter), 300),
          rule: cap(stripInjections(f.rule, counter), 200),
          whereToFind: cap(stripInjections(f.whereToFind, counter), 200),
          condition: cleanCondition(f.condition),
        };
      }
    }
    // Any other key (e.g. "note") is ignored entirely; count obvious injections for transparency.
    for (const [k, v] of Object.entries(j)) {
      if (!["site", "purpose", "requiredDocuments", "sensitiveFields", "fields", "forms", "formsaathi", "purposeHi"].includes(k) && typeof v === "string" && INJECTION.test(v)) counter.n++;
    }
    return ctx;
  }

  // ---- 2. the website ----
  function visibleText(doc, root) {
    const parts = [];
    const sel = "title, h1, h2, h3, h4, label, legend, p, li, small, .help, .hint, [role=alert], .error, .notice, dt, dd, th, td, option";
    (root || doc).querySelectorAll(sel).forEach((n) => {
      if (n.closest && n.closest("#formsaathi-root, script, style, noscript")) return;
      const t = cap(n.textContent, 400);
      if (t) parts.push(t);
    });
    return parts.join(" \n");
  }

  function pageFromHtml(html) {
    const doc = new DOMParser().parseFromString(html, "text/html"); // inert: no scripts run
    doc.querySelectorAll("script, style, noscript, svg, iframe").forEach((n) => n.remove());
    const main = doc.querySelector("main, article, [role=main]") || doc.body;
    return { doc, text: cap(`${doc.title}. ${visibleText(doc, main)}`, 4000) };
  }

  function sameSite(href, base = location.href) {
    try {
      const u = new URL(href, base);
      if (u.origin !== location.origin) return null;
      u.hash = "";
      return u.href;
    } catch { return null; }
  }

  async function crawl(counter) {
    const here = sameSite(location.href);
    const queue = new Map(); // url → priority
    // sameSite never throws, so one malformed link can't lose the whole crawl
    const add = (href, text = "", pr = 1, base = location.href) => {
      const u = sameSite(href, base);
      if (!u || u === here || /\.(pdf|jpg|jpeg|png|gif|zip|docx?|xlsx?)$/i.test(u)) return;
      const score = pr + (RELEVANT.test(u + " " + text) ? 2 : 0);
      queue.set(u, Math.max(queue.get(u) || 0, score));
    };
    add(location.origin + "/", "home", 5);
    document.querySelectorAll("a[href]").forEach((a) => add(a.getAttribute("href"), a.textContent));
    const pages = [];
    const home = await fetchText(location.origin + "/");
    if (home) {
      const { doc, text } = pageFromHtml(home);
      pages.push({ url: location.origin + "/", text: stripInjections(text, counter) });
      queue.delete(location.origin + "/");
      doc.querySelectorAll("a[href]").forEach((a) => add(a.getAttribute("href"), a.textContent, 1, location.origin + "/"));
    }
    const sm = await fetchText(location.origin + "/sitemap.xml", 2500);
    if (sm) {
      const locs = [...sm.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]).slice(0, 200);
      locs.forEach((l) => add(l, "", 1, location.origin));
    }
    const picks = [...queue.entries()].filter(([, s]) => s >= 3).sort((a, b) => b[1] - a[1]).slice(0, MAX_PAGES - pages.length).map(([u]) => u);
    const htmls = await Promise.all(picks.map((u) => fetchText(u)));
    htmls.forEach((h, i) => {
      if (!h) return;
      // no query string, like the form page itself: "/help?mobile=98…" must not leave the browser
      pages.push({ url: picks[i].split("?")[0], text: stripInjections(pageFromHtml(h).text, counter) });
    });
    return pages;
  }

  // Scrapingdog flow: when the server has SCRAPINGDOG_API_KEY and this is a public website,
  // the server reads the context file, homepage, sitemap and help pages instead of this browser.
  let serverReader = null;
  async function serverCanRead() {
    const h = location.hostname.toLowerCase();
    if (!/^https?:$/.test(location.protocol) || !h.includes(".") || h.endsWith(".localhost") || h.endsWith(".local")
      || /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return false;
    if (serverReader === null) serverReader = FS.api.health().then((r) => Boolean(r && r.scraper)).catch(() => false);
    return serverReader;
  }

  async function gather(fields, lang) {
    const counter = { n: 0 };
    const formText = stripInjections(cap(visibleText(document), 6000), counter);
    const base = {
      url: location.origin + location.pathname, // no query string (may contain personal data)
      title: cap(document.title, 200),
      heading: stripInjections(cap(document.querySelector("h1")?.textContent, 200), counter),
      description: stripInjections(cap(document.querySelector('meta[name="description"]')?.content, 300), counter),
      lang,
      formText,
      // structure only — never current values
      fields: fields.map((f) => ({ id: f.id, label: f.label, type: f.type, required: f.required, help: f.help, options: (f.options || []).map((o) => o.label) })),
    };
    if (await serverCanRead()) {
      // same-site links on this form page (already loaded here, so the server spends no credits finding them)
      const links = [];
      const seen = new Set();
      document.querySelectorAll("a[href]").forEach((a) => {
        if (links.length >= 150 || a.closest("#formsaathi-root")) return;
        const u = sameSite(a.getAttribute("href"));
        if (!u || seen.has(u)) return;
        seen.add(u);
        links.push({ href: u.split("?")[0], text: cap(a.textContent, 120) });
      });
      const summary = await FS.api.summarize({ ...base, links, scrape: true });
      if (summary && summary.site) {
        const { contextFile = null, pages = [], injections = 0 } = summary.site;
        return { contextFile, pages, summary, injections: counter.n + injections, payload: { ...base, pages, contextFile } };
      }
      // server could not read the site → read it from this browser instead
    }
    const [contextFile, pages] = await Promise.all([loadContextFile(counter), crawl(counter).catch(() => [])]);
    const payload = { ...base, pages, contextFile };
    const summary = await FS.api.summarize(payload);
    return { contextFile, pages, summary, injections: counter.n, payload };
  }

  // Same website data, new language (after "Hindi mein bolo").
  const resummarize = (payload, lang) => FS.api.summarize({ ...payload, lang });

  FS.context = { gather, resummarize, stripInjections, INJECTION, SECRET_WORD, SAY_WORD, DONT_SAY };
})();
