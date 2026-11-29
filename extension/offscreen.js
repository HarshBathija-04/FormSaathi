// Offscreen page: owns the microphone and the speaker for the whole session.
const SERVER = 'http://127.0.0.1:8765';
let ctx = null, stream = null, onFrame = null, abortListen = null, audio = null;

async function openMic() {
  if (stream && stream.active) return;
  stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  ctx = new AudioContext({ sampleRate: 16000 });
  await ctx.audioWorklet.addModule('pcm-worklet.js');
  const tap = new AudioWorkletNode(ctx, 'pcm-tap');
  const mute = ctx.createGain();
  mute.gain.value = 0;
  ctx.createMediaStreamSource(stream).connect(tap).connect(mute).connect(ctx.destination);
  tap.port.onmessage = (e) => onFrame && onFrame(e.data);
}

// Simple voice-activity detection: wait for speech, stop after a short pause.
function record({ waitMs = 8000, endMs = 750, maxMs = 15000 } = {}) {
  return new Promise((resolve) => {
    const pre = [], chunks = [];
    let t = 0, started = false, loud = 0, quiet = 0, noise = 0.004;
    const finish = (r) => { onFrame = null; abortListen = null; resolve(r); };
    abortListen = () => finish({ stopped: true });
    onFrame = (f) => {
      t += 20;
      let s = 0;
      for (let i = 0; i < f.length; i++) s += f[i] * f[i];
      const rms = Math.sqrt(s / f.length);
      const threshold = Math.max(0.012, noise * 3.2); // adapts to background noise
      if (!started) {
        pre.push(f);
        if (pre.length > 20) pre.shift(); // keep 400 ms before speech starts
        if (rms > threshold) {
          if (++loud >= 3) { started = true; chunks.push(...pre); t = 0; }
        } else { loud = 0; noise = noise * 0.95 + rms * 0.05; }
        if (!started && t >= waitMs) finish({ silence: true });
      } else {
        chunks.push(f);
        quiet = rms < threshold ? quiet + 20 : 0;
        if (quiet >= endMs || t >= maxMs) finish({ chunks });
      }
    };
  });
}

function toPcm16(chunks) {
  const out = new Int16Array(chunks.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of chunks) for (let i = 0; i < c.length; i++) {
    const v = Math.max(-1, Math.min(1, c[i]));
    out[o++] = v < 0 ? v * 32768 : v * 32767;
  }
  return out;
}

async function listen({ lang, opts }) {
  hush();
  try { await openMic(); } catch (e) {
    return { error: e.name === 'NotAllowedError' ? 'mic-permission' : `mic: ${e.message}` };
  }
  if (ctx.state === 'suspended') await ctx.resume();
  const r = await record(opts);
  if (!r.chunks) return r;
  const res = await fetch(`${SERVER}/stt?lang=${encodeURIComponent(lang || 'hi')}`, {
    method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: toPcm16(r.chunks).buffer,
  });
  return res.ok ? res.json() : { error: `stt ${res.status}` };
}

async function speak({ text, lang }) {
  hush();
  const res = await fetch(`${SERVER}/tts`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, lang }),
  }).catch(() => null);
  if (res && res.ok) {
    const url = URL.createObjectURL(await res.blob());
    const a = (audio = new Audio(url));
    try {
      await a.play();
      await new Promise((done) => { a.onended = done; a.onpause = done; a.onerror = done; });
    } catch { /* interrupted */ } finally { URL.revokeObjectURL(url); if (audio === a) audio = null; }
    return { spoken: true };
  }
  return browserVoice(text, lang);
}

// Fallback for languages without a local voice. Only on-device voices, so answers never leave the computer.
function browserVoice(text, lang) {
  const tag = { en: 'en', hi: 'hi', hinglish: 'hi', ta: 'ta', bn: 'bn', mr: 'mr', te: 'te', kn: 'kn', gu: 'gu' }[lang] || 'en';
  const voice = speechSynthesis.getVoices().find((v) => v.localService && v.lang.toLowerCase().startsWith(tag));
  if (!voice) return { spoken: false };
  return new Promise((done) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice; u.lang = voice.lang; u.rate = 0.9;
    u.onend = u.onerror = () => done({ spoken: true });
    speechSynthesis.speak(u);
  });
}

function hush() {
  if (audio) audio.pause();
  speechSynthesis.cancel();
  if (abortListen) abortListen();
  return true;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== 'offscreen') return false;
  const fn = { listen, speak, hush: async () => hush() }[msg.type];
  if (!fn) return false;
  fn(msg).then(sendResponse, (e) => sendResponse({ error: String(e?.message || e) }));
  return true;
});
