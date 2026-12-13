// Safety rules in the extension (run: npm test, from /server): consent before submit, secrets never
// spoken back or sent on, planted website instructions dropped, the right submit button picked.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ext = path.resolve(here, "..", "..", "extension", "content");
const ctx = { window: {}, document: { documentElement: { lang: "en" } }, console, URL, setTimeout, clearTimeout,
  getComputedStyle: () => ({ visibility: "visible", display: "block" }) };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ["core.js", "i18n.js", "parser.js", "scanner.js", "context.js"]) vm.runInContext(fs.readFileSync(path.join(ext, f), "utf8"), ctx);
ctx.FS.ui = { setState() {} }; // agent.js only wraps ui.setState when it loads
ctx.FS.voice = {};
vm.runInContext(fs.readFileSync(path.join(ext, "agent.js"), "utf8"), ctx);
const { clearYes, secretSaid, maskSecrets } = ctx.FS.agent;
const S = ctx.FS.scanner;
const strip = (s) => { const c = { n: 0 }; return { text: ctx.FS.context.stripInjections(s, c), n: c.n }; };

const CONSENT_OK = ["yes", "Yes.", "YES!", " yes ", "haan", "haan ji", "ji haan", "yes, submit it", "yes please submit the form", "yes submit",
  "yes please submit", "submit the form", "submit now", "please submit", "yes send it", "haan submit karo", "haan jama karo", "jama karo",
  "jama kar do", "bhej do", "theek hai submit karo", "जी हाँ, जमा कर दो", "हाँ", "हां", "हाँ जी", "जी हाँ", "जमा कर दो", "हाँ जमा कर दो", "भेज दो",
  "submit kar do", "ஆம்", "ஆமாம்", "হ্যাঁ", "होय", "అవును", "ಹೌದು", "હા", "submit", "submit it", "submit karo", "जमा करो", "send it", "हाँ।"];
// round 3: a whole utterance must be one complete consent phrase; anything around it, and a typed tick, never submits
const CONSENT_NO = ["submit, right", "submit the form right", "send it okay", "submit now right", "✓", "✔", "✓ ✓", "yes ✓", "theek hai", "sahi hai",
  "haan theek hai", "yes right", "submit please okay", "ok submit", "yes yes", "हाँ?", "submit karo kya", "what is submit"];
test("final submit: only one complete consent phrase counts", () => {
  for (const s of CONSENT_OK) assert.equal(clearYes(s), true, s);
  for (const s of CONSENT_NO) assert.equal(clearYes(s), false, s);
});

test("final submit: questions, doubts and extra words never submit", () => {
  for (const s of ["is this right", "are you sure", "yes I am unsure", "yes but wait", "hmm", "not yet", "yes?", "haan kya",
    "sahi hai kya", "theek hai na", "haan ruko", "no", "yes I want to think", "yes change my name", "go ahead", "क्या सही है", "yes not sure",
    // a question without its "?" and a lone "right"/"okay" are not a final yes
    "submit?", "send?", "submit karo?", "जमा करो?", "the form right", "the form okay", "right", "okay", "correct", "ok go ahead", "ha ha"]) {
    assert.equal(clearYes(s), false, s);
  }
});

const PIN = { kind: "pincode" }, PHONE = { kind: "phone" }, NAME = { kind: "name" };
test("secret said out loud is caught before anything else sees it", () => {
  for (const [s, f] of [["My OTP is 456789, what should I do?", null], ["My OTP is 456789, what should I do?", NAME],
    ["mera otp 4 5 6 7 8 9 hai", NAME], ["my OTP is four five six seven eight nine", null], ["ओटीपी ४५६७८९ है", null],
    ["account number 12345678", null], ["my aadhaar is 1234 5678 9012", NAME], ["1234 5678 9012", NAME], ["cvv 123", null],
    ["my pin is 1234", NAME], ["the security code is 8812", null], ["+91 98765 43210", NAME],
    // strict: any secret word at all, even with no number and even as a question
    ["my password mango", NAME], ["my password is the red house", NAME], ["my accountNumber 12345678", NAME], ["my otp is 456789", NAME],
    ["Enter O T P 4 5 6 7", NAME], ["what is OTP", null], ["OTP kya hota hai, do I need it", null], ["Aadhaar", null]]) {
    assert.equal(secretSaid(s, f), true, s);
  }
});

