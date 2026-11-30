// FormSaathi voice I/O: browser speech recognition + speech synthesis (no API key needed).
(() => {
  const FS = window.FS;
  if (FS.voice) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  let rec = null;
  let speakToken = 0;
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

  async function pickVoice(locale) {
    const vs = await voicesReady();
    const base = locale.split("-")[0];
    return vs.find((v) => v.lang === locale && /google/i.test(v.name)) || vs.find((v) => v.lang === locale) ||
      vs.find((v) => v.lang.replace("_", "-").startsWith(base)) || null;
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
        const u = new SpeechSynthesisUtterance(part);
        u.lang = locale;
        if (voice) u.voice = voice;
        u.rate = rate;
        const t = setTimeout(resolve, 1500 + (part.length * 110) / rate);
        u.onend = u.onerror = () => { clearTimeout(t); resolve(); };
        synth.speak(u);
      });
    }
  }

  function stopSpeaking() { speakToken++; if (synth) synth.cancel(); }

  // One listening turn. Resolves {text, alts, confidence} or {error}.
  // Chrome gives up after a few seconds of silence ("no-speech"), which is too quick for someone who
  // thinks before answering — so while the time window lasts we quietly start the mic again.
  function listen(locale, { onInterim, timeoutMs = 15000 } = {}) {
    return new Promise((resolve) => {
      if (!SR) return resolve({ error: "unsupported" });
      abort();
      const my = ++listenToken;
      const deadline = Date.now() + timeoutMs;
      let settled = false, r = null;
      const finish = (v) => { if (!settled) { settled = true; clearTimeout(timer); if (rec === r) rec = null; resolve(v); } };
      const timer = setTimeout(() => { if (r) { try { r.stop(); } catch {} } }, timeoutMs);
      const startOne = () => {
        if (settled || my !== listenToken) return finish({ error: "aborted" });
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
          if (interim) heard = true;
          if (interim && onInterim) onInterim(interim);
        };
        r.onerror = (e) => { err = e.error || "error"; };
        r.onend = () => {
          if (final && final.text) return finish(final);
          if (my !== listenToken) return finish({ error: "aborted" });
          const silent = !err || err === "no-speech" || (err === "aborted" && !heard);
          // still inside the window and nothing went wrong but silence → listen again
          if (silent && Date.now() < deadline - 1500) return setTimeout(startOne, 150);
          finish({ error: err && err !== "aborted" ? err : "no-speech" });
        };
        try { r.start(); } catch (e) { finish({ error: String(e.message || e) }); }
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
    speak, stopSpeaking, listen, abort, micPermission,
    setRate(r) { rate = Math.min(1.4, Math.max(0.6, Number(r) || 0.95)); },
    getRate: () => rate,
    supported: { stt: Boolean(SR), tts: Boolean(synth) },
  };
})();
