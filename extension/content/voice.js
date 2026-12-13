// FormSaathi voice I/O: browser speech recognition + speech synthesis (no API key needed).
(() => {
  const FS = window.FS;
  if (FS.voice) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  let rec = null;
  let speakToken = 0;
  let current = null;
  let rate = 0.95; // speaking speed, adjustable from the assistant menu

  function voicesReady() {
    return new Promise((resolve) => {
      if (!synth) return resolve([]);
      const v = synth.getVoices();
      if (v.length) return resolve(v);
      const done = () => resolve(synth.getVoices());
      synth.addEventListener("voiceschanged", done, { once: true });
      setTimeout(done, 1500);
    });
  }

  const voiceCache = new Map(); // finding a voice can wait up to 1.5 s for the list: do it once per language
  async function pickVoice(locale) {
    if (voiceCache.has(locale)) return voiceCache.get(locale);
    const vs = await voicesReady();
    const base = locale.split("-")[0];
    const v = vs.find((v) => v.lang === locale && /google/i.test(v.name)) || vs.find((v) => v.lang === locale) ||
      vs.find((v) => v.lang.replace("_", "-").startsWith(base)) || null;
    if (vs.length) voiceCache.set(locale, v);
    return v;
  }

  // Speaks sentence by sentence (Chrome cuts very long utterances). Resolves when finished or cancelled.
  async function speak(text, locale) {
    if (!synth || !text) return;
    const my = ++speakToken;
    synth.cancel();
    const voice = await pickVoice(locale);
    const parts = String(text).split(/(?<=[.!?।])\s+/).filter(Boolean);
    for (const part of parts) {
      if (my !== speakToken) return;
      await new Promise((resolve) => {
        const u = (current = new SpeechSynthesisUtterance(part)); // kept referenced: Chrome drops onend of a collected utterance, stalling until the fallback timer
        u.lang = locale;
        if (voice) u.voice = voice;
        u.rate = rate;
        const t = setTimeout(resolve, 1500 + (part.length * 110) / rate);
        u.onend = u.onerror = () => { clearTimeout(t); resolve(); };
        synth.speak(u);
        if (synth.paused) synth.resume(); // Chrome sometimes leaves the queue paused after cancel()
      });
    }
  }

  // Talk over FormSaathi, like a real conversation: while it speaks, the mic listens too, and as soon as
  // the person starts saying something it stops mid-sentence. Words that match what FormSaathi itself
  // is saying are ignored (its own voice coming back through the speakers). Off on phones, where opening
  // the mic during speech beeps and pauses the voice: there a tap on the mic interrupts instead.
  const TOUCH = /Android|iPhone|iPad|Mobile/i.test(globalThis.navigator?.userAgent || "");
  const words = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  function bargeWatch(locale, spoken, onBarge) {
    if (!SR || TOUCH) return () => {};
    const said = new Set(words(spoken));
    let stopped = false;
    const r = new SR();
    r.lang = locale; r.interimResults = true; r.continuous = true;
    const stop = () => { stopped = true; try { r.abort(); } catch {} };
    r.onresult = (e) => {
      let t = "";
      for (let i = e.resultIndex; i < e.results.length; i++) t += e.results[i][0].transcript + " ";
      const w = words(t);
      if (w.length < 2) return; // a cough or "hmm" is not an interruption
      if (w.filter((x) => said.has(x)).length / w.length > 0.5) return; // echo of its own voice
      stop();
      onBarge(t.trim());
    };
    r.onerror = (e) => { if (e.error === "not-allowed") stop(); };
    r.onend = () => { if (!stopped) try { r.start(); } catch {} };
    try { r.start(); } catch { return () => {}; }
    return stop;
  }

  function stopSpeaking() { speakToken++; if (synth) synth.cancel(); }

  // One listening turn. Resolves {text, alts, confidence} or {error}.
  // Chrome gives up after a few seconds of silence ("no-speech"), which is too quick for someone who
  // thinks before answering — so while the time window lasts we quietly start the mic again.
  // Chrome's recognizer stops at the first short pause, so "98765… 43210" or an address said in
  // pieces would be cut off. After each piece we keep listening for `pauseMs`: if the person goes
  // on, the pieces are joined; if they stay quiet that long, the answer is complete.
  //   timeoutMs: how long to wait for the person to START speaking
  //   pauseMs:   how long a pause ends the answer (short for yes/no, long for addresses)
  //   maxMs:     the longest one answer may take
  function listen(locale, { onInterim, timeoutMs = 15000, pauseMs = 1200, maxMs = 30000 } = {}) {
    return new Promise((resolve) => {
      if (!SR) return resolve({ error: "unsupported" });
      abort();
      const my = ++listenToken;
      const started = Date.now();
      const parts = []; // finished pieces of this answer
      let settled = false, r = null, quiet = null, talking = false;
      const result = () => {
        const text = parts.map((p) => p.text).join(" ").replace(/\s+/g, " ").trim();
        return { text, confidence: Math.min(...parts.map((p) => p.confidence || 1)), alts: parts.length === 1 ? parts[0].alts : [] };
      };
      const stopNow = () => { if (r) { try { r.stop(); } catch {} } };
      const finish = (v) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer); clearTimeout(quiet); clearTimeout(hardStop);
        if (rec === r) { try { r.abort(); } catch {} rec = null; }
        resolve(v);
      };
      // nothing said at all: give up after timeoutMs; something said: never longer than maxMs
      // (someone already mid-sentence when timeoutMs runs out is not cut off)
      const timer = setTimeout(() => (parts.length ? finish(result()) : talking ? null : stopNow()), timeoutMs);
      const hardStop = setTimeout(() => (parts.length ? finish(result()) : stopNow()), maxMs);
      const startOne = () => {
        if (settled) return;
        if (my !== listenToken) return finish({ error: "aborted" });
        let final = null, heard = false, err = null;
        r = new SR();
        rec = r;
        r.lang = locale;
        r.continuous = false;
        r.interimResults = true;
        r.maxAlternatives = 3;
        r.onresult = (e) => {
          let interim = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const res = e.results[i];
            if (res.isFinal) {
              final = { text: res[0].transcript.trim(), confidence: res[0].confidence, alts: [...res].slice(1).map((a) => a.transcript.trim()) };
            } else interim += res[0].transcript;
          }
          if (interim || final) { heard = true; talking = true; clearTimeout(quiet); } // they kept talking
          if (interim && onInterim) onInterim([...parts.map((p) => p.text), interim].join(" "));
        };
        r.onerror = (e) => { err = e.error || "error"; };
        r.onend = () => {
          if (settled) return;
          if (my !== listenToken) return finish({ error: "aborted" });
          if (final && final.text) {
            parts.push(final);
            clearTimeout(timer);
            if (pauseMs <= 0 || Date.now() - started >= maxMs) return finish(result());
            // listen on; a pause of pauseMs with nothing new ends the answer
            quiet = setTimeout(() => finish(result()), pauseMs);
            return setTimeout(startOne, 100);
          }
          if (parts.length) { // the follow-up listen ended with nothing new
            if (err && !["no-speech", "aborted"].includes(err)) return finish(result());
            // words heard without a final result cleared the quiet timer: start it again, or only maxMs ends the answer
            if (heard) { clearTimeout(quiet); quiet = setTimeout(() => finish(result()), pauseMs); }
            return setTimeout(startOne, 100); // the quiet timer will end it
          }
          // speech was heard but no words came out of it: say so, don't treat it as silence
          if (heard && (!err || err === "no-speech" || err === "no-match")) return finish({ error: "unclear" });
          const silent = !err || err === "no-speech" || (err === "aborted" && !heard);
          // nothing heard yet and nothing went wrong → listen again, until timeoutMs
          if (silent && Date.now() < started + timeoutMs - 1500) return setTimeout(startOne, 150);
          finish({ error: err || "no-speech" }); // keep "aborted": after an interruption it must not pass for silence
        };
        try { r.start(); } catch (e) { finish(parts.length ? result() : { error: String(e.message || e) }); }
      };
      startOne();
    });
  }

  let listenToken = 0;
  function abort() { listenToken++; if (rec) { try { rec.abort(); } catch {} rec = null; } }

  // "denied" | "granted" | "prompt" | "unknown" — lets the UI explain a blocked mic before we try
  async function micPermission() {
    try { return (await navigator.permissions.query({ name: "microphone" })).state; } catch { return "unknown"; }
  }

  FS.voice = {
    speak, stopSpeaking, listen, abort, micPermission, bargeWatch,
    setRate(r) { rate = Math.min(1.4, Math.max(0.6, Number(r) || 0.95)); },
    getRate: () => rate,
    supported: { stt: Boolean(SR), tts: Boolean(synth) },
  };
})();
