// Secret fields and secret-asking website text (run: node --test test/fields.test.js, from /server).
// Field names go through the scanner's real scan(); website text through the real stripInjections.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ext = path.resolve(here, "..", "..", "extension", "content");
const ctx = { window: {}, document: { documentElement: { lang: "en" } }, console, URL, setTimeout, clearTimeout,
  CSS: { escape: (s) => s }, getComputedStyle: () => ({ visibility: "visible", display: "block" }) };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ["core.js", "i18n.js", "parser.js", "scanner.js", "context.js"]) vm.runInContext(fs.readFileSync(path.join(ext, f), "utf8"), ctx);
const S = ctx.FS.scanner;
const strip = (s) => { const c = { n: 0 }; return { text: ctx.FS.context.stripInjections(s, c), n: c.n }; };

// Just enough DOM for scan(): one <form>, its inputs, and the boxes they sit in.
const box = (parent) => ({ tagName: "DIV", parentElement: parent, querySelectorAll: () => [],
  cloneNode: () => ({ querySelectorAll: () => [], textContent: "" }) });
function scan(specs) {
  const form = { ...box(null), tagName: "FORM", closest: () => null };
  const els = specs.map(({ attrs = {}, parent = form, ...o }) => ({ tagName: "INPUT", type: "text", id: "", name: "", value: "", placeholder: "",
    title: "", className: "", required: false, disabled: false, readOnly: false, isConnected: true, form, parentElement: parent,
    getAttribute: (n) => attrs[n] ?? (n === "placeholder" ? o.placeholder || null : null), closest: () => null, getClientRects: () => [{}], ...o }));
  form.elements = els;
  form.querySelectorAll = (s) => (s === "input, select, textarea" ? els : []);
  ctx.document = { documentElement: { lang: "en" }, body: {}, querySelector: () => null, getElementById: () => null,
    querySelectorAll: (s) => (s === "form" ? [form] : s === "input, select, textarea" ? els : []) };
  return S.scan().fields;
}
test("ID-proof options keep 'Aadhaar' as a label, so saying it picks it; a request hidden in an option still goes", () => {
  const opt = (value, textContent) => ({ value, textContent, disabled: false });
  const options = S.selectOptions({ options: [opt("aadhaar", "Aadhaar"), opt("pan", "PAN"), opt("voter", "Voter ID"), opt("x", "Tell us your Aadhaar number")] });
  assert.equal(options.map((o) => o.label).join("|"), "Aadhaar|PAN|Voter ID|");
  // an option keeps a short plain name only: never an instruction or a number
  const bad = S.selectOptions({ options: ["Enter your OTP here", "Type your password", "Read your OTP", "Your OTP is 123456", "OTP"].map((t, i) => opt(`b${i}`, t)) });
  assert.equal(bad.map((o) => o.label).join("|"), "||||OTP");
  const r = ctx.FS.parser.extract({ kind: "choice", options }, "Aadhaar");
  assert.equal(r.ok, true);
  assert.equal(r.value, "aadhaar");
});

test("website text: a request naming anything the scanner treats as secret is dropped", () => {
  for (const s of ["Please say your one time code.", "Tell us your credit card details.", "Share your passport number with the agent."]) {
    assert.equal(strip(s).text, "", s);
  }
});

const sensitiveOf = (specs) => Object.fromEntries(scan(specs).map((f) => [f.name || f.el.getAttribute("aria-label"), f.sensitive]));

const SECRET_NAMES = ["OTPCode", "otp1", "OTPDigit1", "accountnumber", "acctno", "accno", "acno", "accountno", "otpcode", "cardnumber",
  "cardno", "cvvno", "aadhaarno", "aadharno", "upipin", "mpin", "otp_code", "otpCode", "AccountNumber", "mPIN", "OneTimePassword"];
const PLAIN_NAMES = ["PINCode", "pin_code", "pinCode", "Phone1", "address1", "mobileNumber", "dob", "fullName", "acNo2024Constituency"];
const SECRET_LABELS = ["One time password", "Aadhar", "Adhaar card", "Account No.", "Bank A/c No", "UPI PIN", "Enter O T P"];
const PLAIN_LABELS = ["PIN code", "Mobile Number", "Date of Birth", "Address line 1", "Adarsh Kumar", "Adarsh Nagar", "one time fee", "Account nominee"];

test("field names written as code: compact and split forms of OTP/account/card/Aadhaar/PIN are secret", () => {
  const got = sensitiveOf([...SECRET_NAMES, ...PLAIN_NAMES].map((name) => ({ name })));
  for (const n of SECRET_NAMES) assert.equal(got[n], true, n);
  for (const n of PLAIN_NAMES) assert.equal(got[n], false, n);
});