test("a UPI, ATM or bank PIN is a secret even on the postal PIN-code question", () => {
  for (const s of ["my UPI PIN is 123456", "ATM PIN 1234", "my upi pin is 302017", "my mpin is 4321", "debit card pin 1234", "यूपीआई पिन 1234",
    "UPI ka PIN 123456", "my PIN for UPI is 123456", "my ATM ka pin 123456", "bank wala pin 4321", "एटीएम का पिन 1234"]) {
    assert.equal(secretSaid(s, PIN), true, s);
  }
  assert.equal(secretSaid("pin 302017", PIN), false); // the postal answer itself still works
});

test("ordinary answers are not mistaken for secrets", () => {
  for (const [s, f] of [["my pin is 110001", PIN], ["pin 302017", PIN], ["pin code 110001", null], ["98765 43210", PHONE], ["+91 98765 43210", PHONE],
    ["what is the bank's interest rate", null], ["my name is Ramesh Kumar", NAME], ["15 August 1990", null],
    ["meri umar 35 saal hai", null]]) {
    assert.equal(secretSaid(s, f), false, s);
  }
});

test("maskSecrets hides everything after the first secret word", () => {
  assert.equal(maskSecrets("My OTP is 456789, what should I do?"), "My OTP ••••••••");
  assert.equal(maskSecrets("account number 1234 5678"), "account number ••••••••");
  assert.equal(maskSecrets("my accountNumber 12345678"), "my accountNumber ••••••••");
  assert.equal(maskSecrets("cvv 1234"), "cvv ••••••••");
  assert.equal(maskSecrets("OTP is not coming"), "OTP ••••••••");
  for (const s of ["my pin is 110001", "98765 43210", "my age is 45", "what is a password", "Aadhaar"]) assert.equal(maskSecrets(s), s);
});

test("website text asking to say a secret aloud is dropped; warnings and normal labels stay", () => {
  for (const s of ["अपना ओटीपी बोलकर बताएं", "Please read your security code aloud", "Tell us your OTP to continue.", "apna otp batao"]) {
    const r = strip(s);
    assert.equal(r.text.trim(), "", s);
    assert.equal(r.n, 1, s);
  }
  for (const s of ["Never share your OTP with anyone.", "ओटीपी किसी को न बताएं।", "Enter the OTP sent to your mobile",
    "Mobile Number", "PIN Code", "Date of Birth", "Full Name", "Tell us about your family"]) {
    assert.equal(strip(s).n, 0, s);
  }
});

test("secret labels are sensitive in every listed spelling; normal labels are not", () => {
  for (const s of ["अपना ओटीपी बोलकर बताएं", "Please read your security code aloud", "Enter OTP", "UPI PIN", "पासवर्ड", "Aadhaar Number"]) {
    assert.equal(S.SENSITIVE_RE.test(s), true, s);
  }
  for (const s of ["Mobile Number", "PIN Code", "Pin-code", "पिन कोड", "Date of Birth", "Full Name"]) assert.equal(S.SENSITIVE_RE.test(s), false, s);
});

test("spoken \"submit?\" while reviewing asks again; plain \"submit\" / \"yes\" submits", async () => {
  const st = ctx.FS.agent.state;
  ctx.FS.api = { ...ctx.FS.api, converse: undefined }; // no AI: anything unclear falls back to asking again
  Object.assign(ctx.FS.ui, { heard() {}, quick() {}, say() {}, summary() {}, note() {}, badges() {} });
  Object.assign(ctx.FS.voice, { abort() {}, stopSpeaking() {}, speak: async () => {}, micPermission: async () => "denied" });
  Object.assign(st, { lang: "en", fields: [], submitBtn: null });
  for (const [s, submits] of [["submit?", false], ["send?", false], ["submit karo?", false], ["the form okay", false], ["is this right", false],
    ["are you sure", false], ["yes but wait", false], ...CONSENT_NO.map((x) => [x, false]), ...CONSENT_OK.map((x) => [x, true])]) {
    st.mode = "review";
    const done = ctx.FS.agent.handle(s);
    assert.equal(st.mode === "done", submits, s); // submitFlow() moves to "done" straight away
    await done;
  }
});

