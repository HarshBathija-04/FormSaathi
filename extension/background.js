// FormSaathi service worker: the only bridge between web pages and the local helper.
const SERVER = 'http://127.0.0.1:8765';
let sessionTab = null;
let creating = null;

async function ensureOffscreen() {
  const open = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (open.length) return;
  creating ??= chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['USER_MEDIA', 'AUDIO_PLAYBACK'],
    justification: 'Hear the user answer form questions and speak the questions aloud.',
  });
  try { await creating; } finally { creating = null; }
}

const toOffscreen = async (msg) => { await ensureOffscreen(); return chrome.runtime.sendMessage({ ...msg, target: 'offscreen' }); };

async function post(path, body, timeoutMs) {
  const r = await fetch(SERVER + path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!r.ok) throw new Error(`${path} failed (${r.status})`);
  return r.json();
}

// Automated tests put scripted replies here; chrome.storage.session is not readable by web pages or content scripts.
// Live mode (real-site tests): each listen publishes what was last said as fsAsk and waits for the test to answer in fsReply.
let lastSaid = '';
let askN = 0;
async function testReply(kind, text) {
  const { fsTest } = await chrome.storage.session.get('fsTest');
  if (!fsTest) return null;
  if (kind === 'speak') { lastSaid = text; return { spoken: true, test: true }; }
  if (fsTest.passthrough) return null; // real microphone (a fake audio file in tests)
  if (fsTest.live) {
    const n = ++askN;
    await chrome.storage.session.set({ fsAsk: { n, said: lastSaid } });
    for (let i = 0; i < 600; i++) {
      const { fsReply } = await chrome.storage.session.get('fsReply');
      if (fsReply?.n === n) return fsReply.text == null ? { silence: true } : { text: fsReply.text, confidence: 0.95, noSpeech: 0, test: true };
      await new Promise((r) => setTimeout(r, 100));
    }
    return { silence: true };
  }
  const next = fsTest.replies.shift();
  await chrome.storage.session.set({ fsTest });
  return next == null ? { silence: true } : { text: next, confidence: 0.95, noSpeech: 0, test: true };
}

async function release() {
  sessionTab = null;
  const open = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (open.length) await chrome.offscreen.closeDocument(); // stops the microphone
  return true;
}

const handlers = {
  health: async () => (await fetch(SERVER + '/health', { signal: AbortSignal.timeout(3000) })).json(),
  understand: (m) => post('/understand', m.body, 180000),
  interpret: (m) => post('/interpret', m.body, 75000), // includes waiting out a Groq rate limit
  ask: (m) => post('/ask', m.body, 90000),
  listen: async (m, sender) => {
    sessionTab = sender.tab?.id ?? sessionTab;
    const scripted = await testReply('listen');
    if (scripted) return scripted;
    const r = await toOffscreen({ type: 'listen', lang: m.lang, opts: m.opts });
    const { fsTest } = await chrome.storage.session.get('fsTest');
    return fsTest && r ? { ...r, test: true } : r;
  },
  speak: async (m) => (await testReply('speak', m.text)) ??toOffscreen({ type: 'speak', text: m.text, lang: m.lang }),
  hush: async () => {
    const open = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
    return open.length ? chrome.runtime.sendMessage({ type: 'hush', target: 'offscreen' }) : true;
  },
  release,
  openSetup: () => chrome.tabs.create({ url: chrome.runtime.getURL('setup.html') }).then(() => true),
  getLang: async () => (await chrome.storage.local.get('lang')).lang || null,
  setLang: (m) => chrome.storage.local.set({ lang: String(m.lang).slice(0, 10) }).then(() => true),
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.target === 'offscreen' || !handlers[msg?.type]) return false;
  Promise.resolve()
    .then(() => handlers[msg.type](msg, sender))
    .then((data) => sendResponse({ ok: true, data }), (e) => sendResponse({ ok: false, error: String(e?.message || e) }));
  return true;
});

// Toolbar icon: start FormSaathi on this page. Tabs opened before the extension was installed get the script injected first.
chrome.action.onClicked.addListener(async (tab) => {
  const start = () => chrome.tabs.sendMessage(tab.id, { type: 'fs-start' });
  try { await start(); } catch {
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['i18n.js', 'content.js'] });
      await start();
    } catch (e) { console.warn('FormSaathi cannot run on this page:', e.message); }
  }
});

// If the tab that is talking closes or navigates away, switch the microphone off.
chrome.tabs.onRemoved.addListener((id) => { if (id === sessionTab) release(); });
chrome.tabs.onUpdated.addListener((id, info) => { if (id === sessionTab && info.status === 'loading') release(); });
