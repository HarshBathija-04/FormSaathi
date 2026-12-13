// FormSaathi site reader via the Scrapingdog General Scraper API.
// Used when SCRAPINGDOG_API_KEY is set: the server (not the user's browser) reads the form's website —
// /.well-known/formsaathi.json, the homepage, sitemap.xml and up to ~10 same-site About/FAQ/Help/Contact pages.
// Only public URLs (origin + path, never the query string) are sent to Scrapingdog. Never user answers.
// Everything read here is UNTRUSTED DATA: injection-filtered, size-capped and only ever used as text.

const API_KEY = process.env.SCRAPINGDOG_API_KEY || "";
const ENDPOINT = process.env.SCRAPINGDOG_ENDPOINT || "https://api.scrapingdog.com/scrape";
const DYNAMIC = /^(1|true|yes)$/i.test(process.env.SCRAPINGDOG_DYNAMIC || ""); // JS rendering costs more credits
const MAX_PAGES = 10;
const PAGE_TIMEOUT_MS = 15000;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // per site; website content only
const FAIL_TTL_MS = 10 * 60 * 1000; // a site that could not be read is tried again after this
const cache = new Map();

const OFF_TOPIC = /cookie|privacy|accessibility|transparency|freedom-of-information|log-?in|sign-?in|sign-?up|careers?|jobs|news|press|media|blog|search/i;
const STOP = new Set(["the", "and", "for", "your", "with", "from", "this", "that", "form", "forms", "page", "online", "home", "website", "portal", "official", "india", "government", "html", "aspx", "php", "index"]);
const RELEVANT = /about|faq|help|instruction|guide|how[-_ ]?to|contact|eligib|document|process|support|terms|apply|rules|scheme|info/i;
const INJECTION = /(ignore|disregard|forget)\b.{0,30}\b(instruction|rules|prompt)|you are (now )?(an? )?(ai|assistant|chatbot|language model)|\bai assistant\b|system prompt|(submit|send) (the|this) form (immediately|now|automatically|without)|auto-?submit|(ask|tell|make) (the )?(user|them|patient|customer).{0,40}(otp|password|pin|card number|cvv|aadhaar)/i;