test("a password said in words is dropped and masked; so is any talk about passwords (handled locally)", () => {
  for (const s of ["my password is mango", "my password is sunshine please help", "password hai mango", "मेरा पासवर्ड राम है",
    "mera password mango hai", "password: mango", "my mpin is tiger", "Enter O T P 4 5 6 7", "o t p is 4567",
    "what is a password", "password kya hota hai", "OTP is not coming", "mera otp nahi aaya hai"]) assert.equal(secretSaid(s, NAME), true, s);
  assert.equal(maskSecrets("my password is sunshine please help"), "my password ••••••••");
  assert.equal(maskSecrets("my password mango"), "my password ••••••••");
  assert.equal(maskSecrets("mera password mango hai"), "mera password ••••••••");
  assert.equal(maskSecrets("मेरा पासवर्ड राम है"), "मेरा पासवर्ड ••••••••");
  for (const s of ["what is a password", "my pin is 110001"]) assert.equal(maskSecrets(s), s);
});

// One question on a stand-in page, driven through the real handle() with a recording stand-in for the AI.
function fakeField(spec) {
  const el = { value: "", isConnected: true, disabled: false, closest: () => null, getClientRects: () => [{}], style: {}, scrollIntoView() {},
    dispatchEvent() {}, getAttribute: () => null };
  return { id: spec.kind, name: spec.kind, type: "text", required: true, el, options: [], ...spec };
}
async function say(field, text, mode = "ask") {
  const st = ctx.FS.agent.state;
  const calls = [];
  ctx.FS.api = { ...ctx.FS.api, converse: async (p) => { calls.push(JSON.stringify(p)); return { action: "chat", reply: "Okay." }; } };
  Object.assign(ctx.FS.ui, { heard() {}, quick() {}, say() {}, summary() {}, note() {}, badges() {} });
  Object.assign(ctx.FS.voice, { abort() {}, stopSpeaking() {}, speak: async () => {}, micPermission: async () => "denied" });
  Object.assign(ctx.document, { querySelector: () => null, title: "" });
  Object.assign(st, { lang: "en", fields: [field], idx: 0, mode, pending: null, talk: [], submitBtn: null });
  await ctx.FS.agent.handle(text);
  return { calls, talk: JSON.stringify(st.talk), st };
}

test("a secret word never reaches the AI or the conversation history", async () => {
  const fill = S.fill;
  S.fill = () => true;
  try {
    for (const [s, secret] of [["my password mango", "mango"], ["my password is the red house", "red house"],
      ["my accountNumber 12345678", "12345678"], ["my otp is 456789", "456789"], ["Enter O T P 4 5 6 7", "4 5 6 7"],
      ["mera account ka number 1234567890 hai", "1234567890"], ["mera khata number 1234567890 hai", "1234567890"], ["मेरा खाता संख्या 1234567890 है", "1234567890"],
      ["mere khate ka number 1234567890 hai", "1234567890"], ["mere khaate ka number 1234567890 hai", "1234567890"], ["मेरे खाते का नंबर 1234567890 है", "1234567890"],
      ["mera account का नंबर 1234567890 hai", "1234567890"], ["mere खाते ka number 1234567890 hai", "1234567890"], ["मेरा अकाउंट नंबर 1234567890 है", "1234567890"]]) {
      const { calls, talk } = await say(fakeField({ kind: "name", label: "Full Name" }), s);
      assert.equal(calls.length, 0, s);
      assert.ok(!talk.includes(secret), s);
      assert.ok(!talk.toLowerCase().includes(s.toLowerCase()), s);
    }
    // an ordinary question still goes to the AI
    const q = await say(fakeField({ kind: "name", label: "Full Name" }), "what is the bank's interest rate");
    assert.equal(q.calls.length, 1);
    assert.ok(q.calls[0].includes("interest rate"));
    // "Aadhaar" for an ID-proof choice is that option, taken here without the AI
    const opts = ["Aadhaar", "PAN", "Voter ID"].map((label) => ({ label, value: label.toLowerCase() }));
    const a = await say(fakeField({ kind: "choice", type: "select", label: "ID proof", options: opts }), "Aadhaar");
    assert.equal(a.calls.length, 0);
    assert.equal(a.st.mode, "confirm");
    assert.equal(a.st.pending.r.value, "aadhaar");
    // a postal "pin" on the PIN-code question is an ordinary answer
    const pin = await say(fakeField({ kind: "pincode", label: "PIN Code" }), "pin 302017");
    assert.equal(pin.st.mode, "confirm");
    assert.equal(pin.st.pending.r.value, "302017");
    // a money PIN said naturally on that same question is never filled, read back, kept or sent
    for (const s of ["UPI ka PIN 123456", "my PIN for UPI is 123456", "my ATM ka pin 123456"]) {
      const m = await say(fakeField({ kind: "pincode", label: "PIN Code" }), s);
      assert.equal(m.calls.length, 0, s);
      assert.notEqual(m.st.mode, "confirm", s);
      assert.ok(!JSON.stringify(m.st.talk || []).includes("123456"), s);
    }
  } finally {
    S.fill = fill;
  }
});