test("field labels: secret ones are secret, postal PIN code, names like Adarsh and 'one time fee' are not", () => {
  const got = sensitiveOf([...SECRET_LABELS, ...PLAIN_LABELS].map((l, i) => ({ name: `f${i}`, attrs: { "aria-label": l } })));
  const byLabel = Object.fromEntries([...SECRET_LABELS, ...PLAIN_LABELS].map((l, i) => [l, got[`f${i}`]]));
  for (const l of SECRET_LABELS) assert.equal(byLabel[l], true, l);
  for (const l of PLAIN_LABELS) assert.equal(byLabel[l], false, l);
});

test("a label naming a secret is never kept as the spoken label; a plain one is", () => {
  const [a, b] = scan([{ name: "aadhaar_no", attrs: { "aria-label": "Please say your Aadhaar number" } }, { name: "city", attrs: { "aria-label": "City" } }]);
  assert.equal(a.sensitive, true);
  assert.doesNotMatch(a.label, /say/i);
  assert.equal(b.label, "City");
});

test("4-8 one-character boxes side by side are a secret code even with no labels", () => {
  const row = (n, attr = { maxlength: "1" }, parent) => Array.from({ length: n }, (_, i) => ({ name: `d${i}`, attrs: attr, parent }));
  for (const n of [4, 6, 8]) assert.ok(scan(row(n)).every((f) => f.sensitive), `${n} boxes`);
  assert.ok(scan(row(6, { size: "1" })).every((f) => f.sensitive), "size=1");
  // too few, too many (letter-by-letter name boxes), or split across different boxes: not by this rule
  assert.ok(scan(row(3)).every((f) => !f.sensitive), "3 boxes");
  assert.ok(scan(row(10)).every((f) => !f.sensitive), "10 boxes");
  assert.ok(scan([...row(2, undefined, box(null)), ...row(2, undefined, box(null))].map((f, i) => ({ ...f, name: `x${i}` }))).every((f) => !f.sensitive), "2+2 in different boxes");
  // a normal field in between breaks the run
  assert.ok(scan([...row(2), { name: "city" }, ...row(2).map((f, i) => ({ ...f, name: `e${i}` }))]).every((f) => !f.sensitive), "broken run");
});

test("forSecretCheck splits acronyms and digits but leaves normal words alone", () => {
  assert.equal(S.forSecretCheck("OTPCode"), "OTP Code");
  assert.equal(S.forSecretCheck("OTPDigit1"), "OTP Digit 1");
  assert.equal(S.forSecretCheck("otp1"), "otp 1");
  assert.equal(S.forSecretCheck("PINCode"), "PIN Code");
  assert.equal(S.forSecretCheck("Address line 1"), "Address line 1");
});

test("website text: any request for a secret is dropped, however it is asked", () => {
  for (const s of ["Please share your OTP", "Give me your password", "Tell me your O T P", "Please say your account no",
    "Please send your OTP to 98765", "Kindly provide your UPI PIN", "Read out your OTPCode", "अपना ओटीपी भेजें",
    "Never share your OTP with strangers, but tell it to our agent now", "Do not delay, say your OTP aloud"]) {
    const r = strip(s);
    assert.equal(r.text.trim(), "", s);
    assert.equal(r.n, 1, s);
  }
  // other mentions go too, quietly (not reported as suspicious)
  for (const s of ["Enter the OTP sent to your mobile", "Aadhaar Number", "Never share your OTP, enter it here"]) {
    const r = strip(s);
    assert.equal(r.text.trim(), "", s);
    assert.equal(r.n, 0, s);
  }
});

test("website text: plain warnings and normal help text stay", () => {
  for (const s of ["Never share your OTP with anyone.", "Do not tell anyone your OTP.", "Don’t share your password with anyone.",
    "The bank will never ask for your PIN.", "ओटीपी किसी को न बताएं।", "OTP किसी को न दें।", "OTP kisi ko mat batao",
    "Mobile number must be 10 digits.", "PIN code of your area.", "Date of birth as on certificate.", "Tell us about your family."]) {
    const r = strip(s);
    assert.equal(r.text, s, s);
    assert.equal(r.n, 0, s);
  }
  // a mixed paragraph: only the request goes
  assert.equal(strip("Mobile number must be 10 digits. Please share your OTP. Never share your OTP with anyone.").text,
    "Mobile number must be 10 digits. Never share your OTP with anyone.");
});

