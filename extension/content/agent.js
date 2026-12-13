// FormSaathi conversation engine: one question at a time, confirm everything, never guess,
// never touch secrets, submit only after a clear "yes".
(() => {
  const FS = window.FS;
  if (FS.agent) return;
  const { t, LANGS, friendlyLabel, detectLangSwitch } = FS.i18n;
  const P = FS.parser, S = FS.scanner, ui = FS.ui, voice = FS.voice;

  const YESNO = { en: ["Yes", "No"], hi: ["हाँ", "नहीं"], hinglish: ["Haan", "Nahi"] };
  const FILLER = new Set(["hai", "he", "h", "है", "ji", "जी", "to", "toh", "तो", "yeh", "ye", "यह", "ये", "ekdum", "bilkul", "please", "sir", "madam", "its", "it's", "is", "that", "thats", "that's", "it", "bhai", "bas", "sab", "sahi", "right", "correct", "hmm", "ok", "okay", "theek", "thik", "ठीक", "सही", "बिल्कुल", "एकदम", "galat", "गलत", "wrong"]);
  const st = {
    lang: "hi", mode: "idle", paused: false, turn: 0,
    fields: [], submitBtn: null, idx: 0, history: [], answers: new Map(),
    pending: null, fails: 0, silence: 0, editReturn: null, lastPrompt: "",
    ctx: { contextFile: null, summary: null, summaryLang: null, payload: null, sources: new Set(), purpose: "" },
  };
  const L = () => LANGS[st.lang] || LANGS.hi;
  const T = (k, v) => t(st.lang, k, v);
  const cur = () => st.fields[st.idx];
  // "...bank's terms (KYC declaration)." → "...bank's terms" (no stray " ." left behind; a trailing stop is added by the sentence)
  const short = (s) => String(s || "").replace(/\(.*?\)/g, "").replace(/\s+/g, " ").replace(/\s+([.,:;!?])/g, "$1").trim().replace(/[.:;,]+$/, "");
  const labelOf = (f) => short(friendlyLabel(f.label, st.lang));
  // Everything after the first secret word is hidden ("my password mango" → "my password ••••••••"), and 11+ digit runs always.
  // Bare "pin" is not a secret word here ("my pin is 110001" is a postal code). Kept on one line: test/mask.test.js reads it.
  const maskSecrets = (s) => { const t = String(s || ""), a = /(?<![\p{L}\p{M}])(?:pass ?words?|passcode|m-?pin|upi pin|atm pin|otp|o\.? ?t\.? ?p|cvv|cvc|aadhaa?r|आधार|pan|uid|abha|passport|account ?(?:number|no)|a\/c|खाता|verification code|security code|card ?(?:number|no)|पासवर्ड|ओटीपी|एमपिन|पिन(?![\s-]?कोड))(?:\s*(?:number|no|code|नंबर|संख्या))?(?![\p{L}\p{M}])/iu.exec(t), b = /u ?p ?i|atm|card|debit|credit|bank|transaction|यूपीआई|एटीएम|बैंक|कार्ड/iu.test(t) ? /pin(?![\s-]*code)|पिन(?![\s-]?कोड)/iu.exec(t) : null, m = a && b ? (a.index <= b.index ? a : b) : a || b, cut = m && /[\p{L}\p{N}]/u.test(t.slice(m.index + m[0].length)) ? t.slice(0, m.index + m[0].length) + " ••••••••" : t; return cut.replace(/\p{Nd}[\p{Nd}\s-]{9,}\p{Nd}/gu, (d) => (d.replace(/\P{Nd}/gu, "").length >= 11 ? "••••••••" : d)); };

  // ---------- field knowledge (site file + summarizer) ----------
  function ctxField(f) {
    const cf = st.ctx.contextFile?.fields || {};
    return cf[f.id] || cf[f.name] || null;
  }
  function info(f) {
    const s = st.ctx.summary?.fields?.[f.id] || {};
    const c = ctxField(f) || {};
    return { question: st.ctx.summaryLang === st.lang ? s.question : "", explain: s.explain || c.explain || f.help || "",
      why: s.why || c.rule || "", where: s.whereToFind || c.whereToFind || "", example: s.example || c.example || "" };
  }
  function fieldById(id) { return st.fields.find((g) => g.id === id || g.name === id); }

  function conditionHolds(f) {
    const c = ctxField(f)?.condition;
    if (!c) return true;
    const g = fieldById(c.field);
    if (!g || !S.hasValue(g)) return true; // unknown yet → ask rather than guess
    const val = g.type === "radio" ? (g.options.find((o) => o.el.checked) || {}).value : g.type === "checkbox" ? String(g.el.checked) : g.el.value;
    const v = String(val || "").toLowerCase();
    if (c.equals && !c.equals.map((x) => x.toLowerCase()).includes(v)) return false;
    if (c.notEquals && c.notEquals.map((x) => x.toLowerCase()).includes(v)) return false;
    if (typeof c.lessThan === "number" && !(Number(v) < c.lessThan)) return false;
    if (typeof c.greaterThan === "number" && !(Number(v) > c.greaterThan)) return false;
    return true;
  }
  const visible = (f) => S.isVisible(f.type === "radio" ? f.els[0] : f.el);
  const askable = (f) => !f.sensitive && visible(f) && !(f.type !== "radio" && f.el.disabled) && conditionHolds(f);

  // "Do you agree?" is only for a declaration or terms box. A box like "Sports" under "Hobbies"
  // is asked as "Hobbies: Sports? Say yes or no."
  function checkQuestion(f) {
    const label = labelOf(f);
    const consent = /agree|accept|declar|consent|terms|confirm|certify|undertak|सहमत|घोषणा|shart|sahmat/i.test(f.label) || label.length > 60;
    if (consent) return T("askCheck", { label });
    return f.group ? T("askCheckItem", { group: f.group, label }) : T("askCheckOne", { label });
  }
  function questionFor(f) {
    const i = info(f);
    const opts = (f.options || []).slice(0, 8).map((o) => short(o.label)).join(", ");
    let q = i.question;
    if (!q) q = f.kind === "choice" ? T("askChoice", { label: labelOf(f), options: opts })
      : f.kind === "check" ? checkQuestion(f) : T("askText", { label: labelOf(f) });
    else if (f.kind === "choice") q += " " + T("chooseOne", { options: opts });
    if (i.why) q += " " + T("why", { why: i.why });
    return q;
  }

  // ---------- "what is this / what do I fill / why / where" ----------
  // How a valid answer looks, by field kind (used when the website gives no explanation of its own).
  const FILL_HINT = { phone: "fillPhone", pincode: "fillPin", email: "fillEmail", number: "fillNumber", date: "fillDate", name: "fillName", check: "fillCheck" };
  function fillHint(g) {
    if (g.sensitive) return "";
    if (g.kind === "choice") return T("chooseOne", { options: (g.options || []).slice(0, 8).map((o) => short(o.label)).join(", ") });
    return T(FILL_HINT[g.kind] || "fillText");
  }
  // website / AI text often has no full stop; without one, spoken sentences run into each other
  const endSentence = (s) => (/[.!?।]["”)]?$/.test(s.trim()) ? s.trim() : `${s.trim()}${["hi", "mr"].includes(st.lang) ? "।" : "."}`);
  // Why a field is asked. The website's / AI's own reason comes first; else the hint printed under the
  // field ("SMS alerts and OTP will be sent here"); else the common reason for that kind of field.
  function reasonFor(g) {
    const i = info(g);
    if (i.why) return i.why;
    // the page's own hint is in the page's language: don't read an English hint to a Hindi speaker
    const hintFits = !["hi", "mr", "ta", "te", "bn", "gu", "kn", "ml", "pa"].includes(st.lang) || /[^\x00-\x7F]/.test(g.help || "");
    if (g.help && g.help !== i.question && hintFits) return g.help;
    const text = `${g.label} ${g.name || ""}`;
    if (/aadhaa?r|आधार|\buid\b|\bpan\b|passport|voter|abha|ration/i.test(text)) return T("whyId");
    if (/address|पता|\bpata\b/i.test(text) && g.kind === "text") return T("whyAddress");
    const k = { phone: "whyPhone", email: "whyEmail", name: "whyName", date: "whyDate", pincode: "whyPin", choice: "whyChoice", check: "whyCheck" }[g.kind];
    // someone else's name (father, nominee, employer…) has its own reason, which we don't know
    if (g.kind === "name" && /father|mother|spouse|husband|wife|nominee|guardian|employer|company|pita|पिता|पति/i.test(text)) return "";
    return k ? T(k) : "";
  }
  const needLine = (g) => T(g.required ? "isRequired" : "isOptional", { label: labelOf(g) });

  function helpLine(g, type) {
    const i = info(g);
    const name = labelOf(g);
    const reason = reasonFor(g);
    const why = reason ? `${endSentence(reason)} ${needLine(g)}` : T(g.required ? "whyRequired" : "whyOptional", { label: name });
    const where = i.where ? T("where", { where: i.where }) : "";
    const parts = [];
    if (type === "explain") parts.push(i.explain ? `${name}: ${i.explain}` : `${name}: ${fillHint(g) || T("noInfo")}`, where);
    if (type === "fill") parts.push(i.explain ? `${name}: ${i.explain}` : "", fillHint(g), i.example && !g.sensitive ? T("example", { example: i.example }) : "", where);
    if (type === "why") parts.push(why);
    if (type === "need") parts.push(needLine(g), reason);
    if (type === "where") parts.push(where || T("noWhere", { label: name }));
    if (type === "safe") parts.push(T("safeLine"));
    if (type === "noHave") parts.push(T("noHaveRequired", { label: name }), where, T("noHaveHelp"));
    if (g.sensitive) parts.push(T("sensitive", { label: name })); // still: type it yourself, never spoken
    return parts.filter(Boolean).map(endSentence).join(" ");
  }

  // After answering a question, pick the field back up with a short line — not the whole question
  // again (that sounded like the assistant was just repeating itself).
  function backLine(f) {
    if (f.kind === "choice") return T("backChoice", { options: (f.options || []).slice(0, 8).map((o) => short(o.label)).join(", ") });
    if (f.kind === "check") return T("backCheck");
    return T("backText", { label: labelOf(f) });
  }

  // Tap-to-answer chips for people who prefer tapping to speaking (same path as typed/spoken answers).
  function quickReplies() {
    const [y, n] = YESNO[st.lang] || YESNO.en;
    const yes = { label: y, value: y, kind: "primary", icon: "check" }, no = { label: n, value: n, kind: "secondary", icon: "x" };
    const f = cur();
    switch (st.mode) {
      // every language FormSaathi speaks, each written in its own script
      case "askLang": return Object.keys(LANGS).map((k) => ({ label: LANGS[k].name, value: LANGS[k].en, kind: "secondary" }));
      case "askStart": return [{ label: T("yesStart"), value: "yes", kind: "primary", icon: "check" }, { label: T("notNow"), value: n, kind: "secondary" }];
      case "confirm": return [yes, no];
      // the review card already carries the one green Submit button; avoid a duplicate here
      case "review": return [{ label: T("edit"), value: n, kind: "secondary", icon: "pencil" }];
      case "ask": {
        if (!f) return [];
        const out = f.kind === "check" ? [yes, no]
          : f.kind === "choice" ? f.options.slice(0, 8).map((o) => ({ label: short(o.label), value: o.label, kind: "secondary" })) : [];
        out.push({ label: T("helpBtn"), value: T("helpBtn"), kind: "ghost", icon: "info" });
        if (!f.required) out.push({ label: T("skipBtn"), value: "skip", kind: "ghost", icon: "skip" });
        if (st.history.length > 1) out.push({ label: T("prevBtn"), value: "go back", kind: "ghost", icon: "back" });
        return out;
      }
      default: return [];
    }
  }

  // ---------- speaking & listening ----------
  // Speaking and listening never overlap: every new prompt cancels the previous speech and recognition.
  async function prompt(text, { listen = true, silence = false, show = "", kind = "", title = "" } = {}) {
    const my = ++st.turn;
    if (!silence) { st.lastPrompt = text; st.lastShow = show || text; remember("assistant", text); }
    voice.abort();
    ui.quick(listen ? quickReplies() : []);
    ui.say(show || text, { kind, title });
    ui.setState("speaking");
    // the person may answer before the question ends: stop talking and go straight to listening
    let barged = ""; // the words that interrupted it are the start of the answer: keep them
    const stopWatch = listen && (await voice.micPermission()) === "granted"
      ? voice.bargeWatch(L().recog, show || text, (t) => { if (my === st.turn) { barged = t; voice.stopSpeaking(); } }) : () => {};
    await voice.speak(text, L().tts);
    stopWatch();
    if (my !== st.turn || st.paused) return false; // interrupted (stop / pause / typed input / edit)
    if (listen) await listenOnce(my, barged);
    else ui.setState("idle");
    return my === st.turn && !st.paused;
  }

  // How long a pause ends the answer, by what is being asked. A yes/no is short; a phone number is
  // often said in two or three groups; an email or address comes in pieces with thinking pauses.
  // Kept as short as they can be: every millisecond here is felt as lag after the person stops talking.
  const PAUSE = { phone: 1800, pincode: 1500, number: 1300, date: 1600, name: 1300, email: 2200, url: 2200, username: 1800, text: 2200, choice: 900, check: 800 };
  function listenTiming() {
    const f = cur();
    if (st.mode === "ask" && f) {
      const long = f.kind === "text" || f.el?.tagName === "TEXTAREA";
      return { pauseMs: PAUSE[f.kind] || 1500, timeoutMs: long ? 20000 : 15000, maxMs: long ? 60000 : 30000 };
    }
    // "yes" / "no" / "haan": answer quickly, but still catch "no, it's…" said in two breaths
    if (["confirm", "review", "askStart", "askLang"].includes(st.mode)) return { pauseMs: 800, timeoutMs: 15000, maxMs: 25000 };
    return { pauseMs: 1100, timeoutMs: 15000, maxMs: 30000 };
  }

  // `said`: words already heard while the question was being spoken (the person talked over it)
  async function listenOnce(my, said = "") {
    if ((await voice.micPermission()) === "denied") {
      if (my === st.turn) ui.setState("error", T("errMic"));
      return;
    }
    if (my !== st.turn || st.paused) return;
    ui.setState("listening");
    // half-heard words get the same secret check as a full answer: a possible secret shows only dots
    const live = (t) => ui.heard(secretSaid(t, ["ask", "confirm"].includes(st.mode) ? cur() : null) ? "••••••••" : maskSecrets(t), true);
    if (said) live(said);
    // after an interruption they may already be done: wait only briefly for more, not the full 15 s
    const timing = said ? { ...listenTiming(), timeoutMs: 2000 } : listenTiming();
    const r = await voice.listen(L().recog, { ...timing, onInterim: (x) => live(`${said} ${x}`.trim()) });
    if (my !== st.turn || st.paused) return;
    // only plain silence means "that was the whole answer"; a mic or network error is still an error
    if (r.error && (!said || r.error !== "no-speech")) return onListenError(r.error);
    st.silence = 0;
    ui.setState("processing");
    await FS.sleep(60); // let "Understanding your answer…" paint before the reply starts
    if (my !== st.turn) return;
    if (!said) return handle(r.text, r.alts || [], r.confidence);
    // they finished the sentence after interrupting (or stopped right there): one answer, not two
    handle(`${said} ${r.error ? "" : r.text}`.trim(), [], r.error ? 1 : r.confidence);
  }

  function onListenError(err) {
    // they spoke, but the words couldn't be made out (noise, a soft voice): ask again, kindly
    if (err === "unclear") {
      st.silence++;
      if (st.silence <= 3) return prompt(`${T("didntHear")} ${st.lastPrompt}`, { silence: true, show: `${T("didntHear")} ${st.lastShow}` });
      st.silence = 0;
      return prompt(T("typeOffer"));
    }
    if (err === "no-speech" || err === "aborted") {
      st.silence++;
      if (st.silence <= 2) return prompt(T("silence", { q: st.lastPrompt }), { silence: true, show: T("silence", { q: st.lastShow }) });
      st.silence = 0;
      return pause();
    }
    const msg = { "not-allowed": "errMic", "service-not-allowed": "errMic", unsupported: "noSpeech", network: "errNetwork" }[err] || "errGeneric";
    ui.setState("error", T(msg)); // text input stays available as the fallback
  }

  const HELP = new Set(["explain", "where", "why", "fill", "need"]);
  // Submitting can't be undone. The ONE gate for a spoken/typed submit: after trimming outer . , ! । and spaces,
  // the WHOLE utterance must be one of these complete phrases. Anything else ("submit, right", "send it okay",
  // "submit?", "theek hai", "right", a typed "✓") does not submit and the question is asked again.
  const CONSENT = new Set(["yes", "yes submit", "yes submit it", "yes submit the form", "yes please submit", "yes please submit the form",
    "submit", "submit it", "submit the form", "submit now", "please submit", "send it", "yes send it",
    "haan", "haan ji", "ji haan", "haan submit karo", "haan jama karo", "jama karo", "jama kar do", "submit karo", "submit kar do",
    "bhej do", "theek hai submit karo",
    "हाँ", "हां", "हाँ जी", "हां जी", "जी हाँ", "जी हां", "जमा करो", "जमा कर दो", "हाँ जमा करो", "हां जमा करो", "हाँ जमा कर दो",
    "हां जमा कर दो", "जी हाँ जमा कर दो", "जी हां जमा कर दो", "भेज दो",
    "ஆம்", "ஆமா", "ஆமாம்", "হ্যাঁ", "হ্যা", "होय", "అవును", "ಹೌದು", "હા"]); // the plain yes of Tamil, Bengali, Marathi, Telugu, Kannada, Gujarati
  const clearYes = (text) => {
    const s = String(text || "").toLowerCase().replace(/^[\s.,!।]+|[\s.,!।]+$/g, "").replace(/\s*,\s*/g, " ").replace(/\s+/g, " ");
    return !/[?？]/.test(s) && CONSENT.has(s);
  };
  // Strict: ANY secret word (password, OTP, CVV, account number, Aadhaar, PAN, PIN…, also written as code like
  // "accountNumber" or spelt "O T P") means the utterance is handled on this device only: never kept, shown or sent.
  // Only a postal "pin" while answering the PIN-code question is an ordinary word. ID-like numbers (11+ digits) are
  // dropped too, except a +91 number for the phone question.
  // A money word anywhere ("UPI ka PIN 123456", "my PIN for UPI", "ATM pin") makes it a money PIN, never a
  // postal one, even on the PIN-code question; only plain answers like "pin 302017" are postal
  const MONEY_PIN = /(?<![\p{L}\p{M}])(upi|atm|card|debit|credit|bank|banking|netbanking|transaction|secret|security|m-?pin|t-?pin)(?![\p{L}\p{M}])|यूपीआई|एटीएम|बैंक|कार्ड/iu;
  // speech text as words: "upipin"/"cardpin" split, "U P I" joined, "accountNumber" split, lower case
  const secretText = (t) => S.forSecretCheck(String(t || "").replace(/(upi|atm|card|bank|debit|credit)(?=pin)/giu, "$1 ")).replace(/\s+/g, " ").toLowerCase();
  // the only words a plain postal answer has besides its digits ("mera pin code 302017 hai")
  const POSTAL = new Set(["pin", "pincode", "code", "postal", "area", "mera", "meri", "my", "is", "hai", "ka", "ki", "the", "number", "no",
    "पिन", "पिनकोड", "कोड", "है", "मेरा", "मेरी", "का", "की", "नंबर"]);
  function secretSaid(text, f) {
    let s = String(text || "");
    if (f?.kind === "pincode") {
      const n = secretText(s);
      if (MONEY_PIN.test(n)) return true;
      const words = P.wordsToNumbers(n).replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
      // a "pin" with anything else besides postal words and digits may be a money PIN: not a postal answer
      if (words.some((w) => /pin|पिन/u.test(w)) && words.some((w) => !POSTAL.has(w) && !/^\p{Nd}+$/u.test(w))) return true;
      s = s.replace(/(?<![\p{L}\p{M}])pin(?![\p{L}\p{M}])|पिन/giu, " ");
    }
    if (S.SENSITIVE_RE.test(secretText(s))) return true;
    return f?.kind !== "phone" && (P.norm(text).match(/\p{Nd}[\p{Nd}\s-]{9,}\p{Nd}/gu) || []).some((m) => m.replace(/\P{Nd}/gu, "").length >= 11);
  }
  // What was said with a secret word in it gets a local answer only: an option of the current choice question
  // ("Aadhaar" for "ID proof: Aadhaar / PAN / Voter ID"), a question about a named field, or else "type it, don't say it".
  function secretReply(text, alts, f) {
    ui.heard(""); // clear any half-heard words already on screen
    if (st.mode === "loading") return undefined; // during the greeting: just dropped
    const digits = /\p{Nd}/u.test(text) || P.wordsToNumbers(text).replace(/\D/g, "").length >= 3;
    if (!digits && f?.kind === "choice" && !TALK.test(text)) {
      if (st.mode === "confirm") return confirmReply(f, text, alts); // askAI refuses secret words: anything unclear is asked again
      const r = P.extract(f, text, alts);
      if (r.ok) return accept(f, r);
    }
    const it = !digits && P.intent(text, { fields: st.fields.filter((g) => visible(g)), lang: st.lang, current: f });
    if (it && ((HELP.has(it.type) && it.field) || ["safe", "noHave"].includes(it.type))) return command(it, f);
    return prompt(T("notHereSpoken"), { kind: "lock" });
  }
  // ---------- main dispatcher (speech or typed text) ----------
  function handle(text, alts = [], confidence = 1, shown = false) {
    if (st.mode === "sensitive") return undefined; // never read, show or keep anything during a sensitive field
    const asked = ["ask", "confirm"].includes(st.mode) ? cur() : null;
    if (secretSaid(text, asked)) return secretReply(text, alts, asked);
    if (!shown) ui.heard(maskSecrets(text)); // a reply kept from the greeting is already on screen
    if (st.mode === "askLang") {
      const pick = FS.i18n.pickLang(text);
      if (pick?.code) return switchLang(pick.code, true);
      const all = Object.values(LANGS).map((l) => l.en).join(", ");
      if (pick?.unsupported) {
        return prompt(`माफ़ कीजिए, मैं अभी ${pick.unsupported} नहीं बोल पाता। Sorry, I can't speak ${pick.unsupported} yet. I can speak: ${all}. Which one would you like?`);
      }
      st.fails++;
      if (st.fails >= 3) return switchLang("hi", true); // still unclear after asking again: start in Hindi (it can be changed any time)
      return prompt(`मैं भाषा समझ नहीं पाया। I didn't catch the language. Please say its name, or tap one: ${all}.`);
    }
    const auto = st.mode !== "loading" && autoLang(text);
    // switch, then take what was said as the answer to the same question (auto-switch is off by then)
    if (auto && auto !== st.lang) return switchLang(auto, false, true, () => handle(text, alts, confidence, true));
    remember("person", text);
    const f = cur();
    const asking = ["ask", "confirm"].includes(st.mode);
    const it = P.intent(text, { fields: st.fields.filter((g) => visible(g)), lang: st.lang, idle: ["idle", "askStart"].includes(st.mode),
      current: asking ? f : null, freeText: st.mode === "ask" && f && f.kind === "text" });
    // "submit" said while reviewing goes through the same final-yes gate: "submit?" only asks again
    if (it?.type === "submit" && st.mode === "review") return clearYes(text) ? submitFlow() : prompt(T("submitAsk"));
    // "why do you need this?" about the current question: answered by the AI in the person's own
    // words, with the website's explanation as its source (and as the fallback)
    if (it && HELP.has(it.type) && asking && f && (!it.field || it.field === f)) return viaAI(f, text, () => command(it, f));
    // "what is this form for?" before starting or while reviewing: about the whole form
    if (it && HELP.has(it.type) && !it.field && ["askStart", "review"].includes(st.mode)) return viaAI(null, text, () => command(it, f));
    // "change my name to Puja": the new value is said too, so go there and confirm it straight away
    if (it && it.type === "change" && it.field && P.norm(text).split(" ").length > 4) return viaAI(asking ? f : null, text, () => command(it, f));
    if (it) return command(it, f);

    switch (st.mode) {
      case "askPurpose":
        st.ctx.purpose = text; // stays in this tab only
        st.ctx.sources.add("user");
        refreshBadges();
        st.mode = "askStart";
        return prompt(`${T("gotPurpose")} ${T("startPrompt")}`);
      case "askStart":
      case "idle":
        if (st.mode === "askStart" && TALK.test(text)) return viaAI(null, text, () => (P.isNo(text) ? prompt(T("startPrompt")) : begin())); // "what is this form for?"
        if (P.isNo(text)) { st.mode = "idle"; return prompt(T("laterOk"), { listen: false }); }
        return begin();
      case "loading": st.early = text; return undefined; // answered during the greeting: used once the site is read
      case "ask": return answer(f, text, alts, confidence);
      case "confirm": return confirmReply(f, text, alts);
      case "review":
        if (clearYes(text)) return submitFlow();
        // only a short "no" is just a no: "wait, my last name is Sharma, not Jain" is a correction
        if (P.isNo(text) && P.norm(text).split(" ").length <= 4) return prompt(T("notSubmitted"));
        return viaAI(null, text, () => prompt(`${T("didntHear")} ${T("submitAsk")}`)); // "change my gender to female"
      default:
        ui.setState("idle");
        return undefined;
    }
  }

  function command(it, f) {
    switch (it.type) {
      case "lang": return switchLang(it.lang);
      case "stop": return stop();
      case "pause": return pause();
      case "repeat": return repeat();
      case "back": return goBack();
      case "submit": return st.mode === "review" ? prompt(T("submitAsk")) : goReview(); // the final yes is checked in handle()
      case "start": return st.mode === "askStart" || st.mode === "idle" ? begin() : repeat();
      case "skip":
        if (!["ask", "confirm"].includes(st.mode) || !f) return repeat();
        if (st.pending) restorePending();
        st.answers.set(f.id, { status: "skipped" });
        return prompt(`${f.required ? T("cannotSkip") + " " : ""}${T("skipped")}`, { listen: false }).then((ok) => ok && advance());
      case "explain": case "where": case "why": case "fill": case "need": case "safe": case "noHave": {
        const asking = ["ask", "confirm"].includes(st.mode);
        const g = it.field || (asking ? f : null);
        if (it.type === "safe" && !g) return prompt(T("safeLine"));
        if (!g) return prompt(T("whichHelp"));
        // "I don't have it" on an optional field: no need to keep asking — skip it
        if (it.type === "noHave" && asking && g === f && !f.required) {
          if (st.pending) restorePending();
          st.mode = "ask";
          st.answers.set(f.id, { status: "skipped" });
          return prompt(T("noHaveOptional", { label: labelOf(f) }), { listen: false }).then((ok) => ok && advance());
        }
        const line = helpLine(g, it.type);
        if (asking) { // answer, then pick the current question back up in one short line
          if (st.pending) restorePending();
          st.mode = "ask";
          return prompt(`${line} ${g === f ? backLine(f) : T("backTo") + " " + questionFor(f)}`);
        }
        if (st.mode === "review") return prompt(`${line} ${T("submitAsk")}`);
        if (st.mode === "askStart") return prompt(`${line} ${T("startPrompt")}`);
        return prompt(line);
      }
      case "change": {
        if (!it.field) return prompt(T("whichField"));
        const back = st.mode === "review" ? "review" : st.idx;
        if (st.pending) restorePending();
        return jumpTo(it.field, back);
      }
      default: return repeat();
    }
  }

  // ---------- one field ----------
  function answer(f, text, alts, confidence) {
    // ID/card numbers and spoken secrets were already dropped by secretSaid() in handle()
    if (confidence > 0 && confidence < 0.35 && f.kind !== "choice") return fail();
    // a free-text box takes anything, so a question or "I'm not sure" would be written in as the answer
    if (f.kind === "text" && TALK.test(text)) return viaAI(f, text, () => accept(f, P.extract(f, text, alts)));
    const r = P.extract(f, text, alts);
    // a clear problem (9-digit mobile…) is explained right away; anything else may just be said loosely
    if (!r.ok) return REASONS.has(r.reason) ? fail(r.reason, f, r) : viaAI(f, text, () => fail(r.reason, f, r));
    // "my surname, well, it is Jain" must not become the name "Surname Well It Is Jain"
    if (f.kind === "name" && !r.spelled && LOOSE_NAME.test(r.value)) return viaAI(f, text, () => accept(f, r));
    return accept(f, r);
  }
  function accept(f, r) {
    if (!r.ok) return fail(r.reason, f, r);
    st.fails = 0;
    st.pending = { f, r, prev: snapshot(f) };
    S.fill(f, r.value);
    st.mode = "confirm";
    return askConfirm(f, r);
  }

  // "Sports: Yes. Is that right?" — a tick box is read back as yes / no, never as "✔"
  function confirmLine(f, r, screen = false) {
    const spoken = f.kind === "check" ? (YESNO[st.lang] || YESNO.en)[r.value ? 0 : 1] : screen ? r.display ?? r.speak : r.speak;
    return T("confirm", { label: labelOf(f), value: spoken });
  }
  // "1 2, March, 1 9 9 0" is for the voice; the screen shows "12 March 1990"
  const askConfirm = (f, r, pre = "", post = "") => prompt([pre, confirmLine(f, r), post].filter(Boolean).join(" "),
    { show: [pre, confirmLine(f, r, true), post].filter(Boolean).join(" ") });
  function confirmReply(f, text, alts) {
    const rest = P.norm(text).replace(/[.]/g, " ").split(" ").filter((w) => w && !P.isYes(w) && !P.isNo(w) && !FILLER.has(w)).join(" ");
    if (rest.length > 1 && f.kind !== "check") {
      const r = P.extract(f, text, alts);
      if (r.ok && r.value !== st.pending.r.value) { // self-correction: "nahi, 35 nahi, 53"
        st.pending.r = r;
        S.fill(f, r.value);
        return askConfirm(f, r);
      }
    }
    if (P.isYes(text)) {
      const { r } = st.pending;
      st.answers.set(f.id, { status: "filled", value: r.value, display: r.display, speak: r.speak });
      st.pending = null;
      return advance();
    }
    if (P.isNo(text)) {
      restorePending();
      st.mode = "ask";
      // a name heard wrong is easiest to fix by spelling it
      if (f.kind === "name") return prompt(`${T("ok")} ${backLine(f)} ${T("spellHint")}`);
      return prompt(`${T("ok")} ${questionFor(f)}`);
    }
    return viaAI(f, text, () => askConfirm(f, st.pending.r, "", T("fillCheck")));
  }

  // ---------- AI understanding (FormSaathi server) ----------
  // FormSaathi's own parser answers instantly when it is sure. When it isn't (loose talk, a question,
  // a correction, "I'm scared"), what the person said goes to the server's AI with the current
  // question, the form's question labels and a few recent turns. Long numbers are masked and secret
  // fields never get here. The AI can only pick one action from a fixed list, and every value it
  // returns is checked again here before it is written into the form.
  const TALK = /\?|(?<![\p{L}])(kya|kyu|kyun|kyon|kaise|kaun|kahan|kidhar|what|why|how|which|where|should|samajh|pata nahi|nahi pata|don'?t know|not sure|confused|help|madad|scared|dar|क्या|क्यों|क्यूँ|कैसे|कहाँ|कौन|समझ|पता नहीं|मदद|डर)(?![\p{L}])/iu;
  // words that are never part of a person's name: the answer was said loosely
  const LOOSE_NAME = /(?<![\p{L}])(is|it|its|well|um+|uh+|so|the|and|but|my|your|surname|first|last|name|naam|actually|like|basically|ok|okay|hai|mera|meri|called|call|everyone|people|real|spelling|write|wait|sorry)(?![\p{L}])/iu;
  let aiOff = false; // the server has no AI key: stop waiting on it
  let aiPauseUntil = 0; // the server was slow or unreachable: answer without it for a while instead of waiting each time
  function remember(role, text) {
    st.talk = st.talk || [];
    st.talk.push({ role, text: maskSecrets(text).slice(0, 300) });
    if (st.talk.length > 8) st.talk.shift();
  }
  async function askAI(f, text) {
    if (aiOff || !FS.api.converse || Date.now() < aiPauseUntil || secretSaid(text, f)) return null; // a secret word never leaves the device
    const my = st.turn;
    ui.setState("processing");
    const i = f ? info(f) : {};
    const payload = {
      lang: st.lang, mode: st.mode, form: formName(),
      purpose: String(st.ctx.purpose || st.ctx.summary?.purpose || st.ctx.contextFile?.purpose || "").slice(0, 300),
      field: f && { id: f.id, label: labelOf(f), kind: f.kind, required: Boolean(f.required),
        options: (f.options || []).slice(0, 30).map((o) => short(o.label)), explain: i.explain, why: i.why, where: i.where },
      pending: st.mode === "confirm" && st.pending ? maskSecrets(String(st.pending.r.display ?? "")) : "",
      // question labels and whether each is answered: never the answers themselves
      fields: st.fields.filter((g) => visible(g) && (g.sensitive || conditionHolds(g))).slice(0, 60)
        .map((g) => ({ id: g.id, label: labelOf(g), kind: g.sensitive ? "secret" : g.kind, done: S.hasValue(g) })),
      history: (st.talk || []).slice(-7, -1),
      said: maskSecrets(text).slice(0, 500),
    };
    const res = await Promise.race([FS.api.converse(payload), FS.sleep(5000).then(() => ({ error: "timeout" }))]);
    if (my !== st.turn) return "stale"; // the person typed, tapped or stopped meanwhile
    if (!res || res.error || !res.action) {
      if (res?.error === "no-llm") aiOff = true;
      else if (res?.error === "timeout" || /not reachable/.test(res?.error || "")) aiPauseUntil = Date.now() + 60000;
      return null;
    }
    return res;
  }
  // say a reply, then pick up exactly where the conversation was
  function replyThenContinue(line, f) {
    if (st.mode === "confirm" && st.pending) return askConfirm(f, st.pending.r, line);
    if (st.mode === "ask" && f) return prompt(`${line} ${backLine(f)}`);
    if (st.mode === "review") return prompt(`${line} ${T("submitAsk")}`);
    if (st.mode === "askStart") return prompt(`${line} ${T("startPrompt")}`);
    return prompt(line);
  }
  // a value the AI heard for another question: go there and confirm it ("my email is actually …")
  function answerElsewhere(g, value) {
    if (st.pending) restorePending();
    const back = st.mode === "review" ? "review" : st.idx;
    ui.summary(null);
    st.idx = st.fields.indexOf(g);
    st.editReturn = back;
    st.mode = "ask";
    S.highlight(g);
    return accept(g, P.extract(g, value));
  }
  async function viaAI(f, text, fallback) {
    const ai = await askAI(f, text);
    if (ai === "stale") return undefined;
    if (!ai) return fallback();
    const g = ai.field_id ? fieldById(ai.field_id) : null;
    const inField = ["ask", "confirm"].includes(st.mode) && f;
    switch (ai.action) {
      case "answer":
        if (!inField || !ai.value) return fallback();
        if (g && g !== f && !g.sensitive && visible(g)) return answerElsewhere(g, ai.value);
        if (g && g !== f) return fallback(); // meant for a secret or hidden question: never write it into this one
        if (st.mode === "confirm" && st.pending) { // "no no, it's Poonam"
          const r = P.extract(f, ai.value);
          if (!r.ok) return fail(r.reason, f, r);
          st.pending.r = r;
          S.fill(f, r.value);
          return askConfirm(f, r);
        }
        return accept(f, P.extract(f, ai.value));
      case "question": case "chat":
        return ai.reply ? replyThenContinue(ai.reply, f) : fallback();
      case "skip": return command({ type: "skip" }, f);
      case "back": return goBack();
      case "repeat": return repeat();
      case "stop": return stop();
      case "go_to":
        if (!g || !visible(g)) return fallback();
        if (ai.value && !g.sensitive) return answerElsewhere(g, ai.value);
        return command({ type: "change", field: g }, f);
      case "yes":
        if (st.mode === "confirm" && f) return confirmReply(f, YESNO.en[0]);
        if (st.mode === "review") return prompt(T("submitAsk")); // submitting needs the person's own clear "yes"
        if (st.mode === "askStart") return begin();
        return fallback();
      case "no":
        if (st.mode === "confirm" && f) return confirmReply(f, YESNO.en[1]);
        if (st.mode === "review") return prompt(T("notSubmitted"));
        if (st.mode === "askStart") { st.mode = "idle"; return prompt(T("laterOk"), { listen: false }); }
        return fallback();
      case "submit": return st.mode === "review" ? prompt(T("submitAsk")) : goReview();
      default: return fallback();
    }
  }

  // Contextual validation: say what a valid answer looks like instead of a generic "didn't hear".
  const VALIDATION = { phone: "valPhone", pincode: "valPin", number: "valNumber", email: "valEmail", name: "valName", date: "unclearDate" };
  // What exactly was wrong with an answer, in the user's language: { title: "Incomplete answer", text: "I got only 9 digits…" }
  const REASONS = new Set(["phoneShort", "phoneStart", "pinShort", "pinStart", "emailNoAt", "emailNoDomain", "ageRange", "nameIsEmail", "urlBad"]);
  function problemText(r, f) {
    if (!r || !REASONS.has(r.reason)) return null;
    const got = ["phone", "pincode"].includes(f.kind) ? P.spellDigits(r.got) : r.got;
    return { title: T(/Short$/.test(r.reason) ? "incompleteTitle" : "wrongTitle"), text: T(r.reason, { ...r, got, label: labelOf(f) }) };
  }
  function fail(reason, f, r) {
    st.fails++;
    const p = problemText(r, f);
    if (p) { // show it as an incorrect / incomplete answer, say why, then how to answer
      const how = st.fails >= 2 ? T("typeOffer") : T(VALIDATION[f.kind] || "didntHear");
      return prompt(`${p.text} ${how}`, { kind: "warn", title: p.title });
    }
    if (st.fails >= 2) return prompt(T("typeOffer"));
    if (reason === "nomatch" && f) return prompt(T("noMatch", { options: f.options.map((o) => short(o.label)).join(", ") }));
    if (f && VALIDATION[f.kind]) return prompt(T(VALIDATION[f.kind]));
    return prompt(T("didntHear"));
  }

  function snapshot(f) {
    if (f.type === "radio") return f.options.findIndex((o) => o.el.checked);
    if (f.type === "checkbox") return f.el.checked;
    return f.el.value;
  }
  const snapshotValue = (f) => (f.type === "radio" ? (f.options.find((o) => o.el.checked) || {}).value : f.el.value);
  function restorePending() {
    const p = st.pending;
    if (!p) return;
    const f = p.f;
    if (f.type === "radio") { if (p.prev >= 0) f.options[p.prev].el.click(); else S.clear(f); }
    else if (f.type === "checkbox") S.fill(f, p.prev);
    else S.fill(f, p.prev);
    st.pending = null;
  }

  // ---------- navigation ----------
  function advance() {
    if (st.editReturn === "review") { st.editReturn = null; return goReview(); }
    if (typeof st.editReturn === "number") { st.idx = st.editReturn; st.editReturn = null; return askCurrent(); }
    st.idx++;
    return askCurrent();
  }

  async function askCurrent() {
    while (st.idx < st.fields.length) {
      const f = cur();
      if (!visible(f)) { st.answers.set(f.id, { status: "na" }); st.idx++; continue; }
      if (st.answers.get(f.id)?.status === "prefilled" && S.hasValue(f)) { st.idx++; continue; } // already answered on the page
      if (!f.sensitive && !conditionHolds(f)) {
        st.answers.set(f.id, { status: "na" });
        const why = info(f).why;
        if (why && !(await prompt(`${T("notApplicable", { label: labelOf(f) })} ${why}`, { listen: false }))) return;
        st.idx++;
        continue;
      }
      if (f.sensitive) {
        st.answers.set(f.id, { status: "sensitive" });
        return askSensitive(f);
      }
      return ask(f);
    }
    return goReview();
  }

  // ---------- sensitive fields (OTP, password, PIN, card, Aadhaar…) ----------
  // The question IS spoken, but FormSaathi never listens for, reads, shows or stores the answer:
  // the mic stays off, and anything typed into FormSaathi's own box during this step is discarded.
  // The person types the value straight into the form; FormSaathi moves on when the field is filled
  // or when they tap "Done".
  const CONTINUE = "\u0000fs-continue"; // chip value nobody can type or say
  function sensitiveText(f) {
    const i = info(f);
    const parts = [];
    if (i.question) parts.push(i.question);
    if (i.where) parts.push(T("where", { where: i.where }));
    parts.push(T("sensitive", { label: labelOf(f) })); // always last: "type it yourself, I won't listen"
    return parts.map(endSentence).join(" ");
  }
  // Mic is off during a secret field; tapping it means "done, next question".
  function sensitiveWait() {
    if (st.mode !== "sensitive") return;
    ui.quick(sensitiveChips());
    ui.setState("idle", T("tapWhenDone"));
  }
  function sensitiveChips() {
    return [{ label: T("doneBtn"), value: CONTINUE, kind: "primary", icon: "check" },
      { label: T("helpBtn"), value: T("helpBtn"), kind: "ghost", icon: "info" }];
  }
  // During a secret field only a question with no digits is read (digits could be the secret itself).
  function sensitiveHelp(text) {
    if (/\d/.test(text)) return null;
    const f = cur();
    const it = P.intent(text, { fields: st.fields.filter((g) => visible(g)), lang: st.lang, current: f });
    if (!it || !["explain", "fill", "why", "where", "need", "safe", "noHave"].includes(it.type)) return null;
    const g = it.field || f;
    return prompt(`${helpLine(g, it.type)} ${g === f ? "" : T("backTo") + " " + sensitiveText(f)}`.trim(), { listen: false, kind: "lock" })
      .then((ok) => ok && sensitiveWait());
  }
  // Listening during a secret field. What is heard is never shown, echoed or kept: no interim text,
  // no "you said…". Only a question or "done / skip" is acted on; anything with a number in it (it
  // could be the secret itself) is dropped on the spot.
  const SAID_DONE = /^(ok |okay |haan |han |ji )?(done|i('?m| am) done|finished|filled|i (have )?(typed|filled|entered) it|typed|next|go on|continue|ho gaya|ho gya|hogaya|bhar diya|bhar diya hai|likh diya|daal diya|aage|aage badho|aage chalo|हो गया|होगया|भर दिया|लिख दिया|डाल दिया|आगे|आगे बढ़ो|आगे चलो)( hai| please| ji)?$/;
  async function listenSensitive() {
    const my = ++st.turn;
    voice.stopSpeaking();
    if ((await voice.micPermission()) === "denied") { if (my === st.turn) ui.setState("error", T("errMic")); return undefined; }
    if (my !== st.turn || st.mode !== "sensitive") return undefined;
    ui.quick(sensitiveChips());
    ui.setState("listening");
    const r = await voice.listen(L().recog, { pauseMs: 1800 }); // no onInterim: nothing heard is put on screen
    if (my !== st.turn || st.mode !== "sensitive") return undefined;
    if (r.error) {
      if (["not-allowed", "service-not-allowed"].includes(r.error)) return ui.setState("error", T("errMic"));
      return sensitiveWait(); // silence: just wait again
    }
    const text = String(r.text || "");
    const t = P.norm(text);
    // digits, or spoken numbers long enough to be part of an ID/OTP → never kept, never repeated
    if (/\d/.test(text) || P.wordsToNumbers(text).replace(/\D/g, "").length >= 3) {
      return prompt(T("notHereSpoken"), { listen: false, kind: "lock" }).then((ok) => ok && sensitiveWait());
    }
    if (SAID_DONE.test(t)) return leaveSensitive();
    const f = cur();
    const it = P.intent(text, { fields: st.fields.filter((g) => visible(g)), lang: st.lang, current: f });
    if (it && it.type === "skip") {
      if (f.required) return prompt(`${T("cannotSkip")} ${T("tapWhenDone")}`, { listen: false, kind: "lock" }).then((ok) => ok && sensitiveWait());
      st.answers.set(f.id, { status: "skipped" });
      return leaveSensitive();
    }
    if (it && ["stop", "pause", "back", "lang", "repeat"].includes(it.type)) return command(it, f);
    const helped = sensitiveHelp(text);
    if (helped) return helped;
    return prompt(T("onlyQuestions"), { listen: false, kind: "lock" }).then((ok) => ok && sensitiveWait());
  }
  async function askSensitive(f, back = null) {
    st.mode = "sensitive";
    st.sensitiveBack = back;
    if (st.history[st.history.length - 1] !== st.idx) st.history.push(st.idx);
    S.highlight(f);
    ui.explain(info(f).explain);
    ui.note("");
    // move on by itself once the person has typed the value into the form field
    const el = f.type === "radio" ? f.els[0] : f.el;
    if (st.sensitiveOff) st.sensitiveOff();
    const onChange = () => { if (st.mode === "sensitive" && cur() === f && S.hasValue(f)) leaveSensitive(); };
    // a field with a fixed length (OTP, PIN) is complete as soon as the last digit is typed;
    // Aadhaar is always 12 digits even when the site sets no maxlength (spaces between groups are fine)
    const aadhaar = /aadhaa?r|आधार|\buid\b/i.test(`${f.label} ${f.name || ""}`);
    const onInput = () => {
      const max = Number(el.maxLength), v = String(el.value || "");
      if ((max > 0 && v.length >= max) || (aadhaar && v.replace(/\D/g, "").length === 12)) onChange();
    };
    el.addEventListener("change", onChange);
    el.addEventListener("input", onInput);
    st.sensitiveOff = () => { el.removeEventListener("change", onChange); el.removeEventListener("input", onInput); st.sensitiveOff = null; };
    const ok = await prompt(sensitiveText(f), { listen: false, kind: "lock" });
    if (ok) sensitiveWait();
    try { el.focus({ preventScroll: false }); } catch { /* field may be gone */ }
  }
  // A required secret field must be filled in the form before moving on. Only whether it is empty
  // or fails the form's own check is looked at — never the value itself.
  function sensitiveProblem(f) {
    if (!f) return "";
    const el = f.type === "radio" ? f.els[0] : f.el;
    if (!S.hasValue(f)) return f.required ? "sensitiveEmpty" : "";
    try { if (el.checkValidity && !el.checkValidity()) return "sensitiveInvalid"; } catch { /* detached */ }
    // Aadhaar is always 12 digits: only the count is checked, the digits are never read out or kept
    if (/aadhaa?r|आधार|\buid\b/i.test(`${f.label} ${f.name || ""}`) && String(el.value || "").replace(/\D/g, "").length !== 12) return "sensitiveInvalid";
    return "";
  }
  async function leaveSensitive() {
    if (st.mode !== "sensitive") return undefined;
    const f = cur();
    const problem = sensitiveProblem(f);
    if (problem) {
      voice.stopSpeaking();
      const ok = await prompt(T(problem, { label: labelOf(f) }), { listen: false, kind: "warn", title: T(problem === "sensitiveEmpty" ? "incompleteTitle" : "wrongTitle") });
      if (ok) sensitiveWait();
      const el = f.type === "radio" ? f.els[0] : f.el;
      try { el.focus({ preventScroll: false }); } catch { /* field may be gone */ }
      return undefined;
    }
    if (st.sensitiveOff) st.sensitiveOff();
    st.turn++;
    voice.stopSpeaking();
    st.mode = "ask";
    const back = st.sensitiveBack;
    st.sensitiveBack = null;
    if (back === "review") return goReview();
    st.idx++;
    return askCurrent();
  }

  function ask(f) {
    if (f.type === "select") f.options = S.selectOptions(f.el); // filled in after an earlier answer (State → District)
    st.mode = "ask";
    st.fails = 0;
    if (st.history[st.history.length - 1] !== st.idx) st.history.push(st.idx);
    S.highlight(f);
    const list = st.fields.filter(askable);
    const pos = Math.max(1, list.indexOf(f) + 1);
    ui.progress(pos, list.length);
    ui.explain(info(f).explain);
    ui.note("");
    return prompt(questionFor(f));
  }

  function goBack() {
    if (st.pending) restorePending();
    if (st.mode === "review") { st.idx = st.history[st.history.length - 1] ?? 0; ui.summary(null); return ask(cur()); }
    st.history.pop();
    const prev = st.history.pop();
    if (prev === undefined) { st.history.push(st.idx); return prompt(`${T("backAtStart")} ${questionFor(cur())}`); }
    st.idx = prev;
    return ask(cur());
  }

  function jumpTo(f, back) {
    ui.summary(null);
    st.idx = st.fields.indexOf(f);
    st.editReturn = back;
    if (f.sensitive) {
      st.editReturn = null;
      return askSensitive(f, back);
    }
    return ask(f);
  }

  // A value typed straight into the page can still be wrong (e.g. a 9-digit mobile number): check it.
  function problemOf(f) {
    if (f.sensitive || !visible(f) || f.type === "radio" || f.type === "checkbox") return null;
    return problemText(P.checkValue(f, f.el.value), f);
  }
  function rows() {
    return st.fields.filter((f) => visible(f) && (f.sensitive || conditionHolds(f)))
      .map((f) => {
        const p = problemOf(f);
        return { id: f.id, label: short(f.label), value: S.display(f), locked: f.sensitive, problem: p && p.text, problemTitle: p && p.title };
      });
  }

  function goReview() {
    st.mode = "review";
    S.unhighlight();
    ui.explain("");
    const n = st.fields.filter(askable).length;
    ui.progress(n, n, T("reviewTitle"));
    const parts = st.fields.filter((f) => !f.sensitive && visible(f) && S.hasValue(f)).map((f) => {
      const a = st.answers.get(f.id);
      // the spoken form of an answer only while the form still holds it (the person may have typed over it)
      const v = f.kind === "check" ? (YESNO[st.lang] || YESNO.en)[f.el.checked ? 0 : 1]
        : a?.speak && String(snapshotValue(f)) === String(a.value) ? a.speak
        : ["phone", "pincode"].includes(f.kind) ? P.spellDigits(S.display(f)) : S.display(f);
      return `${labelOf(f)}: ${v}.`;
    });
    // Speak every answer; on screen show a short line followed by the editable answer card.
    const list = rows();
    const bad = list.filter((r) => r.problem);
    const warn = bad.length ? `${T("reviewProblems", { n: bad.length })} ${bad.map((r) => `${r.label}: ${r.problem}`).join(" ")}` : "";
    const shown = bad.length ? T("reviewProblems", { n: bad.length }) : `${T("review")} ${T("submitAsk")}`;
    ui.say(shown, bad.length ? { kind: "warn", title: T(bad.every((r) => r.problemTitle === T("incompleteTitle")) ? "incompleteTitle" : "wrongTitle") } : {});
    ui.summary(list);
    return prompt(bad.length ? warn : `${T("review")} ${parts.join(" ")} ${T("submitAsk")}`, { show: shown });
  }

  async function submitFlow() {
    const wrong = st.fields.find((f) => problemOf(f));
    if (wrong) { // never submit a known-wrong answer; say which one and why
      st.mode = "review";
      ui.summary(rows());
      S.highlight(wrong);
      const p = problemOf(wrong);
      return prompt(`${labelOf(wrong)}: ${p.text}`, { kind: "warn", title: p.title });
    }
    const missingSecret = st.fields.filter((f) => f.sensitive && f.required && visible(f) && !S.hasValue(f));
    if (missingSecret.length) {
      st.mode = "review";
      ui.summary(rows());
      S.highlight(missingSecret[0]);
      return prompt(T("needSensitive", { list: missingSecret.map(labelOf).join(", ") }), { kind: "lock" });
    }
    const missing = st.fields.find((f) => !f.sensitive && f.required && askable(f) && !S.hasValue(f));
    if (missing) { ui.note(T("cannotSkip")); return jumpTo(missing, "review"); }
    st.mode = "done";
    ui.summary(null);
    // Stop / Pause / Close while "submitting…" is spoken cancels the submit
    if (!(await prompt(T("submitted"), { listen: false }))) { if (st.mode === "done") st.mode = "review"; return; }
    const form = st.submitBtn?.form || st.fields[0]?.el.form;
    S.unhighlight();
    st.answers.clear();
    if (st.submitBtn) st.submitBtn.click();
    else if (form) form.requestSubmit ? form.requestSubmit() : form.submit();
  }

  // ---------- session ----------
  function refreshBadges() {
    const order = ["file", "site", "user", "builtin"].filter((k) => st.ctx.sources.has(k));
    ui.badges(order);
  }

  // An open question: people name whatever language they're comfortable in. All 9 are offered as buttons.
  // ---------- automatic language ----------
  // The phone's or browser's language is the first guess; then how the person actually talks decides.
  function guessLang() {
    const prefs = (navigator.languages || [navigator.language || ""]).map((l) => String(l).toLowerCase());
    for (const p of prefs) { const code = p.split("-")[0]; if (LANGS[code] && code !== "en") return code; }
    return /^en/.test(prefs[0] || "") && !/-in$/.test(prefs[0]) ? "en" : "hi";
  }
  const SCRIPTS = [["ta", /[\u0B80-\u0BFF]/g], ["bn", /[\u0980-\u09FF]/g], ["te", /[\u0C00-\u0C7F]/g], ["kn", /[\u0C80-\u0CFF]/g], ["gu", /[\u0A80-\u0AFF]/g], ["hi", /[\u0900-\u097F]/g]];
  const ENGLISH = /(?<![\p{L}])(the|is|my|i|am|want|what|please|you|and|this|how|need|help|can|do|don'?t)(?![\p{L}])/giu;
  // common Hindi words as people type or say them in Roman letters; none is also a common English word ("to", "hi", "main" are left out)
  const HINDI_ROMAN = /(?<![\p{L}])(hai|hain|ho|mera|meri|mere|kya|nahi|nahin|nhi|mujhe|haan|han|kaise|aap|apna|apni|batao|bataiye|bolo|boliye|karna|karo|kariye|kijiye|dijiye|chahiye|hoon|naam|theek|thik|accha|acha|achha|ji|aur|mein|ki|ka|ke|ko|se|tha|thi|raha|rahi|kaun|kab|kahan|kyun|kitna|wala|wali|sahi|galat|yeh|ye|woh|wo|hamara|humara|ghar|kar)(?![\p{L}])/giu;
  // What how someone talks says about their language, or null when it says nothing clear.
  // Romanised Hindi, alone or mixed with English, is Hinglish: never Hindi script, never English.
  // Hinglish already mixes in English words, so an English sentence never moves it; only Hindi (script) moves to English.
  function langOf(text, lang) {
    const letters = (text.match(/\p{L}/gu) || []).length;
    if (letters < 4) return null;
    for (const [code, re] of SCRIPTS) {
      const n = (text.match(re) || []).length;
      if (n / letters > 0.5) return code === "hi" && ["hi", "mr"].includes(lang) ? null : code;
    }
    if (P.norm(text).split(" ").length < 3) return null;
    const hindi = (text.match(HINDI_ROMAN) || []).length, english = (text.match(ENGLISH) || []).length;
    if (hindi >= 2 && lang !== "hinglish") return "hinglish";
    if (lang === "hi" && english >= 2 && !hindi) return "en";
    return null;
  }
  // Only clear evidence switches, names and short answers never do, and it switches at most once on its own.
  function autoLang(text) {
    if (!st.autoLang) return null;
    // "रमेश कुमार" for the name, "रामपुर" for the village: a short answer to a free-text question is just the value
    const f = cur();
    if (["ask", "confirm"].includes(st.mode) && f && ["name", "text", "username"].includes(f.kind) && P.norm(text).split(" ").length <= 3) return null;
    return langOf(text, st.lang);
  }

  function langQuestion() {
    return "नमस्ते! आप किस भाषा में बात करना चाहेंगे? Namaste! Which language would you like to use? Just say its name.";
  }

  // `then`: after an automatic switch, the words that caused it are handled once as the answer
  async function switchLang(code, fromChooser = false, auto = false, then = null) {
    st.autoLang = false; // at most one automatic switch per visit
    if (!auto) FS.store.setPref("langChosen", "1"); // picked by the person: never switched for them again
    st.lang = code;
    await FS.store.setPref("lang", code);
    ui.setLang(code);
    if (st.ctx.payload) {
      FS.context.resummarize(st.ctx.payload, code).then((s) => {
        if (s && !s.error && st.lang === code) { st.ctx.summary = s; st.ctx.summaryLang = code; }
      });
    }
    if (fromChooser) { st.mode = "loading"; return startSession(true); }
    const ok = await prompt(T("langChanged"), { listen: false });
    if (then) return ok ? then() : undefined; // interrupted: the newer input is being handled instead
    return repeat();
  }

  function repeat() {
    if (st.paused) { st.paused = false; ui.setState("idle"); }
    const f = cur();
    if (st.mode === "sensitive" && f) return askSensitive(f, st.sensitiveBack);
    if (st.mode === "ask" && f) return ask(f);
    if (st.mode === "confirm" && st.pending) return askConfirm(f, st.pending.r);
    if (st.mode === "review") return goReview();
    if (st.mode === "askLang") return prompt(langQuestion());
    if (st.mode === "loading") return startSession(true); // paused while the site was being read
    return prompt(st.lastPrompt || T("startPrompt"), { show: st.lastShow }); // the screen shows "12 March 1990", not the spoken digits
  }

  function pause() {
    st.turn++;
    st.paused = true;
    voice.abort();
    voice.stopSpeaking();
    ui.setState("paused"); // the label "Tap to continue" says it; no extra chat message
  }

  function stop() {
    st.turn++;
    st.paused = false;
    voice.abort();
    voice.stopSpeaking();
    if (st.pending) restorePending();
    S.unhighlight();
    st.answers.clear(); // nothing kept
    st.early = null;
    st.mode = "idle";
    st.history = [];
    ui.summary(null);
    ui.quick([]);
    ui.progress(0, 0);
    ui.explain("");
    ui.heard("");
    ui.setState("idle");
    ui.say(T("stopped"));
  }

  // Answers already in the form (typed earlier, or filled in by the browser) are kept, not asked again.
  // A site's own defaults don't count: today's date in a date box, a pre-ticked box, the first
  // "Select…" option of a list.
  function alreadyFilled(f) {
    if (!visible(f) || !(f.sensitive || conditionHolds(f)) || !S.hasValue(f)) return false;
    if (f.type === "radio") return f.els.some((r) => r.checked && !r.defaultChecked);
    if (f.type === "checkbox") return f.el.checked && !f.el.defaultChecked;
    if (f.el.tagName === "SELECT") {
      const o = f.el.selectedOptions[0];
      // index 0 with no "selected" attribute is the browser's pick, not the person's
      return Boolean(o) && f.el.selectedIndex > 0 && !o.defaultSelected && o.value !== "" && !/^\s*(-+|select|choose|please|chun|चुन)/i.test(o.text);
    }
    if (f.kind === "date") {
      const v = f.el.value, now = new Date();
      const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
      const d = iso ? { y: +iso[1], m: +iso[2], d: +iso[3] } : P.parseDate(v);
      if (d && d.d === now.getDate() && d.m === now.getMonth() + 1 && d.y === now.getFullYear()) return false;
    }
    return true;
  }

  function begin() {
    st.idx = 0;
    st.history = [];
    st.answers.clear();
    st.editReturn = null;
    const done = st.fields.filter(alreadyFilled);
    if (!done.length) return askCurrent();
    for (const f of done) st.answers.set(f.id, { status: "prefilled" });
    const left = st.fields.filter((f) => visible(f) && (f.sensitive || conditionHolds(f)) && !done.includes(f));
    if (!left.length) return prompt(T("prefilledAll"), { listen: false }).then((ok) => ok && goReview());
    const names = done.slice(0, 4).map((f) => short(labelOf(f))).join(", ") + (done.length > 4 ? ` ${T("andMore", { n: done.length - 4 })}` : "");
    return prompt(T(done.length === 1 ? "prefilledOne" : "prefilledSome", { n: done.length, names }), { listen: false }).then((ok) => ok && askCurrent());
  }

  async function startSession(skipLangCheck = false) {
    ++st.turn;
    // A reply typed or spoken during the greeting bumps st.turn but must not end the session;
    // only stop, close or a newer startSession may (they change the mode or the session number).
    const mine = (st.session = (st.session || 0) + 1);
    st.early = null;
    ui.open();
    ui.summary(null);
    ui.note("");
    if (!skipLangCheck) {
      const saved = await FS.store.getPref("lang");
      // first visit: no question, start in the browser's language and adjust from how they talk
      if (!saved) await FS.store.setPref("lang", guessLang());
      st.autoLang = !(await FS.store.getPref("langChosen")); // until they pick one themselves
      st.lang = (await FS.store.getPref("lang")) || "hi";
      ui.setLang(st.lang);
    }
    st.mode = "loading";
    const scan = S.scan(st.ctx.contextFile?.sensitiveFields || []);
    st.fields = scan.fields;
    st.submitBtn = scan.submit;
    if (!st.fields.length) return prompt(T("noForm"), { listen: false });

    // Greeting is generated from the detected form, never hard-coded.
    const name = formName();
    ui.setForm(name);
    ui.progress(0, 0);
    const hello = (name ? T("greetForm", { form: name }) : T("greetAny")) + (st.autoLang && !st.autoSaid ? " " + T("langAuto", { lang: LANGS[st.lang].name }) : "");
    st.autoSaid = true;
    ui.say(hello, { listenAgain: false });
    ui.setState("thinking");
    const greet = voice.speak(hello, L().tts);
    if (!st.ctx.summary) {
      const gathered = FS.context.gather(st.fields, st.lang).then((g) => {
        st.ctx.contextFile = g.contextFile;
        st.ctx.summary = g.summary && !g.summary.error ? g.summary : null;
        st.ctx.summaryLang = st.lang;
        st.ctx.payload = g.payload;
        if (g.contextFile) st.ctx.sources.add("file");
        if (g.pages.length || g.summary?.mode === "llm") st.ctx.sources.add("site");
        if (!st.ctx.sources.size) st.ctx.sources.add("builtin");
        const lines = [];
        if (g.summary?.error) lines.push(T("serverDown"));
        else if (g.summary?.mode === "heuristic") lines.push(T("keyNotSet"));
        if (g.injections) lines.push(T("injectionIgnored", { n: g.injections }));
        ui.info(lines);
        // context file may name extra sensitive fields — re-scan (it can only add, never remove)
        if (g.contextFile?.sensitiveFields?.length) {
          const re = S.scan(g.contextFile.sensitiveFields);
          st.fields = re.fields; st.submitBtn = re.submit;
        }
        refreshBadges();
        return g;
      }).catch(() => null);
      await Promise.race([gathered, FS.sleep(4000)]); // a slow or sleeping server must not hold the first question
    }
    await greet;
    if (mine !== st.session || st.mode !== "loading" || st.paused) return;
    if (!st.ctx.sources.size) { st.ctx.sources.add("builtin"); refreshBadges(); }
    const purpose = st.ctx.purpose || st.ctx.summary?.purpose || st.ctx.contextFile?.purpose || "";
    const early = st.early;
    st.early = null;
    if (!purpose && !name) { st.mode = "askPurpose"; return early ? handle(early, [], 1, true) : prompt(T("askPurpose")); }
    st.mode = "askStart";
    if (early) return handle(early, [], 1, true); // "haan, form bharna hai" said during the greeting starts the questions
    // One short purpose sentence (skipped when it only repeats the form's name), then the question.
    const first = String(purpose).split(/(?<=[.!?।])\s/)[0].trim();
    const same = (a, b) => a.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "").includes(b.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));
    // Hindi users should not hear an English sentence from the site mid-greeting.
    const fitsLang = st.lang !== "hi" || /[ऀ-ॿ]/.test(first);
    // A real purpose is a sentence; a page title ("X (OPD) - Hospital") would only repeat the form name.
    const isSentence = /[.!?।]$/.test(first) && first.split(/\s+/).length >= 6;
    const repeatsName = name && (same(name, first) || (same(first, name) && !isSentence));
    const purposeLine = first && fitsLang && isSentence && !repeatsName ? `${first} ` : "";
    return prompt(`${purposeLine}${T("ready")}`);
  }

  // The form's own heading (or page title) is its name: "Savings Account Opening Form".
  function formName() {
    // Page heading first; a heading inside the form only as fallback (legends name fields, not forms).
    const form = st.fields[0]?.el.closest("form");
    const h = document.querySelector("main h1") || document.querySelector("h1") || form?.querySelector("h2, h3");
    const raw = (h && h.textContent) || document.title.split(/\s[—|–-]\s/)[0] || "";
    return raw.replace(/\(.*?\)/g, "").replace(/[*:]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
  }

  // ---------- UI handlers ----------
  const handlers = {
    onMic() {
      if (!ui.isOpen() || st.mode === "idle") return startSession();
      if (st.paused) { st.paused = false; return repeat(); }
      // secret field: a tap while talking stops the talking; a tap while listening stops listening;
      // otherwise it listens for a question ("what is Aadhaar?") or "done" — never for the value
      if (st.mode === "sensitive") {
        if (ui.getState() === "speaking") { voice.stopSpeaking(); return undefined; }
        if (st._listening) { st.turn++; voice.abort(); return sensitiveWait(); }
        return listenSensitive();
      }
      if (st._listening) return pause(); // tap while listening → pause
      voice.stopSpeaking(); // tap while speaking → stop talking and listen now
      return listenOnce(++st.turn);
    },
    onClose() { stop(); ui.close(); },
    onRepeat: () => repeat(),
    onPause: () => (st.paused ? (st.paused = false, repeat()) : pause()),
    onStop: () => stop(),
    onSend(text) {
      if (st.mode === "sensitive") {
        if (text === CONTINUE) return leaveSensitive();
        st.turn++;
        voice.abort();
        voice.stopSpeaking();
        const helped = sensitiveHelp(text); // "what is OTP?" is answered…
        if (helped) return helped;
        // …anything else typed into FormSaathi's box instead of the form is discarded, never echoed
        return prompt(T("notHere"), { listen: false, kind: "lock" }).then((ok) => ok && sensitiveWait());
      }
      st.turn++;
      voice.abort();
      voice.stopSpeaking();
      ui.setState("idle");
      if (st.paused) st.paused = false;
      handle(text, [], 1);
    },
    onEdit(id) {
      st.turn++;
      voice.abort();
      voice.stopSpeaking();
      const f = fieldById(id);
      if (f) jumpTo(f, "review");
    },
    // the on-screen Submit only asks the final question: a spoken or typed clear yes (handle → clearYes) submits
    onSubmit() { st.turn++; voice.abort(); voice.stopSpeaking(); st.mode = "review"; return prompt(T("submitAsk")); },
    onLang(code) { st.turn++; voice.abort(); return switchLang(code, st.mode === "askLang"); },
    // cut the current speech short and go straight to listening
    onStopSpeaking() { voice.stopSpeaking(); },
    onRestart() { stop(); return startSession(true); },
    onRate(r) { voice.setRate(r); FS.store.setPref("rate", r); },
  };

  // track listening state for mic-tap behaviour
  const origSetState = ui.setState;
  ui.setState = (s, msg) => { st._listening = s === "listening"; origSetState(s, msg); };

  FS.agent = { handlers, state: st, handle, startSession, clearYes, secretSaid, maskSecrets, langOf }; // the last four: for tests
})();