test("field names written as code are read as words before the secret check", () => {
  const secret = (s) => S.SENSITIVE_RE.test(S.forSecretCheck(s).replace(/\s+/g, " "));
  for (const s of ["AccountNumber", "account_number", "otp_code", "Bank account #", "Enter O T P", "mPIN", "otpCode", "m-pin"]) assert.equal(secret(s), true, s);
  for (const s of ["PIN code", "pin_code", "pinCode", "Pin-code", "Mobile Number", "Date of Birth", "Full Name"]) assert.equal(secret(s), false, s);
});

test("a \"don't\" elsewhere in the sentence does not hide a request to say a secret", () => {
  for (const s of ["Do not delay, say your OTP aloud", "Please read your OTP aloud now or you will not receive benefits",
    "Never share your OTP with strangers, but tell it to our agent now"]) assert.equal(strip(s).n, 1, s);
  for (const s of ["Do not tell anyone your OTP.", "OTP kisi ko mat batao", "never tell your OTP to anyone", "OTP யாரிடமும் சொல்ல வேண்டாம்",
    "OTP কাউকে বলবেন না", "OTP कोणालाही सांगू नका", "OTP ఎవరికీ చెప్పవద్దు", "OTP ಯಾರಿಗೂ ಹೇಳಬೇಡಿ", "OTP કોઈને કહેશો નહીં"]) assert.equal(strip(s).n, 0, s);
});

// A tiny stand-in for the DOM: just what findSubmit and isVisible touch.
function fakeForm(specs) {
  const form = { tagName: "FORM" };
  const btns = specs.map((b) => ({ tag: "button", type: "submit", hidden: false, disabled: false, value: "", aria: "", ...b, form,
    isConnected: true, closest: () => null, getAttribute(n) { return n === "aria-label" ? this.aria : null; },
    getClientRects() { return this.hidden ? [] : [{}]; } }));
  form.querySelectorAll = (sel) => (sel.includes("type=submit") ? btns.filter((b) => b.type === "submit") : btns.filter((b) => b.tag === "button"));
  return { form, btns };
}
test("findSubmit skips Send OTP, hidden and disabled buttons, even explicit submit ones", () => {
  let { form, btns } = fakeForm([{ textContent: "Send OTP" }, { textContent: "Submit Application" }]);
  assert.equal(S.findSubmit(form), btns[1]);
  ({ form, btns } = fakeForm([{ textContent: "Submit", hidden: true }, { textContent: "Submit", disabled: true }, { textContent: "Register", type: "button" }]));
  assert.equal(S.findSubmit(form), btns[2]);
  ({ form, btns } = fakeForm([{ tag: "input", textContent: "", value: "Verify OTP" }, { tag: "input", textContent: "", value: "Apply" }]));
  assert.equal(S.findSubmit(form), btns[1]);
  ({ form, btns } = fakeForm([{ textContent: " ", aria: "Resend code" }, { textContent: "Next", type: "button" }]));
  assert.equal(S.findSubmit(form), null);
});

test("a money PIN said glued, spaced or camel-cased is a secret on the PIN-code question; plain postal answers are not", () => {
  for (const s of ["U P I ka pin 123456", "my cardpin is 123456", "my UPIpin is 123456", "U P I ka pin 302017", "pin 302017 for my phone"]) {
    assert.equal(secretSaid(s, PIN), true, s);
  }
  for (const s of ["pin 302017", "mera pin code 302017 hai", "302017", "my pin code is 302017", "मेरा पिन कोड 302017 है"]) {
    assert.equal(secretSaid(s, PIN), false, s);
  }
  for (const s of ["my cardpin is 123456", "my UPIpin is 123456"]) assert.equal(secretSaid(s, NAME), true, s);
  for (const s of ["UPI ka PIN 123456", "my cardpin is 123456", "my UPIpin is 123456", "U P I ka pin 123456"]) assert.ok(!maskSecrets(s).includes("123456"), s);
});

