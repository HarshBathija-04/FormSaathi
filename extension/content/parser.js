// FormSaathi parser — runs 100% in the browser. User speech never leaves the page for parsing.
// Pulls only the useful part from natural, mixed-language answers and NEVER guesses:
// if it cannot get a confident value it returns {ok:false} and the agent asks again.
(() => {
  const FS = window.FS;
  if (FS.parser) return;
  const { V, CMD, detectLangSwitch, friendlyLabel } = FS.i18n;

  // ---------- basics ----------
  const DEV_DIGITS = { "०": 0, "१": 1, "२": 2, "३": 3, "४": 4, "५": 5, "६": 6, "७": 7, "८": 8, "९": 9 };
  function norm(s) {
    return String(s || "")
      .replace(/[०-९]/g, (d) => DEV_DIGITS[d])
      .toLowerCase()
      .replace(/[“”"!?,;।|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  const words = (s) => norm(s).split(" ").filter(Boolean);
  function hasPhrase(text, list) {
    const padded = ` ${norm(text).replace(/[.]/g, " ")} `;
    return list.some((p) => padded.includes(` ${p} `));
  }
  const isNo = (t) => hasPhrase(t, V.no);
  const isYes = (t) => !isNo(t) && hasPhrase(t, V.yes);

  // ---------- Devanagari → Latin (for names/addresses on English forms) ----------
  const CONS = { "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n", "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n", "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh", "ष": "sh", "स": "s", "ह": "h", "ळ": "l", "क़": "q", "ख़": "kh", "ग़": "gh", "ज़": "z", "ड़": "r", "ढ़": "rh", "फ़": "f" };
  const NUKTA = { "क": "क़", "ख": "ख़", "ग": "ग़", "ज": "ज़", "ड": "ड़", "ढ": "ढ़", "फ": "फ़" };
  const VOW = { "अ": "a", "आ": "a", "इ": "i", "ई": "i", "उ": "u", "ऊ": "u", "ऋ": "ri", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "o" };
  const MATRA = { "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o" };
  // English words people say in Hindi addresses, spelled the usual way
  const DEV_WORDS = { "नंबर": "number", "नम्बर": "number", "सेक्टर": "sector", "रोड": "road", "फ्लैट": "flat", "फ़्लैट": "flat", "ब्लॉक": "block", "कॉलोनी": "colony", "स्ट्रीट": "street", "हाउस": "house", "फ्लोर": "floor", "अपार्टमेंट": "apartment", "बिल्डिंग": "building", "टावर": "tower", "फेज": "phase", "फेज़": "phase", "मार्केट": "market", "स्टेशन": "station", "हॉस्पिटल": "hospital", "स्कूल": "school" };
  function translitWord(w) {
    if (DEV_WORDS[w]) return DEV_WORDS[w];
    const chars = [...w];
    const syl = []; // {c, v, inherent}
    let out = "";
    for (let i = 0; i < chars.length; i++) {
      let ch = chars[i];
      if (chars[i + 1] === "़" && NUKTA[ch]) { ch = NUKTA[ch]; i++; }
      if (CONS[ch]) {
        const nx = chars[i + 1];
        if (MATRA[nx]) { syl.push({ c: CONS[ch], v: MATRA[nx] }); i++; }
        else if (nx === "्") { syl.push({ c: CONS[ch], v: "" }); i++; }
        else syl.push({ c: CONS[ch], v: "a", inherent: true });
      } else if (VOW[ch]) syl.push({ c: "", v: VOW[ch] });
      else if (ch === "ं" || ch === "ँ") syl.push({ c: "n", v: "" });
      else if (ch === "ः") syl.push({ c: "h", v: "" });
      else syl.push({ c: ch, v: "" });
    }
    // schwa deletion: word-final, then medial V C [a] C V
    if (syl.length > 1 && syl[syl.length - 1].inherent) syl[syl.length - 1].v = "";
    for (let i = syl.length - 2; i >= 1; i--) {
      if (syl[i].inherent && syl[i - 1].v && syl[i + 1].v && syl[i + 1].c) { syl[i].v = ""; i--; }
    }
    for (const s of syl) out += s.c + s.v;
    return out;
  }
  const hasDev = (s) => /[ऀ-ॿ]/.test(s);
  // transliterate only the Devanagari runs, so punctuation ("रामपुर,") doesn't break word endings
  const translit = (s) => (hasDev(s) ? s.replace(/[ऀ-ॿ]+/g, (w) => translitWord(w)) : s);
  const titleCase = (s) => s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());

  // ---------- numbers ----------
  const SMALL = {
    zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
    twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
    shunya: 0, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, chhah: 6, saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, baarah: 12, terah: 13, chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20, tees: 30, chalis: 40, chaalis: 40, pachas: 50, pachaas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90,
    "शून्य": 0, "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5, "छह": 6, "छः": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10, "ग्यारह": 11, "बारह": 12, "तेरह": 13, "चौदह": 14, "पंद्रह": 15, "सोलह": 16, "सत्रह": 17, "अठारह": 18, "उन्नीस": 19, "बीस": 20, "तीस": 30, "चालीस": 40, "पचास": 50, "साठ": 60, "सत्तर": 70, "अस्सी": 80, "नब्बे": 90,
  };
  const MULT = { hundred: 100, sau: 100, "सौ": 100, thousand: 1000, hazaar: 1000, hazar: 1000, "हज़ार": 1000, "हजार": 1000, lakh: 100000, lac: 100000, "लाख": 100000, crore: 10000000, karod: 10000000, "करोड़": 10000000 };

  // "likh do" / "bhar do" / "लिख दो" = "write / fill it in": that "do" is a verb, not the number 2
  const VERB_DO = /(^|\s)(likh|likho|bhar|daal|dal|kar|de|rakh|लिख|भर|डाल|कर|दे|रख)\s+(do|dijiye|dijie|dena|दो|दीजिए|दीजिये|देना)(?=\s|$)/g;
  const numText = (text) => norm(text).replace(VERB_DO, "$1");

  // "thirty five" → "35", "50 hazaar" → "50000"
  function wordsToNumbers(text) {
    const toks = numText(text).replace(/(\d),(\d)/g, "$1$2").split(" ");
    const out = [];
    let total = null, cur = 0;
    const flush = () => { if (total !== null) { out.push(String(total + cur)); total = null; cur = 0; } };
    for (const tk of toks) {
      const isNum = /^\d+(\.\d+)?$/.test(tk);
      if (isNum || tk in SMALL) {
        const v = isNum ? Number(tk) : SMALL[tk];
        // "35 53" or "five six" are separate numbers; "thirty five" / "50 hazaar" are one.
        if (total !== null && (isNum || (cur > 0 && cur % 100 !== 0 && (v >= 10 || cur % 10 !== 0)))) flush();
        if (total === null) total = 0;
        cur += v;
      } else if (tk in MULT && total !== null) {
        const m = MULT[tk];
        if (m === 100) cur = (cur || 1) * 100;
        else { total += (cur || 1) * m; cur = 0; }
      } else if (tk === "and" && total !== null) {
        continue;
      } else { flush(); out.push(tk); }
    }
    flush();
    return out.join(" ");
  }
  const allNumbers = (text) => (wordsToNumbers(text).match(/\d+(\.\d+)?/g) || []).map(Number);

  // phone/PIN: every spoken digit counts, "double five" → 55
  function spokenDigits(text) {
    const toks = numText(text).replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/);
    let s = "", rep = 1, tens = null; // "ninety eight" said in pairs is 98: a tens word waits for its digit
    const put = (d) => { s += rep > 1 && d.length === 1 ? d.repeat(rep) : d; rep = 1; };
    for (const tk of toks) {
      const v = tk in SMALL ? SMALL[tk] : null;
      if (tens !== null && v !== null && v >= 1 && v <= 9) { put(String(tens + v)); tens = null; continue; }
      if (tens !== null) { put(String(tens)); tens = null; }
      if (tk === "double" || tk === "dabal") { rep = 2; continue; }
      if (tk === "triple" || tk === "tripal") { rep = 3; continue; }
      if (v !== null && v >= 20 && v < 100 && v % 10 === 0) { tens = v; continue; }
      if (/^\d+$/.test(tk)) put(tk);
      else if (v !== null) put(String(v));
    }
    if (tens !== null) put(String(tens));
    return s;
  }
  const spellDigits = (s) => String(s).split("").join(" ");
  // "98… nahi 98…": a correction word starts a new try; "mobile no 98…" / "no. 98…" means "number", not a correction
  const CORRECTION = /(?<![\p{L}\p{M}])(?:nahi|nahin|not|galat|sorry|matlab|नहीं|नही|गलत|ग़लत|(?<!(?:mobile|phone|contact|whatsapp|pin|code|my|mera|meri|apna)\s+)no(?!\s*[.:#]))(?![\p{L}\p{M}])/iu;
  // digits of the latest try that has any; never glue two tries together
  function lastTry(text) {
    const tries = String(text || "").split(CORRECTION).map(spokenDigits).filter(Boolean);
    return { d: tries[tries.length - 1] || "", fixed: tries.length > 1 };
  }

  // ---------- dates ----------
  const MONTHS = [
    ["january", "jan", "janvari", "janwari", "जनवरी"], ["february", "feb", "farvari", "farwari", "फरवरी", "फ़रवरी"], ["march", "mar", "maarch", "मार्च"],
    ["april", "apr", "aprail", "अप्रैल"], ["may", "mai", "मई"], ["june", "jun", "joon", "जून"], ["july", "jul", "julai", "जुलाई"],
    ["august", "aug", "agast", "अगस्त"], ["september", "sep", "sept", "sitambar", "सितंबर", "सितम्बर"], ["october", "oct", "aktubar", "अक्टूबर"],
    ["november", "nov", "navambar", "नवंबर", "नवम्बर"], ["december", "dec", "disambar", "दिसंबर", "दिसम्बर"],
  ];
  const MONTH_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function parseDate(text) {
    let t = wordsToNumbers(text).replace(/(\d+)(st|nd|rd|th)\b/g, "$1");
    const today = new Date();
    if (/\b(today|aaj)\b|आज/.test(t)) return mk(today.getDate(), today.getMonth() + 1, today.getFullYear());
    // "kal" is also "yesterday" in Hindi, but a date asked for on a form ("visit date") means the coming one
    const ahead = /\b(day after tomorrow|parso|parson|parsoon)\b|परसों/.test(t) ? 2 : /\b(tomorrow|kal)\b|(^|\s)कल(\s|$)/.test(t) ? 1 : 0;
    if (ahead) { const d = new Date(Date.now() + ahead * 864e5); return mk(d.getDate(), d.getMonth() + 1, d.getFullYear()); }
    let month = null;
    for (let i = 0; i < 12; i++) {
      for (const m of MONTHS[i]) {
        const re = hasDev(m) ? new RegExp(m) : new RegExp(`\\b${m}\\b`);
        if (re.test(t)) { month = i + 1; t = t.replace(re, " "); break; }
      }
      if (month) break;
    }
    const nums = (t.match(/\d+/g) || []).map(Number);
    let d, m, y;
    if (month) {
      m = month;
      y = nums.find((n) => n > 31 || String(n).length === 4);
      d = nums.find((n) => n >= 1 && n <= 31 && n !== y);
    } else if (nums.length >= 3) {
      [d, m, y] = nums.slice(-3);
    } else {
      const one = t.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/);
      if (one) [d, m, y] = one.slice(1).map(Number);
    }
    if (y !== undefined && y < 100) y += y > (today.getFullYear() % 100) + 1 ? 1900 : 2000;
    return mk(d, m, y);
  }
  function mk(d, m, y) {
    if (!d || !m || !y) return null;
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d || y < 1900 || y > 2100) return null;
    return { d, m, y };
  }

  // ---------- filler removal ----------
  const LEAD = [
    /^(ji|haan|ha|ok|okay|so|um+|uh+|acha|achha|accha|अच्छा|जी|हाँ|हां|theek hai)\s+/,
    /^(mera|meri|mere|my|apna|apni|hamara|हमारा|मेरा|मेरी|मेरे|अपना|अपनी)\s+/,
    /^(father'?s?|pita ?ji|pitaji|papa|pita|पिता ?जी|पिता|पापा|husband'?s?|pati|पति)\s+(ka|ki|का|की)?\s*/,
    /^(full |poora |pura |पूरा )?(name|naam|नाम)\s*(is|hai|है|h)?\s+/,
    /^(i am|i'm|this is|it is|it's|main|मैं|मै)\s+/,
    /^(address|pata|पता|village|gaon|gaanv|गाँव|गांव|ghar)\s*(is|hai|है|h|ka|का)?\s+/,
    /^(the |is |hai |है )/,
  ];
  const TRAIL = /\s+(hai|he|h|hoon|hun|hu|है|हूँ|हूं|हैं|hain|ji|जी|please|sir|madam|naam hai|नाम है|bolte hain|कहते हैं)$/;
  const LEAD_I = LEAD.map((re) => new RegExp(re.source, "i"));
  const TRAIL_I = new RegExp(TRAIL.source, "i");
  // keepCase: for addresses/free text keep the user's capitals and commas
  function stripFillers(text, keepCase = false) {
    let s = keepCase
      ? String(text || "").replace(/[०-९]/g, (d) => DEV_DIGITS[d]).replace(/\s+/g, " ").trim()
      : norm(text);
    s = s.replace(/[.]+$/, "");
    for (let pass = 0; pass < 4; pass++) {
      const before = s;
      for (const re of LEAD_I) s = s.replace(re, "");
      while (TRAIL_I.test(s)) s = s.replace(TRAIL_I, "");
      if (s === before) break;
    }
    return s.trim();
  }

  // ---------- choice matching ----------
  const SYN = [
    [/^male$|^man$|^m$|purush|gents/i, ["male", "man", "purush", "aadmi", "mard", "ladka", "gents", "पुरुष", "आदमी", "मर्द", "लड़का"]],
    [/female|woman|^f$|mahila|ladies/i, ["female", "woman", "lady", "mahila", "aurat", "stree", "ladki", "महिला", "औरत", "स्त्री", "लड़की"]],
    [/transgender|other|anya|^t$/i, ["transgender", "other", "anya", "kinnar", "अन्य", "किन्नर", "ट्रांसजेंडर"]],
    [/^yes$|^haan$/i, ["yes", "haan", "han", "ha", "हाँ", "हां", "ji haan", "hai", "है"]],
    [/^no$|^nahi$/i, ["no", "nahi", "nahin", "नहीं", "ना", "nahi hai", "नहीं है"]],
    [/farmer|agricultur|kisan/i, ["farmer", "kisan", "kheti", "किसान", "खेती", "agriculture", "farming"]],
    [/salaried|job|service/i, ["salaried", "naukri", "job", "service", "नौकरी", "salary", "sarkari naukri", "private job"]],
    [/self|business/i, ["business", "dukaan", "dukan", "vyapar", "दुकान", "व्यापार", "self employed", "khud ka kaam", "apna kaam"]],
    [/daily wage|labour|labor/i, ["mazdoor", "majdoor", "mazdoori", "majduri", "मज़दूर", "मजदूर", "मजदूरी", "daily wage", "labour", "dihadi", "दिहाड़ी"]],
    [/student/i, ["student", "padhai", "vidyarthi", "छात्र", "पढ़ाई", "school", "college"]],
    [/homemaker|housewife/i, ["homemaker", "housewife", "grihini", "गृहिणी", "ghar ka kaam", "घर का काम"]],
    [/retired|pension/i, ["retired", "pension", "pensioner", "रिटायर", "पेंशन"]],
    [/basic|bsbda|zero/i, ["basic", "zero balance", "bsbda", "बेसिक", "ज़ीरो बैलेंस", "जीरो बैलेंस", "zero"]],
    [/regular/i, ["regular", "normal", "रेगुलर", "सामान्य खाता"]],
    [/general medicine/i, ["general", "fever", "bukhar", "बुखार", "general medicine", "khansi", "खांसी", "bp", "sugar"]],
    [/paediatric|pediatric/i, ["bachcha", "bacche", "bachche", "बच्चा", "बच्चे", "child", "children", "baccha", "paediatrics", "pediatrics"]],
    [/gynae|gyne|obstetric/i, ["pregnancy", "garbh", "गर्भ", "prasuti", "प्रसूति", "gynaecology", "gynecology", "mahila rog", "महिला रोग"]],
    [/orthop/i, ["haddi", "हड्डी", "bone", "joint", "orthopaedics", "fracture", "jodo", "जोड़"]],
    [/\bent\b/i, ["ent", "kaan", "naak", "gala", "कान", "नाक", "गला", "ear", "nose", "throat"]],
    [/eye|ophthal/i, ["eye", "aankh", "ankh", "आँख", "आंख", "eyes", "nazar"]],
    [/ayushman|pm-jay/i, ["ayushman", "आयुष्मान", "pm jay", "pmjay", "ayushman bharat"]],
    [/state/i, ["state", "rajya", "राज्य", "sarkari yojana"]],
    [/private/i, ["private", "प्राइवेट", "niji", "निजी"]],
  ];
  const ORD = [["first", "pehla", "pahla", "पहला", "1st", "ek"], ["second", "doosra", "dusra", "दूसरा", "2nd"], ["third", "teesra", "तीसरा", "3rd"], ["fourth", "chautha", "चौथा", "4th"], ["fifth", "paanchva", "पाँचवा", "5th"]];

  function lev(a, b) {
    const m = a.length, n = b.length;
    if (!m || !n) return Math.max(m, n);
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  const sim = (a, b) => 1 - lev(a, b) / Math.max(a.length, b.length, 1);

  function rangeOf(label) {
    const l = wordsToNumbers(label.toLowerCase().replace(/₹|rs\.?|inr/g, " "));
    const nums = (l.match(/\d+(\.\d+)?/g) || []).map(Number);
    const lakh = /lakh|lac/.test(l) ? 100000 : /thousand|hazaar|k\b/.test(l) ? 1000 : 1;
    const v = nums.map((n) => (n >= 1000 ? n : n * lakh));
    if (/below|under|less|upto|up to|kam/.test(l) && v.length) return [0, v[0]];
    if (/above|more|over|zyada|plus|\+/.test(l) && v.length) return [v[0], Infinity];
    if (v.length >= 2) return [v[0], v[1]];
    return null;
  }

  function matchChoice(field, texts) {
    const opts = field.options || [];
    const scores = new Map(); // option index → best score
    // words shared by several options ("lakh", "savings") say nothing about which one was meant
    const wordCount = new Map();
    opts.forEach((o) => new Set(norm(o.label).split(/[\s\/()\-–]+/)).forEach((w) => wordCount.set(w, (wordCount.get(w) || 0) + 1)));
    const consider = (idx, score) => scores.set(idx, Math.max(scores.get(idx) || 0, Math.round(score * 1000) / 1000));
    for (const raw of texts) {
      const t = norm(raw), tl = norm(translit(raw));
      const padded = ` ${t} `, paddedL = ` ${tl} `;
      opts.forEach((o, idx) => {
        const ol = norm(o.label);
        let score = 0;
        if (t === ol || tl === ol) score = 1;
        else if (ol.length > 2 && (padded.includes(` ${ol} `) || paddedL.includes(` ${ol} `))) score = 0.95;
        for (const [re, syns] of SYN) {
          if (re.test(o.label) || re.test(o.value)) {
            if (syns.some((s) => padded.includes(` ${s} `) || paddedL.includes(` ${s} `) || t.includes(s) && s.length > 4)) score = Math.max(score, 0.9);
          }
        }
        const ow = ol.split(/[\s\/()\-–]+/).filter((w) => w.length > 3 && wordCount.get(w) === 1);
        const hits = ow.filter((w) => paddedL.includes(` ${w} `) || padded.includes(` ${w} `)).length;
        if (hits) score = Math.max(score, 0.6 + 0.3 * (hits / ow.length));
        score = Math.max(score, sim(tl, ol) > 0.8 ? sim(tl, ol) * 0.9 : 0);
        if (score) consider(idx, score);
      });
      // amounts → ranges ("50 hazaar", "do lakh")
      let amt = allNumbers(raw).pop();
      // "ek lakh se kam" is below 1 lakh, "5 lakh se zyada" above 5 lakh: nudge the amount off the boundary
      if (/\b(kam|below|less|under|neeche|niche)\b|कम|नीचे/.test(t)) amt -= 1;
      else if (/\b(zyada|jyada|above|more|over|upar|adhik)\b|ज़्यादा|ज्यादा|अधिक|ऊपर/.test(t)) amt += 1;
      if (amt > 0) {
        opts.forEach((o, idx) => {
          const r = rangeOf(o.label);
          if (r && amt >= r[0] && amt < r[1]) consider(idx, 0.92);
        });
      }
      ORD.forEach((ws, i) => {
        if (i < opts.length && ws.some((w) => padded.includes(` ${w} `)) && /option|number|wala|vala|वाला|first|second|third|pehla|doosra|teesra|पहला|दूसरा|तीसरा/.test(t)) consider(i, 0.8);
      });
    }
    const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
    if (!ranked.length || ranked[0][1] < 0.6) return null;
    const second = ranked[1] ? ranked[1][1] : 0;
    if (second && ranked[0][1] - second < 0.05 && ranked[0][1] < 0.95) return null; // ambiguous → ask again
    return opts[ranked[0][0]];
  }

  // ---------- main extraction ----------
  function extract(field, text, alts = []) {
    const texts = [text, ...alts].filter(Boolean);
    const kind = field.kind;
    if (kind === "choice") {
      const o = matchChoice(field, texts);
      return o ? { ok: true, value: o.value, display: o.label, speak: o.label } : { ok: false, reason: "nomatch" };
    }
    if (kind === "check") {
      if (isYes(text)) return { ok: true, value: true, display: "✔", speak: "✔" };
      if (isNo(text)) return { ok: true, value: false, display: "✘", speak: "✘" };
      return { ok: false };
    }
    let firstFail = null;
    for (const t of texts) {
      const r = extractOne(field, t);
      if (r.ok) return r;
      firstFail = firstFail || r; // keep the reason from what the person most likely said
    }
    return firstFail || { ok: false };
  }

  // ---------- names: spelled letters and usual spellings ----------
  // What speech recognition writes when someone says a letter's name, in English and Hindi.
  const LETTER_NAMES = {
    a: ["ay", "eh"], b: ["bee", "be"], c: ["see", "sea", "si"], d: ["dee", "di"], e: ["ee"], f: ["ef", "eff"],
    g: ["gee", "ji", "jee"], h: ["aitch", "aych", "etch", "edge"], i: ["eye", "aye"], j: ["jay", "je"], k: ["kay", "ke"],
    l: ["el", "ell"], m: ["em"], n: ["en"], o: ["oh"], p: ["pee", "pe"], q: ["queue", "cue", "kyu"], r: ["are", "ar", "aar"],
    s: ["es", "ess"], t: ["tee", "tea", "ti"], u: ["you", "yu"], v: ["vee", "vi"], w: ["doubleu"], x: ["ex"],
    y: ["why", "wai", "vai"], z: ["zed", "zee", "jed"],
  };
  const DEV_LETTERS = { "ए": "a", "बी": "b", "सी": "c", "डी": "d", "ई": "e", "एफ": "f", "एफ़": "f", "जी": "g", "एच": "h", "आई": "i",
    "जे": "j", "के": "k", "एल": "l", "एम": "m", "एन": "n", "ओ": "o", "पी": "p", "क्यू": "q", "आर": "r", "एस": "s", "टी": "t",
    "यू": "u", "वी": "v", "डब्ल्यू": "w", "डबल्यू": "w", "एक्स": "x", "वाई": "y", "ज़ेड": "z", "जेड": "z" };
  const LETTER_OF = {};
  for (const [l, names] of Object.entries(LETTER_NAMES)) for (const n of names) LETTER_OF[n] = l;
  // a token is a letter for sure (single Latin letter, Hindi letter name) or maybe (an English word like "are")
  const sureLetter = (w) => (/^[a-z]$/.test(w) ? w : DEV_LETTERS[w] || null);
  const maybeLetter = (w) => sureLetter(w) || LETTER_OF[w] || null;
  // Surnames and name endings that are written as a separate word, used to split a spelled run
  // like "p o o j a j a i n" into "Pooja Jain".
  const SURNAMES = ["kumar", "kumari", "singh", "devi", "kaur", "jain", "sharma", "verma", "varma", "gupta", "yadav", "patel", "shah",
    "khan", "mishra", "pandey", "tiwari", "chauhan", "rathore", "reddy", "rao", "nair", "iyer", "das", "prasad", "ali", "ahmed",
    "begum", "bano", "chaudhary", "choudhary", "thakur", "joshi", "mehta", "agarwal", "aggarwal", "saxena", "srivastava",
    "tripathi", "dubey", "dwivedi", "meena", "gill", "banerjee", "mukherjee", "chatterjee", "ghosh", "bose", "sen", "roy",
    "naidu", "pillai", "menon", "bhat", "kulkarni", "patil", "deshmukh", "pawar", "jadhav", "shinde", "sinha", "jha",
    "pathak", "shukla", "bajaj", "kapoor", "malhotra", "arora", "bansal", "goyal", "mittal", "garg", "sethi", "chopra"];
  function splitRun(w) {
    for (const s of SURNAMES) {
      if (w.length - s.length >= 3 && w.endsWith(s)) return [...splitRun(w.slice(0, -s.length)), s];
    }
    return [w];
  }
  // "P O O J A  J A I N", "p-o-o-j-a", "R for Ram", "double S", "पी ओ ओ जे ए" → whole words.
  // Returns {text, spelled: [words]} — spelled words are kept exactly as spelled.
  function joinSpelled(text) {
    let s = String(text || "").toLowerCase()
      .replace(/\bdouble\s+(u|you)\b/g, "doubleu")
      .replace(/\b([a-z])\s+(?:for|as in|se|jaise)\s+[a-zऀ-ॿ]+/g, "$1")
      .replace(/\b([a-z])[.\-_,]+(?=[a-z]\b)/g, "$1 ")
      .replace(/[.,]+/g, " ");
    s = s.replace(/(^|\s)(?:double|डबल)\s+(\S+)/g, (m, pre, w) => { const l = maybeLetter(w); return l ? `${pre}${l} ${l}` : m; });
    const toks = s.split(/\s+/).filter(Boolean);
    const out = [], spelled = [];
    for (let i = 0; i < toks.length;) {
      let j = i;
      while (j < toks.length && maybeLetter(toks[j])) j++;
      const run = toks.slice(i, j);
      const sure = run.filter(sureLetter).length;
      if (run.length >= 3 && sure * 2 >= run.length) {
        const words = splitRun(run.map(maybeLetter).join(""));
        out.push(...words);
        spelled.push(...words);
        i = j;
      } else { out.push(toks[i]); i++; }
    }
    // a name said and then spelled ("Puja, P O O J A") — keep only the spelled one
    const skel = (w) => translit(w).toLowerCase().replace(/[^a-z]/g, "").replace(/[aeiouy]+/g, "").replace(/(.)\1+/g, "$1");
    const sk = new Set(spelled.map(skel));
    const kept = spelled.length ? out.filter((w) => spelled.includes(w) || !(skel(w).length >= 2 && sk.has(skel(w)))) : out;
    return { text: kept.join(" "), spelled };
  }

  // How a name is usually spelled for a person in India. Speech recognition and our Hindi→Latin
  // spelling write "Puja", "Dipak", "Sinh"; people write "Pooja", "Deepak", "Singh".
  const NAME_SPELLING = {
    puja: "pooja", punam: "poonam", rupa: "roopa", anup: "anoop", nur: "noor", rupesh: "roopesh", rupali: "roopali",
    dipak: "deepak", dipika: "deepika", dipa: "deepa", dipti: "deepti", priti: "preeti", prit: "preet", sima: "seema",
    rina: "reena", mina: "meena", tina: "teena", vina: "veena", hina: "heena", gita: "geeta", sita: "seeta", nita: "neeta",
    nitu: "neetu", niraj: "neeraj", dhiraj: "dheeraj", sanjiv: "sanjeev", rajiv: "rajeev", pradip: "pradeep", sandip: "sandeep",
    kuldip: "kuldeep", mandip: "mandeep", jagdip: "jagdeep", vinit: "vineet", punit: "puneet", navnit: "navneet", harprit: "harpreet",
    gurprit: "gurpreet", manprit: "manpreet", jasprit: "jaspreet", haraprit: "harpreet", guraprit: "gurpreet", manaprit: "manpreet", jasaprit: "jaspreet", kuladip: "kuldeep", manadip: "mandeep", parvin: "parveen", nasrin: "nasreen", jarina: "zarina",
    arti: "aarti", akash: "aakash", svati: "swati", shveta: "shweta", sinh: "singh", varma: "verma", pande: "pandey",
    tivari: "tiwari", chaudhari: "chaudhary", agraval: "agarwal", shrivastav: "srivastava", shrivastava: "srivastava",
    dvivedi: "dwivedi", krishn: "krishna", vishnu: "vishnu", lakshmi: "lakshmi", mohammad: "mohammad", muhammad: "mohammad",
    sushil: "sushil", sunil: "sunil", anita: "anita", sunita: "sunita", kavita: "kavita", savita: "savita",
  };
  // these are also how many people really spell their name (Gita, Rina, Varma): heard in English, keep them as said
  const OWN_SPELLING = new Set(["gita", "sita", "nita", "rina", "mina", "tina", "vina", "hina", "sima", "priti", "varma", "chaudhari", "pande"]);
  const usualName = (s, fromHindi = true) => s.split(" ").map((w) => (!fromHindi && OWN_SPELLING.has(w) ? w : NAME_SPELLING[w] || w)).join(" ");

  // ---------- email, as people say it ----------
  // "pooja at the rate gmail dot com", "my email is pooja@gmail.com", "पूजा एट द रेट जीमेल डॉट कॉम",
  // "p o o j a at gmail dot com" → "pooja@gmail.com". Words are matched whole, so the "at" inside
  // "bharat" or the "dot" inside "dotty" stay as they are.
  const EMAIL_DEV = { "एट": "at", "ऐट": "at", "द": "the", "दी": "the", "रेट": "rate", "डॉट": "dot", "डोट": "dot", "प्वाइंट": "dot",
    "जीमेल": "gmail", "जी-मेल": "gmail", "याहू": "yahoo", "हॉटमेल": "hotmail", "हाटमेल": "hotmail", "आउटलुक": "outlook",
    "रेडिफमेल": "rediffmail", "रेडिफ़मेल": "rediffmail", "आईक्लाउड": "icloud", "कॉम": "com", "काम": "com", "इन": "in", "को": "co",
    "ओआरजी": "org", "नेट": "net", "अंडरस्कोर": "underscore", "डैश": "dash", "हाइफ़न": "hyphen", "हाइफन": "hyphen", "प्लस": "plus",
    "ईमेल": "email", "ई-मेल": "email", "आईडी": "id" };
  const DIGIT_WORDS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
  const W = (words) => new RegExp(`(?<![a-z0-9])(?:${words})(?![a-z0-9])`, "g");
  function spokenEmail(text) {
    let s = norm(text).replace(/[ऀ-ॿ]+(?:-[ऀ-ॿ]+)?/g, (w) => EMAIL_DEV[w] || usualName(translit(w).toLowerCase())).toLowerCase();
    s = s.replace(W("at the rate of|at the rate|at the red|at d rate|at da rate|at rate|at the right|at sign|at symbol|at"), " @ ")
      .replace(W("dot|point|period"), " . ")
      .replace(W("underscore|under score"), " _ ")
      .replace(W("dash|hyphen|minus"), " - ")
      .replace(W("plus"), " + ")
      // "ramesh one two three", "double r": digits and doubled letters as written
      .replace(W(Object.keys(DIGIT_WORDS).join("|")), (w) => ` ${DIGIT_WORDS[w]} `)
      .replace(/(?<![a-z0-9])(double|triple)\s+([a-z0-9])(?![a-z0-9])/g, (_, k, c) => c.repeat(k === "double" ? 2 : 3));
    // "ankit at gmail dot com, nahi, ankit2 at gmail dot com": the last address said is the answer
    // only a word on its own between words is a correction; "ram dot no dot reply" keeps its "no"
    const said = s.split(/(?<=^\s*|[a-z0-9]\s+)(?:nahi|nahin|no|not|galat|sorry)(?=\s+[a-z0-9]|\s*$)/);
    if (said.length > 1) {
      // "ram@example.com sorry ravi": a half-said new try means ask again, never fall back to the old one;
      // "ram@example.com nahi" with nothing after keeps the address (nothing new was said)
      const latest = said.map((x) => x.trim()).filter(Boolean).pop();
      if (latest && !latest.includes("@")) return "";
      s = said.reverse().find((x) => x.includes("@")) || s;
    }
    // drop a lead-in before the address ("my email is", "mera email id hai", "it's")
    const at = s.indexOf("@");
    if (at > 0) {
      const before = s.slice(0, at).replace(/^.*\b(?:e-?mail(?: id| address)?|mail id|id)\s*(?:is|hai|h)?\s+/, "")
        .replace(/^(?:it'?s|it is|this is|my|mera|meri|mail|is)\s+/, "");
      s = before + s.slice(at);
    }
    // "… dot com hai" / "… thank you": a closing word, not part of the address
    s = s.replace(/(?:\s+(?:hai|hain|h|he|ji|na|naa|please|thanks|thank you|dhanyavaad|dhanyavad))+\s*$/, "");
    s = s.replace(/\s+/g, "");
    // "gmailcom" when the "dot" wasn't heard
    s = s.replace(/@(gmail|yahoo|hotmail|outlook|rediffmail|icloud)(com|in|co\.in)$/, "@$1.$2");
    return s;
  }

  // ---------- symbols, as people say them ----------
  // "house number 12 slash 4 comma sector 21 dash B" → "12/4, Sector 21-B"; "hash 21" → "#21";
  // "12 बटा 4" → "12/4"; "कॉमा" → ",". Words are matched whole, so "dashboard" or "commander" stay.
  // join: tight glues both sides (12/4), left sticks to the word before (a comma), right to the word
  // after (#21), space keeps spaces round it (A & B).
  const SYMS = [
    ["at the rate of|at the rate|at the red|at rate|at sign|at symbol", "एट द रेट|एट दी रेट|ऐट द रेट|एट रेट", "@", "tight"],
    ["full stop|fullstop|full-stop", "फुल स्टॉप|फ़ुल स्टॉप|पूर्ण ?विराम", ".", "left"],
    ["dot", "डॉट|डोट", ".", "tight"],
    ["comma", "कॉमा|कोमा|अल्प ?विराम", ",", "left"],
    ["back ?slash", "बैक ?स्लैश", "\\", "tight"],
    ["forward slash|slash|oblique", "फॉरवर्ड स्लैश|स्लैश", "/", "tight"],
    ["hash ?tag|hash sign|hash symbol|hash|pound sign|number sign", "हैश ?टैग|हैश", "#", "right"],
    ["hyphen|dash", "हाइफ़न|हाइफन|डैश", "-", "tight"],
    ["underscore|under score", "अंडर ?स्कोर", "_", "tight"],
    ["ampersand|and sign|and symbol", "एंड साइन|एम्परसेंड", "&", "space"],
    ["plus sign|plus symbol|plus(?= ?\\d)", "प्लस साइन|प्लस(?= ?\\d)", "+", "right"],
    ["percent sign|percentage sign|percent|per cent", "परसेंट|प्रतिशत", "%", "left"],
    ["asterisk|star sign|star symbol", "एस्टेरिस्क|स्टार साइन", "*", "space"],
    ["rupee sign|rupee symbol|rupees sign", "रुपये का निशान|रुपया साइन", "₹", "right"],
    ["dollar sign|dollar symbol", "डॉलर साइन", "$", "right"],
    ["open bracket|opening bracket|bracket open|open parenthesis|left bracket", "ब्रैकेट खोलो|ओपन ब्रैकेट|ब्रैकेट शुरू", "(", "right"],
    ["close bracket|closing bracket|bracket close|close parenthesis|right bracket", "ब्रैकेट बंद|क्लोज ब्रैकेट|क्लोज़ ब्रैकेट", ")", "left"],
    ["semicolon|semi colon", "सेमी ?कोलन", ";", "left"],
    // "colon" alone is also a body part, so only as a sign or between numbers ("10 colon 30")
    ["colon sign|colon symbol|colon(?= ?\\d)", "कोलन(?= ?\\d)", ":", "left"],
    ["question mark", "क्वेश्चन मार्क|प्रश्न ?चिह्न|प्रश्नवाचक चिह्न", "?", "left"],
    ["exclamation mark|exclamation point", "विस्मयादिबोधक चिह्न", "!", "left"],
    ["apostrophe", "अपॉस्ट्रॉफी", "'", "tight"],
    ["double quotes?|quotation marks?|inverted commas?", "", "\"", "space"],
    ["equals sign|equal sign|equal to sign|equals", "बराबर का निशान", "=", "space"],
    ["tilde", "", "~", "tight"],
    ["vertical bar|pipe sign|pipe symbol", "", "|", "space"],
  ];
  const EDGE = "[\\p{L}\\p{N}\\p{M}]";
  const JOIN = { tight: "\u0001", left: "\u0002", right: "\u0003", space: "\u0004" };
  const SYM_RE = SYMS.map(([en, dev, sym, join]) =>
    [new RegExp(`(?<!${EDGE})(?:${[en, dev].filter(Boolean).join("|")})(?!${EDGE})`, "giu"), JOIN[join] + sym + JOIN[join]]);
  function spokenSymbols(text, opts = {}) {
    let s = String(text || "");
    // "12 by 4" / "12 बटा 4" is how house numbers are said
    s = s.replace(/(\d)\s*(?:बटा|bata|batta)\s*(?=\d)/giu, "$1/");
    if (opts.address) s = s.replace(/(\d)\s+by\s+(?=\d)/gi, "$1/");
    for (const [re, mark] of SYM_RE) s = s.replace(re, () => ` ${mark} `);
    s = s.replace(/\s*\u0001([^\u0001]+)\u0001\s*/g, "$1")
      .replace(/\s*\u0002([^\u0002]+)\u0002\s*/g, "$1 ")
      .replace(/\u0003([^\u0003]+)\u0003\s*/g, "$1")
      .replace(/\s*\u0004([^\u0004]+)\u0004\s*/g, " $1 ")
      .replace(/(\d): (?=\d)/g, "$1:")
      .replace(/\s+([,;!?%)])/g, "$1") // "#21 , MG road" → "#21, MG road"
      .replace(/([,;!?])(?=[\p{L}])/gu, "$1 ")
      .replace(/\s+/g, " ").trim();
    return s;
  }
  // read symbols back as words, so "12/4" is heard as "12 slash 4", not "12 by 4" or "12 April"
  const SAY = { "@": "at the rate", "/": "slash", "\\": "backslash", "#": "hash", "_": "underscore", "&": "and", "+": "plus",
    "*": "star", "=": "equals", "~": "tilde", "|": "bar", "(": "open bracket", ")": "close bracket", "₹": "rupees", "$": "dollar", "%": "percent" };
  function sayable(v, opts = {}) {
    let s = String(v).replace(/[@/\\#_&+*=~|()₹$%]/g, (c) => ` ${SAY[c]} `)
      .replace(/(?<=[\p{L}\p{N}])-(?=[\p{L}\p{N}])/gu, " dash ");
    if (opts.dots) s = s.replace(/\./g, " dot ").replace(/:/g, " colon ").replace(/\d+/g, (d) => ` ${spellDigits(d)} `);
    return s.replace(/\s+/g, " ").trim();
  }
  // a website or user name: no spaces, symbols said as words ("w w w dot example dot com")
  function spokenCompact(text, lead) {
    let s = joinSpelled(norm(text)).text;
    s = s.replace(/[ऀ-ॿ]+/g, (w) => EMAIL_DEV[w] || translit(w).toLowerCase());
    s = s.replace(/(?<![a-z])(?:w ?w ?w|triple w|tripple w)(?![a-z])/g, "www")
      .replace(/(?<![a-z])colon (?:double slash|slash slash|forward slash forward slash)(?![a-z])/g, "://")
      .replace(/(?<![a-z])(?:point|period)(?![a-z])/g, "dot");
    s = s.replace(lead, "").replace(/^(?:is|hai|it'?s|it is)\s+/, "");
    s = spokenSymbols(s.replace(/(?<![a-z])colon(?![a-z])/g, "colon sign"));
    return s.replace(/\s+/g, "").toLowerCase();
  }

  function extractOne(field, text) {
    const kind = field.kind;
    if (kind === "phone") {
      let { d, fixed } = lastTry(text);
      if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
      if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
      // extra digits (an Aadhaar?) are an error; so is a half-said correction ("98… sorry 98"): ask again, never guess
      if (d.length > 10 || (fixed && d.length !== 10)) return { ok: false, reason: "digits" };
      // say exactly what is wrong: too few digits, or a first digit Indian mobiles never use
      if (d.length && d.length < 10) return { ok: false, reason: "phoneShort", got: d, n: d.length, missing: 10 - d.length };
      if (d.length === 10 && !/^[6-9]/.test(d)) return { ok: false, reason: "phoneStart", got: d, first: d[0] };
      if (!/^[6-9]\d{9}$/.test(d)) return { ok: false, reason: "digits" };
      return { ok: true, value: d, display: d, speak: spellDigits(d), digits: true };
    }
    if (kind === "pincode") {
      const { d, fixed } = lastTry(text);
      if (d.length > 6 || (fixed && d.length !== 6)) return { ok: false, reason: "digits" };
      if (d.length && d.length < 6) return { ok: false, reason: "pinShort", got: d, n: d.length, missing: 6 - d.length };
      if (d.length === 6 && d[0] === "0") return { ok: false, reason: "pinStart", got: d };
      if (!/^[1-9]\d{5}$/.test(d)) return { ok: false };
      return { ok: true, value: d, display: d, speak: spellDigits(d), digits: true };
    }
    if (kind === "number") {
      const nums = allNumbers(text);
      if (!nums.length) return { ok: false };
      const n = nums[nums.length - 1]; // "35 nahi, 53" → 53
      if (/\bage\b|umar|उम्र/i.test(field.label) && (n < 0 || n > 120)) return { ok: false, reason: "ageRange", got: String(n) };
      return { ok: true, value: String(n), display: String(n), speak: spellDigits(n), digits: true };
    }
    if (kind === "date") {
      const segs = norm(text).split(/\b(?:nahi|nahin|no|not)\b|नहीं/);
      const d = parseDate(segs[segs.length - 1]) || parseDate(text);
      if (!d) return { ok: false, reason: "date" };
      const pad = (x) => String(x).padStart(2, "0");
      const value = field.type === "date" ? `${d.y}-${pad(d.m)}-${pad(d.d)}` : `${pad(d.d)}/${pad(d.m)}/${d.y}`;
      const display = `${d.d} ${MONTH_EN[d.m - 1]} ${d.y}`;
      return { ok: true, value, display, speak: `${spellDigits(d.d)}, ${MONTH_EN[d.m - 1]}, ${spellDigits(d.y)}`, digits: true };
    }
    if (kind === "email") {
      // an address already written out ("ram.no.reply@example.com") is kept whole: hide it from the spoken-word fixes
      // behind a placeholder, let the correction words pick the latest try, then take that try's written address if any
      // the placeholder uses private-use chars, stripped from the input first, so user text can never forge one
      const typed = [];
      const said = spokenEmail(norm(text).replace(/[]/g, "")
        .replace(/(?<![a-z0-9._%+-])[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/g, (a) => ` q${typed.push(a) - 1}q@q `)); // letter edges: the correction split looks for [a-z0-9]
      const hit = [...said.matchAll(/(\d+)/g)].pop();
      const e = hit ? typed[Number(hit[1])] : said;
      if (typeof e !== "string") return { ok: false };
      const m = e.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/);
      // read back the way people say it: "pooja at the rate gmail dot com" (digits one by one)
      if (m) {
        if (!/^[a-z0-9_%+-]+(?:\.[a-z0-9_%+-]+)*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(m[0])) return { ok: false };
        return { ok: true, value: m[0], display: m[0], speak: sayable(m[0], { dots: true }) };
      }
      if (e.length > 2 && !e.includes("@")) return { ok: false, reason: "emailNoAt", got: e.slice(0, 60) };
      if (/@/.test(e) && !/@[a-z0-9-]+\.[a-z]{2,}/.test(e)) return { ok: false, reason: "emailNoDomain", got: e.slice(0, 60) };
      return { ok: false };
    }
    if (kind === "name") {
      // an email address is never a name ("Pooja at the rate gmail dot com")
      if (/@|(?<![a-z])at the rate(?![a-z])|एट द रेट|(?<![a-z])(dot|डॉट) ?(com|in|कॉम)(?![a-z])|\.(com|in|org)\b|gmail|yahoo|hotmail/i.test(text)) return { ok: false, reason: "nameIsEmail" };
      const sp = joinSpelled(text);
      let s = stripFillers(sp.text);
      const parts = s.split(/(?:^|\s)(?:nahi|nahin|no|not|नहीं|नही)(?:\s|$)/).map((x) => x.trim()).filter(Boolean);
      if (parts.length) s = parts[parts.length - 1];
      s = stripFillers(s);
      const fromHindi = /[\u0900-\u097F]/.test(s);
      s = translit(s).replace(/[^\p{L}\p{M}\s.'-]/gu, "").replace(/\s+/g, " ").trim();
      const n = s.split(" ").length;
      if (!s || n > 5 || s.length < 2 || isYes(s) || isNo(s)) return { ok: false };
      // spelled words stay exactly as spelled; others get the usual spelling for a person's name
      const v = titleCase(s.split(" ").map((w) => (sp.spelled.includes(w) ? w : usualName(w, fromHindi))).join(" "));
      // read a spelled name back letter by letter, so the person can check every letter
      const speak = sp.spelled.length ? `${v} — ${sp.spelled.map((w) => w.toUpperCase().split("").join(", ")).join("; ")}` : v;
      return { ok: true, value: v, display: v, speak, spelled: sp.spelled.length > 0 };
    }
    if (kind === "url") {
      let v = spokenCompact(text, /^.*?\b(?:website|web site|site|url|link|homepage)\s*(?:is|hai|h)?\s+/);
      if (!/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#:]\S*)?$/.test(v)) return { ok: false, reason: v.length > 2 ? "urlBad" : undefined, got: v.slice(0, 60) };
      if (field.type === "url" && !/^https?:\/\//.test(v)) v = "https://" + v;
      return { ok: true, value: v, display: v, speak: sayable(v.replace(/^https?:\/\//, ""), { dots: true }) };
    }
    if (kind === "username") {
      const v = spokenCompact(text, /^.*?\b(?:user ?name|user id|login id|login|handle)\s*(?:is|hai|h)?\s+/);
      if (v.length < 2) return { ok: false };
      return { ok: true, value: v, display: v, speak: sayable(v, { dots: true }) };
    }
    // free text (address, complaint…): spoken symbols become symbols ("12 slash 4" → "12/4")
    const isAddress = /address|village|town|city|district|street|house|flat|pata|gaon|पता/i.test(field.label);
    let s = spokenSymbols(stripFillers(text, true), { address: isAddress });
    const pageEnglish = !/^(hi|mr|ne)/i.test(document.documentElement.lang || "en");
    if (pageEnglish && hasDev(s)) {
      s = translit(s);
      if (/address|village|town|city|district|pata|gaon/i.test(field.label)) s = titleCase(s);
    }
    s = s.replace(/\s+/g, " ").trim();
    if (s.length < 2) return { ok: false };
    const v = s.charAt(0).toUpperCase() + s.slice(1);
    return { ok: true, value: v, display: v, speak: sayable(v) };
  }

  // ---------- voice commands ----------
  const FIELD_WORDS = { naam: "name", नाम: "name", umar: "age", umr: "age", उम्र: "age", pata: "address", पता: "address", janm: "birth", जन्म: "birth", ling: "gender", लिंग: "gender", kaam: "occupation", काम: "occupation", aamdani: "income", kamaai: "income", आमदनी: "income", kamai: "income", pita: "father", पिता: "father", papa: "father", mobile: "mobile", मोबाइल: "mobile", phone: "phone", फ़ोन: "phone", nominee: "nominee", नॉमिनी: "nominee", khata: "account", खाता: "account", vibhag: "department", विभाग: "department", tareekh: "date", तारीख: "date", beema: "insurance", बीमा: "insurance", gaon: "village", गाँव: "village", गांव: "village" };

  function findFieldByWords(text, fields, lang) {
    const ws = words(text).map((w) => FIELD_WORDS[w] || w).filter((w) => w.length > 2);
    let best = null, bestScore = 0;
    for (const f of fields) {
      const hay = `${f.label} ${friendlyLabel(f.label, "hinglish")} ${f.name}`.toLowerCase();
      const score = ws.filter((w) => hay.includes(w)).length;
      if (score > bestScore) { best = f; bestScore = score; }
    }
    return best;
  }

  // Which field a help question is about. Question words are ignored; a field is chosen only when the
  // question names it ("what is ABHA number"), and the current field wins ties ("what is this number").
  const HELP_STOP = new Set(["what", "whats", "does", "this", "that", "mean", "means", "meaning", "field", "here", "there", "the",
    "need", "needed", "required", "should", "fill", "write", "enter", "type", "give", "answer", "why", "where", "find", "for",
    "you", "your", "with", "about", "please", "tell", "explain", "kya", "hai", "hain", "hota", "hoti", "mein", "isme", "ismein",
    "iska", "iski", "matlab", "kyon", "kyun", "kahan", "milega", "bharna", "likhna", "batana", "zaroorat", "zarurat", "liye",
    "kis", "yeh", "kaise", "aur", "and", "this?", "क्या", "है", "का", "की", "के", "में", "इसमें", "मतलब", "क्यों", "कहाँ", "कहां", "भरना", "लिखना", "यह", "ये"]);
  function findHelpField(text, fields, current) {
    const ws = words(text).map((w) => FIELD_WORDS[w] || w).filter((w) => w.length > 2 && !HELP_STOP.has(w));
    if (!ws.length) return null;
    let best = null, bestScore = 0;
    for (const f of fields) {
      const hay = `${f.label} ${friendlyLabel(f.label, "hinglish")} ${friendlyLabel(f.label, "hi")} ${f.name || ""}`.toLowerCase();
      const score = ws.filter((w) => hay.includes(w)).length + (f === current ? 0.5 : 0);
      if (score >= 1 && score > bestScore) { best = f; bestScore = score; }
    }
    return best;
  }

  function intent(text, ctx = {}) {
    const t = norm(text).replace(/[.]+$/, "");
    const lang = detectLangSwitch(t);
    if (lang) return { type: "lang", lang };
    const short = t.split(" ").length <= 7;
    if (CMD.stop.test(t)) return { type: "stop" };
    if (CMD.pause.test(t)) return { type: "pause" };
    if (CMD.repeat.test(t)) return { type: "repeat" };
    if (CMD.back.test(t)) return { type: "back" };
    if (CMD.skip.test(t)) return { type: "skip" };
    if (CMD.submit.test(t)) return { type: "submit" };
    // Questions about a field: what to fill, what it means, why it is asked, where to find it.
    // They may name another field ("ABHA kya hai?"); otherwise they are about the current one.
    const n = t.split(" ").length;
    // "I don't have one" is a real answer in a free-text field ("I don't have any allergies"), so only elsewhere
    const help = (!ctx.freeText && n <= 12 && CMD.noHave.test(t) && "noHave")
      || (n <= 12 && CMD.safe.test(t) && "safe") || (n <= 12 && CMD.why.test(t) && "why")
      || (n <= 12 && CMD.need.test(t) && "need") || (n <= 12 && CMD.fill.test(t) && "fill")
      || (n <= 8 && CMD.where.test(t) && "where") || (n <= 12 && CMD.explain.test(t) && "explain");
    // in a free-text answer ("pet mein dard hai, pata nahi kyon") only a short or question-first sentence is a question
    const questionFirst = /^(what|whats|why|where|how|which|is|are|can|do|does|should|must|explain|kya|kyon|kyun|kyu|kahan|kaise|kaun|kis|isme|ismein|iska|iski|matlab|क्या|क्यों|कहाँ|कहां|कैसे|कौन|किस|इसमें|इसका|इसकी|मतलब)(?=\s|$)/u.test(t);
    if (help && ctx.freeText && n > 4 && !questionFirst) return null;
    if (help) return { type: help, field: ctx.fields ? findHelpField(t, ctx.fields, ctx.current) : null };
    // Any other question about the current field ("what kind of name?", "kya likhu isme?") gets an
    // explanation instead of being taken as the answer. Questions are spotted by a question word up
    // front or a question mark — but never in a free-text field where "?" can be part of the answer.
    const asked = /\?\s*$/.test(String(text)) || questionFirst;
    if (ctx.current && asked && n >= 3 && !ctx.freeText && !["check"].includes(ctx.current.kind)) return { type: "fill", field: null };
    if (short && CMD.change.test(t) && ctx.fields) {
      const f = findFieldByWords(t.replace(CMD.change, " "), ctx.fields, ctx.lang);
      return { type: "change", field: f || null };
    }
    if (ctx.idle && CMD.start.test(t)) return { type: "start" };
    return null;
  }

  // Checks a value typed straight into the page (not through the conversation), for the review screen.
  // Returns null when it looks fine or the field kind is not checked.
  function checkValue(field, value) {
    if (!["phone", "pincode", "email", "number"].includes(field.kind)) return null;
    const v = String(value || "").trim();
    if (!v) return null;
    const r = extractOne(field, v);
    return r.ok ? null : r;
  }

  FS.parser = { joinSpelled, spokenSymbols, sayable, norm, isYes, isNo, extract, intent, checkValue, translit, wordsToNumbers, spokenDigits, parseDate, stripFillers, spellDigits, matchChoice };
})();