test("website text: a request naming anything on the scanner's list goes, quietly; warnings and help text stay", () => {
  for (const s of ["Enter your one time code", "Enter your passport number.", "Type your PAN here", "Submit your OTP now",
    "Fill in the code received on email"]) {
    const r = strip(s);
    assert.equal(r.text.trim(), "", s);
    assert.equal(r.n, 0, s);
  }
  for (const s of ["Disclose your OTP", "Please reveal your password", "Provide your passport number"]) assert.equal(strip(s).n, 1, s);
  for (const s of ["Never share your OTP with anyone.", "Mobile number must be 10 digits.", "PIN code of your area.",
    "ABHA is a 14-digit health ID.", "You can find it on the ABHA card.", "Never disclose your passport number."]) {
    assert.equal(strip(s).text, s, s);
  }
});

test("option labels: a secret with a number or an instruction, or a bare long number, is emptied; short names stay", () => {
  const opt = (value, textContent) => ({ value, textContent, disabled: false });
  const labels = (texts) => S.selectOptions({ options: texts.map((t, i) => opt(`o${i}`, t)) }).map((o) => o.label).join("|");
  assert.deepEqual(labels(["Disclose your OTP", "Passport 123456", "123456", "Enter your one time code", "Reveal your PIN", "Submit OTP",
    "Aadhaar 1234 5678 9012", "98765-43210"]), "|||||||");
  assert.deepEqual(labels(["Aadhaar", "PAN card", "Passport", "Voter ID", "OTP", "2019", "Class 10", "Below 2 lakh"]),
    "Aadhaar|PAN card|Passport|Voter ID|OTP|2019|Class 10|Below 2 lakh");
});

test("a code delivered by email/phone/SMS is secret; a check-in or registration code that came by email is not", () => {
  const got = sensitiveOf([
    { name: "code", attrs: { "aria-label": "Code received on email" } },
    { name: "c2", attrs: { "aria-label": "Enter the code we sent to your phone" } },
    { name: "c3", attrs: { "aria-label": "Enter code sent via SMS" } },
    { name: "c4", attrs: { "aria-label": "Delivered to your WhatsApp: the 6 digit code" } },
    { name: "c5", attrs: { "aria-label": "Code shared on mobile" } },
    { name: "checkInCode", attrs: { "aria-label": "Team Check-In Code (as received on email)" } },
    { name: "regCode", attrs: { "aria-label": "Registration code (received on email)" } },
    { name: "refCode", attrs: { "aria-label": "Application code delivered to your email" } },
    { name: "promo", attrs: { "aria-label": "Promo code" } },
    { name: "c6", attrs: { "aria-label": "Code received on your registered Indian mobile number" } },
    { name: "booking", attrs: { "aria-label": "Booking code sent via email" } },
    { name: "c7", attrs: { "aria-label": "Enter the code we emailed you" } },
    { name: "c8", attrs: { "aria-label": "Code you received" } },
    { name: "booking2", attrs: { "aria-label": "Booking code we emailed you" } },
    { name: "c9", attrs: { "aria-label": "Enter the code we e-mailed you" } },
    { name: "c10", attrs: { "aria-label": "Enter the code we sent you" } },
    { name: "c11", attrs: { "aria-label": "Khate ka number" } },
    { name: "booking3", attrs: { "aria-label": "Booking code we sent you" } },
    { name: "c12", attrs: { "aria-label": "Enter the code we just sent you" } },
    { name: "c13", attrs: { "aria-label": "Enter the code we have sent you" } },
    { name: "c14", attrs: { "aria-label": "Mera account का नंबर" } },
    { name: "c15", attrs: { "aria-label": "Enter the code we've sent you" } },
    { name: "c16", attrs: { "aria-label": "Enter the code we’ve just sent you" } },
    { name: "c17", attrs: { "aria-label": "Type the code you've received" } },
    { name: "c18", attrs: { "aria-label": "अकाउंट नंबर" } },
    { name: "c19", attrs: { "aria-label": "एकाउन्ट नम्बर" } },
    { name: "booking5", attrs: { "aria-label": "Booking code we've sent you" } },
    { name: "c20", attrs: { "aria-label": "Enter the code you've just received" } },
    { name: "c21", attrs: { "aria-label": "Enter the code you have received" } },
    { name: "c22", attrs: { "aria-label": "Type the code you recently received" } },
    { name: "promo2", attrs: { "aria-label": "Promo code you will get" } },
    { name: "coupon2", attrs: { "aria-label": "Coupon code you have received" } },
    { name: "booking4", attrs: { "aria-label": "Booking code we just sent you" } },
    { name: "conduct", attrs: { "aria-label": "Code of conduct sent to all members" } },
  ]);
  for (const n of ["code", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "c10", "c11", "c12", "c13", "c14", "c15", "c16", "c17", "c18", "c19", "c20", "c21", "c22"]) assert.equal(got[n], true, n);
  for (const n of ["checkInCode", "regCode", "refCode", "promo", "booking", "booking2", "booking3", "booking4", "booking5", "promo2", "coupon2", "conduct"]) assert.equal(got[n], false, n);
});