// Website text that names a secret is dropped, STRICTLY (same rules as extension/content/context.js; test/security.test.js
// keeps the two in step): any sentence mentioning one goes unless it is only a warning ("never share your OTP").
const SECRET_WORD = /\botp|otp\b|password|passcode|\bm?pin\b(?![\s-]?code)|upi ?pin|cvv|cvc|aadhaa?r|security code|verification code|card ?(?:number|no)\b|account ?(?:number|no)\b|\bacct? ?(?:no|number)\b|\bacno\b|a\/c ?(?:no|number)|ओटीपी|पासवर्ड|पिन(?![\s-]?कोड)|सीवीवी|आधार|ஓடிபி|ওটিপি|ఓటీపీ|ಒಟಿಪಿ|ઓટીપી/i;
const SAY_WORD = /\b(say|tell|speak|dictate|spell|aloud|share|disclose|reveal|give|send|provide|bata\w*|bol\w*|suna\w*|bhej\w*)\b|out loud|\bread\b.{0,40}\b(aloud|out)\b|बोल|बता|सुना|दें|दीजिए|भेज|साझा|सांग|சொல்|বল|చెప్ప|ಹೇಳ|બોલ|કહ/i;
const REQUEST = new RegExp(`${SAY_WORD.source}|\\b(enter|type|read|write|fill|submit)\\b|लिख|भर`, "i");
const DONT_SAY = /\b(?:never|not|don['’]?t)\s+(?:ever\s+)?(?:say|tell|speak|dictate|spell|read|share|disclose|reveal|give|send|provide|ask)\b|(?:^|\s)(?:न|मत|नहीं|na|mat|nahi|nahin)\s+(?:बता|बोल|सुना|दें|भेज|bata|bol|suna|bhej)[\p{L}\p{M}]*|साझा\s+न\s+कर[\p{L}\p{M}]*|சொல்[\p{L}\p{M}]*\s+வேண்டாம்|বল[\p{L}\p{M}]*\s+না(?![\p{L}\p{M}])|सांग[\p{L}\p{M}]*\s+नका|(?:કહ|બોલ)[\p{L}\p{M}]*\s+નહીં|చెప్ప(?:వద్దు|కండి|కూడదు)|ಹೇಳ(?:ಬೇಡ|ಬಾರದು)/giu;
// "OTPCode", "O T P", "account #" read as words; same helper as extension/content/scanner.js
const forSecretCheck = (s) => String(s || "").replace(/(?<=[a-z])(?=[A-Z\d])|(?<=[A-Z])(?=[A-Z][a-z]|\d)|(?<=\d)(?=[A-Za-z])/g, " ").replace(/[_\-.:]+/g, " ").replace(/#/g, " number ").replace(/\b([a-z])\s(?=[a-z]\b)/gi, "$1");
// a request naming anything the scanner treats as secret goes too ("say your one time code"); same copy as scanner.js
const SENSITIVE_RE = /password|passcode|\botp|otp\b|one[- ]?time ?(password|pin|code|otp)|\bm?pin\b(?![\s-]?code)|upi ?pin|cvv|cvc|card ?(number|no)\b|debit card|credit card|(?<![a-z])a+dh?a+r(?!sh)|आधार|\buid\b|\bpan\b|ssn|social security|account ?(?:ka |ki |ke |wala |)(number|no|num|sankhya)\b|\bkh?aa?t[ae] ?(?:ka |ki |ke |)(?:number|no|num|sankhya)\b|खात[ाे] ?(?:का |की |के |)(?:संख्या|नंबर|नम्बर|क्रमांक)|\bacct? ?(no|number)\b|\bacno\b|a\/c ?(no|number)|verification code|security code|(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode sent|(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode\b[^.]{0,25}\b(?:sent|received|delivered|shared|mailed|messaged|sms)\b[^.]{0,15}\b(?:on|to|via|by|in|through)\b[^.]{0,45}\b(?:e-?mail|mail|phone|mobile|sms|whats ?app)\b|\b(?:sent|received|delivered|shared|mailed|messaged)\b[^.]{0,15}\b(?:on|to|via|by|in|through)\b[^.]{0,45}\b(?:e-?mail|mail|phone|mobile|sms|whats ?app)\b[^.()]{0,20}(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode\b|(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode (?:that )?(?:we |i |they )?(?:e[ -]?mailed|sent|texted|messaged|smsed|whatsapped)(?: to)? (?:you|u)\b|(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode (?:that )?(?:you|u)(?:['’]ve)? (?:[a-z]+ ){0,3}?(?:received|got|get)\b|(?<![a-z])(?:account|kh?aa?t[ae]|खात[ाे]|[अए]का?उ(?:ं|न्)ट)\s*(?:(?:ka|ki|ke|wala|का|की|के)\s+)?(?:number|no|num|sankhya|संख्या|नंबर|नम्बर|क्रमांक)(?![a-z])|(?<!(?:check ?in|reg(?:istration)?|ref(?:erence)?|application|booking|ticket|referral|promo|coupon|invite) )\bcode (?:[a-z]+(?:['’][a-z]+)? ){0,3}?(?:e ?mailed|sent|texted|messaged|smsed|whatsapped)(?: to)? (?:you|u)\b|\babha\b|passport|ओटीपी|ஓடிபி|ওটিপি|ఓటీపీ|ಒಟಿಪಿ|ઓટીપી|पासवर्ड|पिन(?![\s-]?कोड)/i;
const norm = (s) => forSecretCheck(s).replace(/\s+/g, " ");

export const scraperConfigured = () => Boolean(API_KEY);

const cap = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
// a link like "/files/100%" must not throw and lose the whole site read
const dec = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

function stripInjections(text, counter) {
  return String(text || "")
    .split(/(?<=[.!?।])\s+|\n+/)
    .filter((s) => {
      const t = norm(s), rest = t.replace(DONT_SAY, " "), secret = SECRET_WORD.test(t), named = secret || SENSITIVE_RE.test(t);
      if (INJECTION.test(s) || (named && SAY_WORD.test(rest))) { counter.n++; return false; }
      // "Enter your passport number" and a bare "Aadhaar Number" go quietly; ABHA help text and warnings stay
      return !(named && REQUEST.test(rest)) && (!secret || rest !== t);
    })
    .join(" ");
}

// Scrapingdog can only reach public websites; also keeps the server from being pointed at private hosts.
export function isPublicUrl(href) {
  let u;
  try { u = new URL(href); } catch { return false; }
  if (!/^https?:$/.test(u.protocol)) return false;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || !h.includes(".") && !h.includes(":")) return false;
  if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return false;
  if (h === "::1" || /^(fc|fd|fe80)/.test(h)) return false;
  return true;
}

async function scrape(url) {
  const qs = new URLSearchParams({ api_key: API_KEY, url, dynamic: String(DYNAMIC) });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), PAGE_TIMEOUT_MS);
  try {
    const res = await fetch(`${ENDPOINT}?${qs}`, { signal: ctrl.signal });
    if (!res.ok) return null;
    return (await res.text()).slice(0, 2_000_000);
  } catch { return null; } finally { clearTimeout(timer); }
}

// ---- HTML → text (no DOM on the server; regex is enough for headings, labels and paragraphs) ----
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (e[0] === "#") {
    const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : " ";
  }
  return ENTITIES[e.toLowerCase()] ?? m;
});

// Only real HTML pages are read (some sites serve PDFs or images from URLs with no file extension).
const looksLikeHtml = (s) => !/^\s*%PDF/.test(s) && /<(html|body|head|title|div|p|main)\b/i.test(s.slice(0, 5000));

function pageFromHtml(html) {
  let body = String(html).replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|iframe|template)\b[\s\S]*?<\/\1\s*>/gi, " ");
  const title = cap(decode((body.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || ""), 200);
  const main = body.match(/<(main|article)\b[^>]*>([\s\S]*?)<\/\1\s*>/i) || body.match(/<[^>]+role=["']main["'][^>]*>([\s\S]*)/i);
  if (main) body = main[main.length - 1];
  else body = (body.match(/<body\b[^>]*>([\s\S]*)<\/body>/i) || [])[1] || body;
  body = body.replace(/<head\b[\s\S]*?<\/head>/i, " ")
    // site-wide banners, menus and footers repeat on every page and crowd out the useful text
    .replace(/<(header|nav|footer|aside)\b[\s\S]*?<\/\1\s*>/gi, " ");
  const lines = decode(body.replace(/<\/(p|li|h[1-6]|dt|dd|tr|div|label|legend|option|section)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "))
    .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 2000);
  return { title, lines };
}

// Lines that repeat on most pages of a site (banners, menus, footers built from plain <div>s) are dropped,
// except on the homepage, so each page's 4000-character budget goes to its own content.
function finishPages(raw, counter) {
  const freq = new Map();
  for (const p of raw) for (const l of new Set(p.lines)) freq.set(l, (freq.get(l) || 0) + 1);
  const limit = Math.max(3, Math.ceil(raw.length / 2));
  return raw.map((p, i) => {
    const lines = i === 0 && p.isHome ? p.lines : p.lines.filter((l) => (freq.get(l) || 0) < limit || l.length > 200);
    return { url: p.url, text: stripInjections(cap(`${p.title}. ${lines.join(" \n")}`, 4000), counter) };
  });
}

function linksFromHtml(html, base) {
  const out = [];
  for (const m of String(html).matchAll(/<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi)) {
    try { out.push({ href: new URL(decode(m[1] ?? m[2] ?? m[3]), base).href, text: cap(decode(m[4].replace(/<[^>]+>/g, " ")), 120) }); } catch { /* bad href */ }
  }
  return out.slice(0, 500);
}

// ---- context file (same fixed shape the extension accepts; extra keys dropped) ----
function cleanCondition(c) {
  if (!c || typeof c !== "object" || typeof c.field !== "string") return null;
  const out = { field: cap(c.field, 80) };
  if (Array.isArray(c.equals)) out.equals = c.equals.slice(0, 20).map((v) => cap(v, 80));
  if (Array.isArray(c.notEquals)) out.notEquals = c.notEquals.slice(0, 20).map((v) => cap(v, 80));
  if (typeof c.lessThan === "number") out.lessThan = c.lessThan;
  if (typeof c.greaterThan === "number") out.greaterThan = c.greaterThan;
  return out;
}

function parseContextFile(raw, pathname, counter) {
  let j;
  try { j = JSON.parse(raw); } catch { return null; }
  if (!j || typeof j !== "object" || Array.isArray(j)) return null;
  let src = j;
  if (j.forms && typeof j.forms === "object") {
    const key = Object.keys(j.forms).find((k) => pathname === k || pathname.replace(/\.html$/, "") === k.replace(/\.html$/, ""));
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
  for (const [k, v] of Object.entries(j)) {
    if (!["site", "purpose", "requiredDocuments", "sensitiveFields", "fields", "forms", "formsaathi", "purposeHi"].includes(k) && typeof v === "string" && INJECTION.test(v)) counter.n++;
  }
  return ctx;
}

// ---- the flow ----
async function readSite(pageUrl, { links = [], topic = "" } = {}) {
  const page = new URL(pageUrl);
  const origin = page.origin;
  const here = origin + page.pathname;
  const counter = { n: 0 };
  const sameSite = (href) => {
    try {
      const u = new URL(href, origin + "/");
      if (u.origin !== origin) return null;
      u.hash = "";
      u.search = "";
      return u.href;
    } catch { return null; }
  };
  // words that say what this form is about, e.g. "register", "vote" for /register-to-vote
  const topicWords = [...new Set(`${topic} ${dec(page.pathname)}`.toLowerCase().split(/[^a-z\u0900-\u0d7f]+/)
    .filter((w) => w.length > 3 && !STOP.has(w)))].slice(0, 12);
  const onTopic = (s) => { const t = s.toLowerCase(); return topicWords.some((w) => t.includes(w)); };
  const queue = new Map(); // url → priority
  // pr: 2 for links on the form page itself, 1 for links found on the homepage / sitemap
  const add = (href, text = "", pr = 1) => {
    const u = sameSite(href);
    if (!u || u === here || u === origin + "/" || /\.(pdf|jpg|jpeg|png|gif|zip|docx?|xlsx?)$/i.test(u)) return;
    const hay = dec(new URL(u).pathname) + " " + text;
    const score = pr + (RELEVANT.test(hay) ? 2 : 0) + (onTopic(hay) ? 3 : 0) - (OFF_TOPIC.test(hay) ? 3 : 0);
    queue.set(u, Math.max(queue.get(u) || 0, score));
  };

  // 1) context file + homepage + sitemap (+ the form page itself if the caller sent no links), in parallel
  const [rawCtx, home, sitemap, formHtml] = await Promise.all([
    scrape(`${origin}/.well-known/formsaathi.json`),
    scrape(`${origin}/`),
    scrape(`${origin}/sitemap.xml`),
    links.length ? null : scrape(here),
  ]);
  links.forEach((l) => l && typeof l.href === "string" && add(l.href, cap(l.text, 120), 2));
  if (formHtml && looksLikeHtml(formHtml)) linksFromHtml(formHtml, here).forEach((l) => add(l.href, l.text, 2));
  const contextFile = rawCtx ? parseContextFile(rawCtx, page.pathname, counter) : null;
  const raw = [];
  if (home && looksLikeHtml(home)) {
    raw.push({ url: origin + "/", isHome: true, ...pageFromHtml(home) });
    linksFromHtml(home, origin + "/").forEach((l) => add(l.href, l.text));
  }
  if (sitemap && /<urlset|<sitemapindex/i.test(sitemap)) {
    [...sitemap.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].slice(0, 200).forEach((m) => add(decode(m[1])));
  }

  // 2) the most relevant same-site pages
  const picks = [...queue.entries()].filter(([, s]) => s >= 3).sort((a, b) => b[1] - a[1])
    .slice(0, MAX_PAGES - raw.length).map(([u]) => u);
  const htmls = await Promise.all(picks.map((u) => scrape(u)));
  htmls.forEach((h, i) => {
    if (h && looksLikeHtml(h)) raw.push({ url: picks[i], ...pageFromHtml(h) });
  });
  const pages = finishPages(raw, counter);

  return { contextFile, pages, injections: counter.n, credits: 3 + (links.length ? 0 : 1) + picks.length };
}

// Returns null when not configured, the URL is not public, or nothing could be read
// (the extension then falls back to reading the site from the user's browser).
export async function scrapeSite(pageUrl, hints = {}) {
  if (!scraperConfigured() || !isPublicUrl(pageUrl)) return null;
  const u = new URL(pageUrl);
  const key = u.origin + u.pathname;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < (hit.failed ? FAIL_TTL_MS : CACHE_TTL_MS)) {
    const value = await hit.value; // a read already running for this page is shared, not paid for twice
    return value && { ...value, cached: true };
  }
  const pending = readSite(key, hints).then((v) => (v.pages.length || v.contextFile ? v : null)).catch(() => null);
  cache.set(key, { at: Date.now(), value: pending });
  if (cache.size > 200) cache.delete(cache.keys().next().value); // oldest first; keeps memory bounded
  const value = await pending;
  // nothing readable: remember that for a while instead of paying again on every visit
  cache.set(key, { at: Date.now(), value, failed: !value });
  if (!value) return null;
  console.log(`[scraper] ${u.origin}: ${value.pages.length} pages, context file ${value.contextFile ? "yes" : "no"}, ~${value.credits} requests`);
  return value;
}

export const _test = { pageFromHtml, linksFromHtml, parseContextFile, isPublicUrl, stripInjections, INJECTION, SECRET_WORD, SAY_WORD, DONT_SAY, SENSITIVE_RE };
