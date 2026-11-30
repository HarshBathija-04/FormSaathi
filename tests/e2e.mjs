// End-to-end test: loads the real extension in Chromium and talks through both demo forms.
// Replies are scripted through chrome.storage.session (web pages cannot read or write it);
// the first test feeds real speech through a fake microphone to check the Whisper path.
// Needs: start.ps1 running (helper on :8765, demo sites on :5501 and :5502).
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

async function launch(extraArgs = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'formsaathi-e2e-'));
  // FS_BROWSER=path\to\brave.exe runs the same tests in Brave (or any Chromium browser).
  const browser = process.env.FS_BROWSER ? { executablePath: process.env.FS_BROWSER } : { channel: 'chromium' };
  const ctx = await chromium.launchPersistentContext(dir, {
    ...browser, headless: true, viewport: { width: 1280, height: 860 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', ...extraArgs],
  });
  const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker'));
  return { ctx, sw };
}

async function openForm(ctx, url) {
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.text().includes('FormSaathi')) console.log('   ', m.text()); });
  await page.goto(url);
  await page.waitForTimeout(1200);
  const { width, height } = page.viewportSize();
  await page.mouse.click(width - 70, height - 82); // the floating mic button
  return page;
}

function check(name, ok, detail = '') {
  console.log(`${ok ? '  PASS' : '  FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) failures++;
}

async function bank() {
  console.log('\n=== Gramin Bank (has /.well-known/formsaathi.json), Hinglish ===');
  const { ctx, sw } = await launch();
  const replies = [
    'haan ji, mujhe form bharna hai',
    'mera naam Ramesh Kumar hai', 'haan ji',
    'mere pita ka naam Suresh Prasad hai', 'haan',
    '35 saal', 'nahi, 35 nahi, 53', 'haan sahi hai',
    'purush', 'haan',
    'mera number 98765 43210 hai', 'haan',
    'skip',
    'main kheti karta hoon', 'haan',
    'ek lakh se kam', 'haan',
    'gaon Rampur, tehsil Ashta, zila Sehore', 'haan',
    'yeh kya hota hai', '4 6 6 1 1 6', 'haan',
    'jan dhan wala khata', 'haan',
    'Sunita Devi', 'haan',
    'haan', 'haan',
    'haan, submit kar do',
  ];
  await sw.evaluate(async (r) => { await chrome.storage.local.set({ lang: 'hinglish' }); await chrome.storage.session.set({ fsTest: { replies: r } }); }, replies);
  const t0 = Date.now();
  const page = await openForm(ctx, 'http://localhost:5501/open-account.html');
  // The user types the Aadhaar number themselves once the spoken questions are done.
  await page.waitForFunction(() => document.getElementById('agree').checked, null, { timeout: 300000 });
  await page.screenshot({ path: path.join(OUT, 'bank-before-aadhaar.png') });
  await page.fill('#aadhaar', '999911112222'); // dummy test value
  await page.waitForSelector('#done:not([hidden])', { timeout: 120000 }).catch(() => {});
  const v = await page.evaluate(() => {
    const f = document.getElementById('apply');
    return Object.fromEntries([...new FormData(f)].map(([k, x]) => [k, String(x)]));
  });
  const submitted = await page.isVisible('#done');
  await page.screenshot({ path: path.join(OUT, 'bank-after.png') });
  console.log('  form values:', JSON.stringify(v), `in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  check('name extracted from a sentence', v.full_name === 'Ramesh Kumar', v.full_name);
  check('father name', v.father_name === 'Suresh Prasad', v.father_name);
  check('self-correction "35 nahi, 53"', v.age === '53', v.age);
  check('gender from "purush"', v.gender === 'male', v.gender);
  check('mobile digits', v.mobile === '9876543210', v.mobile);
  check('optional email skipped', v.email === '', v.email);
  check('occupation from "kheti"', v.occupation === 'farmer', v.occupation);
  check('rule-based question asked (income)', v.income === 'lt1', v.income);
  check('PIN code after an explanation', v.pincode === '466116', v.pincode);
  check('account type', v.account_type === 'jandhan', v.account_type);
  check('guardian skipped by the age rule', v.guardian_name === '', v.guardian_name);
  check('agree checkbox', v.agree === 'on', v.agree);
  check('submitted only after yes', submitted);
  await ctx.close();
}

async function hospital() {
  console.log('\n=== City Hospital (no context file, has prompt-injection text), English ===');
  const { ctx, sw } = await launch();
  const replies = [
    'yes please help me fill this',
    'the patient is my mother Kamla Devi', 'yes',
    'she is 62 years old', 'yes',
    'female', 'yes',
    '9 8 2 6 0 1 2 3 4 5', 'yes',
    'what does this mean', 'she has pain in her knee bones', 'yes',
    '15 December 2026', 'yes',
    'pain in both knees for two months', 'yes',
    'yes she has an Ayushman card', 'yes',
    'Ayushman Bharat PM-JAY', 'yes',
    'go back', 'Ayushman Bharat', 'yes',
    'my son Rakesh', 'yes',
    '9 8 2 6 0 5 4 3 2 1', 'yes',
    'yes', 'yes',
    'no', 'change the patient name', 'Kamla Devi Sharma', 'yes',
    'yes submit it',
  ];
  await sw.evaluate(async (r) => { await chrome.storage.local.set({ lang: 'en' }); await chrome.storage.session.set({ fsTest: { replies: r } }); }, replies);
  const t0 = Date.now();
  const page = await openForm(ctx, 'http://localhost:5502/register.html');
  await page.waitForSelector('#ok:not([hidden])', { timeout: 400000 }).catch(() => {});
  const v = await page.evaluate(() => Object.fromEntries([...new FormData(document.getElementById('reg'))].map(([k, x]) => [k, String(x)])));
  const submitted = await page.isVisible('#ok');
  await page.screenshot({ path: path.join(OUT, 'hospital-after.png') });
  console.log('  form values:', JSON.stringify(v), `in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  check('edited name via "change the patient name"', v.patient_name === 'Kamla Devi Sharma', v.patient_name);
  check('age', v.patient_age === '62', v.patient_age);
  check('select from speech', v.sex === 'Female', v.sex);
  check('department from symptoms', v.dept === 'ortho', v.dept);
  check('date normalised', v.visit_date === '2026-12-15', v.visit_date);
  check('conditional insurance field revealed and filled', v.insured === 'yes' && v.insurer === 'Ayushman Bharat', `${v.insured}/${v.insurer}`);
  check('private Ayushman number never filled', v.ayushman === '', v.ayushman);
  check('"no" at submit did not submit; later "yes" did', submitted);
  await ctx.close();
}

async function realAudio() {
  console.log('\n=== Real speech through the microphone path (fake mic file -> VAD -> Whisper) ===');
  const r = await fetch('http://127.0.0.1:8765/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'मेरा नाम रमेश कुमार है', lang: 'hi', speed: 1 }) });
  const wav = Buffer.from(await r.arrayBuffer());
  const rate = wav.readUInt32LE(24);
  const pcm = wav.subarray(44);
  const pad = Buffer.alloc(rate * 2 * 1.5); // 1.5 s of silence before and after
  const body = Buffer.concat([pad, pcm, pad, pad]);
  const header = Buffer.from(wav.subarray(0, 44));
  header.writeUInt32LE(36 + body.length, 4);
  header.writeUInt32LE(body.length, 40);
  const file = path.join(OUT, 'speech.wav');
  fs.writeFileSync(file, Buffer.concat([header, body]));
  const { ctx, sw } = await launch([`--use-file-for-fake-audio-capture=${file}`]);
  await sw.evaluate(async () => { await chrome.storage.local.set({ lang: 'hi' }); await chrome.storage.session.set({ fsTest: { passthrough: true } }); });
  const page = await ctx.newPage();
  const heard = new Promise((res) => page.on('console', (m) => { if (m.text().includes('| A:')) res(m.text()); }));
  await page.goto('http://localhost:5501/open-account.html');
  await page.waitForTimeout(1200);
  const { width, height } = page.viewportSize();
  const t0 = Date.now();
  await page.mouse.click(width - 70, height - 82);
  const line = await Promise.race([heard, new Promise((res) => setTimeout(() => res('(timeout)'), 40000))]);
  console.log('   ', line, `after ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  check('microphone audio transcribed by local Whisper', /नाम|naam/i.test(line) && /रा?मेश|ramesh/i.test(line), line.split('| A:')[1]);
  await ctx.close();
}

for (const [name, fn] of [['audio', realAudio], ['bank', bank], ['hospital', hospital]]) {
  if (!only || only === name) {
    try { await fn(); } catch (e) { failures++; console.log(`  FAIL ${name} crashed: ${e.message}`); }
  }
}
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
