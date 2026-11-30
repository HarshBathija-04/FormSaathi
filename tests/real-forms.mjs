// Real-website test: loads the extension and talks through public forms on the internet.
// Unlike e2e.mjs the questions are not known in advance, so a small responder answers whatever
// FormSaathi says (live mode in background.js). Nothing is submitted: the answer to "Shall I submit?" is "no".
// Needs the helper on :8765 with GROQ_API_KEY. FS_BROWSER=path\to\brave.exe runs it in Brave.
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HERE = import.meta.dirname;
const EXT = path.resolve(HERE, '../extension');
const OUT = path.join(HERE, 'output');
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv[2];
let failures = 0;

function check(name, ok, detail = '') {
  console.log(`${ok ? '  PASS' : '  FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) failures++;
}

// One person's answers, picked by what the question mentions. First match wins.
function answerer(purpose, extra = []) {
  const asked = new Set();
  let prev = '';
  const rules = [
    ...extra,
    [/shall we start/i, 'yes please'],
    [/submit the form/i, 'no'],
    [/what to change|tell me what to change/i, 'stop'],
    [/is that right\?/i, 'yes'],
    [/what is this form for/i, purpose],
    [/bacon|onion/i, 'no'],
    [/cheese|mushroom/i, 'yes'],
    [/yes or no|yes\/no/i, 'yes'],
    [/first name/i, 'Ramesh'],
    [/last name|surname/i, 'Kumar'],
    [/password/i, 'skip'],
    [/phone|mobile|telephone/i, '9 8 7 6 5 4 3 2 1 0'],
    [/e-?mail/i, 'ramesh dot kumar at gmail dot com'],
    [/name/i, 'Ramesh Kumar'],
    [/size/i, 'medium'],
    [/topping/i, 'extra cheese and mushroom'],
    [/instruction|comment|message/i, 'please ring the bell twice'],
    [/time|when would/i, 'seven thirty in the evening'],
    [/gender|sex/i, 'male'],
    [/birth/i, '5 March 1990'],
    [/date/i, '15 December 2026'],
    [/address/i, '12 MG Road, Indore'],
    [/hobb/i, 'reading and music'],
    [/subject/i, 'Maths'],
    [/state/i, 'Rajasthan'],
    [/city/i, 'Jaipur'],
    [/colou?r|file|upload|picture|photo/i, 'skip'],
    [/dropdown|select|choose one/i, 'two'],
    [/check/i, 'yes'],
    [/text/i, 'hello from FormSaathi'],
  ];
  const pick = (said) => {
    for (const [re, a] of rules) {
      if (!re.test(said)) continue;
      if (typeof a === 'function') { const r = a(said, asked); if (r) return r; continue; }
      return a;
    }
    return 'skip';
  };
  return (said) => {
    said = said.normalize('NFKC').replace(/[‐-―]/g, '-'); // sites write "e‑mail" with a non-breaking hyphen
    // After "say it again" or an explanation, answer the question that was being asked.
    if (/could not hear|say it again|this is asked because|this asks for/i.test(said)) said = `${said} ${prev}`;
    else prev = said;
    return pick(said);
  };
}

async function talk(url, { purpose, extra, done }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'formsaathi-real-'));
  const browser = process.env.FS_BROWSER ? { executablePath: process.env.FS_BROWSER } : { channel: 'chromium' };
  const ctx = await chromium.launchPersistentContext(dir, {
    ...browser, headless: true, viewport: { width: 1280, height: 860 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  });
  const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker'));
  await sw.evaluate(async () => { await chrome.storage.local.set({ lang: 'en' }); await chrome.storage.session.set({ fsTest: { live: true } }); });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.text().includes('FormSaathi')) console.log('   ', m.text().replace('[FormSaathi test] ', '')); });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(2500);
  const { width, height } = page.viewportSize();
  await page.mouse.click(width - 70, height - 82);

  const answer = answerer(purpose, extra);
  const t0 = Date.now();
  let n = 0, last = '';
  while (Date.now() - t0 < 420000) {
    const ask = await sw.evaluate(async () => (await chrome.storage.session.get('fsAsk')).fsAsk);
    if (ask && ask.n !== n) {
      n = ask.n;
      const reply = answer(ask.said);
      await sw.evaluate(async (r) => chrome.storage.session.set({ fsReply: r }), { n, text: reply });
      last = ask.said;
      if (reply === 'stop') break;
    }
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(1500);
  const values = await page.evaluate(() => {
    const out = {};
    for (const el of document.querySelectorAll('input, select, textarea')) {
      const k = el.name || el.id;
      if (!k || el.type === 'hidden' || el.type === 'submit') continue;
      if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked) out[k] = out[k] ? `${out[k]},${el.value}` : el.value; continue; }
      if (el.value) out[k] = el.value;
    }
    return out;
  });
  const shot = path.join(OUT, `real-${new URL(url).hostname}.png`);
  await page.screenshot({ path: shot, fullPage: true });
  console.log(`  form values: ${JSON.stringify(values)} in ${((Date.now() - t0) / 1000).toFixed(0)}s, ${n} replies, last said: "${last}"`);
  const stillHere = page.url() === url;
  await ctx.close();
  done(values, stillHere);
}

const FORMS = {
  httpbin: ['https://httpbin.org/forms/post', {
    purpose: 'to order a pizza',
    // Ask why once, on the telephone question, to exercise the ScrapingDog path.
    extra: [[/telephone|phone/i, (s, asked) => (asked.has('why') ? null : (asked.add('why'), 'why do you need my phone number?'))]],
    done: (v, stay) => {
      check('name', v.custname === 'Ramesh Kumar', v.custname);
      check('telephone digits', (v.custtel || '').replace(/\D/g, '') === '9876543210', v.custtel);
      check('email from "at ... dot com"', v.custemail === 'ramesh.kumar@gmail.com', v.custemail);
      check('pizza size radio', v.size === 'medium', v.size);
      check('toppings checkboxes', /cheese/.test(v.topping || '') && /mushroom/.test(v.topping || ''), v.topping);
      check('delivery time', v.delivery === '19:30', v.delivery);
      check('instructions textarea', /bell/i.test(v.comments || ''), v.comments);
      check('not submitted', stay);
    },
  }],
  selenium: ['https://www.selenium.dev/selenium/web/web-form.html', {
    purpose: 'it is a practice form for testing',
    done: (v, stay) => {
      check('text input', /hello/i.test(v['my-text'] || ''), v['my-text']);
      check('password never filled by voice', !v['my-password'], v['my-password']);
      check('textarea', !!v['my-textarea'], v['my-textarea']);
      check('select', v['my-select'] === '2', v['my-select']);
      check('date', !!v['my-date'], v['my-date']);
      check('not submitted', stay);
    },
  }],
  demoqa: ['https://demoqa.com/automation-practice-form', {
    purpose: 'student registration',
    done: (v, stay) => {
      check('first name', v.firstName === 'Ramesh', v.firstName);
      check('last name', v.lastName === 'Kumar', v.lastName);
      check('email', v.userEmail === 'ramesh.kumar@gmail.com', v.userEmail);
      check('gender radio', v.gender === 'Male', v.gender);
      check('mobile', v.userNumber === '9876543210', v.userNumber);
      check('address', /MG Road/i.test(v.currentAddress || ''), v.currentAddress);
      check('not submitted', stay);
    },
  }],
};

for (const [name, [url, spec]] of Object.entries(FORMS)) {
  if (only && only !== name) continue;
  console.log(`\n=== ${url} ===`);
  try { await talk(url, spec); } catch (e) { failures++; console.log(`  FAIL ${name} crashed: ${e.message}`); }
}
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
