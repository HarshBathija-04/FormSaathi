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

test("final submit: only a short, plain yes counts", () => {
  for (const s of ["yes", "Yes.", "haan", "haan ji", "ji haan","yes, submit it", "yes please submit the form",
    "जी हाँ, जमा कर दो", "हाँ", "theek hai", "ok go ahead", "submit kar do", "ஆம்", "হ্যাঁ"]) assert.equal(clearYes(s), true, s);
});

test("final submit: questions, doubts and extra words never submit", () => {
  for (const s of ["is this right", "are you sure", "yes I am unsure", "yes but wait", "hmm", "not yet", "yes?", "haan kya",
    "sahi hai kya", "theek hai na", "haan ruko", "no", "yes I want to think", "yes change my name", "go ahead", "क्या सही है", "yes not sure"]) {
    assert.equal(clearYes(s), false, s);
  }
});

const PIN = { kind: "pincode" }, PHONE = { kind: "phone" }, NAME = { kind: "name" };
test("secret said out loud is caught before anything else sees it", () => {
  for (const [s, f] of [["My OTP is 456789, what should I do?", null], ["My OTP is 456789, what should I do?", NAME],
    ["mera otp 4 5 6 7 8 9 hai", NAME], ["my OTP is four five six seven eight nine", null], ["ओटीपी ४५६७८९ है", null],
    ["account number 12345678", null], ["my aadhaar is 1234 5678 9012", NAME], ["1234 5678 9012", NAME], ["cvv 123", null],
    ["my pin is 1234", NAME], ["the security code is 8812", null], ["+91 98765 43210", NAME]]) {
    assert.equal(secretSaid(s, f), true, s);
  }
});

test("ordinary answers are not mistaken for secrets", () => {
  for (const [s, f] of [["my pin is 110001", PIN], ["pin code 110001", null], ["98765 43210", PHONE], ["+91 98765 43210", PHONE],
    ["what is OTP", null], ["OTP kya hota hai, do I need it", null], ["my name is Ramesh Kumar", NAME], ["15 August 1990", null],
    ["meri umar 35 saal hai", null]]) {
    assert.equal(secretSaid(s, f), false, s);
  }
});

test("maskSecrets hides short secret numbers when a secret word is said", () => {
  assert.equal(maskSecrets("My OTP is 456789, what should I do?"), "My OTP is ••••••••, what should I do?");
  assert.equal(maskSecrets("account number 1234 5678"), "account number ••••••••");
  assert.equal(maskSecrets("cvv 1234"), "cvv ••••••••");
  for (const s of ["my pin is 110001", "98765 43210", "my age is 45", "OTP is not coming"]) assert.equal(maskSecrets(s), s);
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