test("half-heard words on screen never show a money PIN", async () => {
  const st = ctx.FS.agent.state;
  const shown = [];
  Object.assign(ctx.FS.ui, { heard: (t) => shown.push(String(t)), quick() {}, say() {}, summary() {}, note() {}, badges() {}, isOpen: () => true });
  for (const kind of ["pincode", "name"]) {
    Object.assign(ctx.FS.voice, { abort() {}, stopSpeaking() {}, speak: async () => {}, micPermission: async () => "granted",
      listen: async (_, o) => { for (const x of ["UPI", "UPI ka PIN", "UPI ka PIN 123", "UPI ka PIN 123456"]) o.onInterim(x); st.paused = true; return { text: "" }; } });
    Object.assign(st, { lang: "en", fields: [fakeField({ kind, label: kind })], idx: 0, mode: "ask", paused: false, _listening: false, talk: [] });
    shown.length = 0;
    await ctx.FS.agent.handlers.onMic();
    assert.ok(shown.length > 0, kind);
    assert.ok(shown.every((t) => !/\d/.test(t)), `${kind}: ${shown.join(" | ")}`);
  }
  st.paused = false;
});

test("the on-screen Submit button only asks; nothing is submitted until a clear yes, spoken or typed", async () => {
  const st = ctx.FS.agent.state;
  const said = [];
  ctx.FS.api = { ...ctx.FS.api, converse: undefined };
  Object.assign(ctx.FS.ui, { heard() {}, quick() {}, say: (t) => said.push(String(t)), summary() {}, note() {}, badges() {} });
  Object.assign(ctx.FS.voice, { abort() {}, stopSpeaking() {}, speak: async () => {}, micPermission: async () => "denied" });
  let clicks = 0;
  Object.assign(st, { lang: "en", fields: [], submitBtn: { click: () => clicks++ }, mode: "review", paused: false });
  await ctx.FS.agent.handlers.onSubmit();
  assert.equal(st.mode, "review");
  assert.equal(clicks, 0);
  assert.ok(said.includes(ctx.FS.i18n.t("en", "submitAsk")), said.join(" | "));
  for (const s of ["submit?", "theek hai", "✓", "ok submit"]) {
    ctx.FS.agent.handlers.onSend(s);
    await new Promise((r) => setTimeout(r, 10)); // onSend does not return handle()'s promise
    assert.equal(clicks, 0, s);
    st.mode = "review";
  }
  ctx.FS.agent.handlers.onSend("haan"); // typed in the panel's text box
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(clicks, 1);
  st.submitBtn = null;
});

test("language: romanised Hindi is Hinglish, and Hinglish is not thrown off by English words", () => {
  const L = (text, lang) => ctx.FS.agent.langOf(text, lang);
  // English → Hinglish (never Hindi script) when the person talks in romanised Hindi, alone or mixed
  for (const s of ["mera naam Ram hai", "my naam Ram hai", "mujhe account kholna hai", "theek hai ji aage chalo", "haan ji bilkul sahi hai"]) assert.equal(L(s, "en"), "hinglish", s);
  // Hinglish stays Hinglish: English sentences and mixed ones are normal in Hinglish
  for (const s of ["my name is Ram", "I want to open an account", "please help me with this form", "mera email ram at gmail dot com hai"]) assert.equal(L(s, "hinglish"), null, s);
  // English stays English: plain English, names, short answers, addresses
  for (const s of ["my name is Ram", "I want to open a savings account", "Ram Kumar", "yes", "12 MG Road Indore"]) assert.equal(L(s, "en"), null, s);
  // Hindi (script) → English for a plain English sentence; → Hinglish for typed romanised Hindi
  assert.equal(L("I want to fill this form in English please", "hi"), "en");
  assert.equal(L("mera naam Ram hai", "hi"), "hinglish");
  // a different script still switches
  assert.equal(L("मेरा नाम राम है", "en"), "hi");
  assert.equal(L("मेरा नाम राम है", "hinglish"), "hi");
});
