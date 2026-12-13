// Checks for the phone/kiosk app (mobile/): its secret-field rule stays in step with the extension's.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const regexIn = (src) => {
  const m = src.match(/const SENSITIVE_RE = \/(.+)\/i;/);
  assert.ok(m, "SENSITIVE_RE not found");
  return m[1];
};

test("mobile: the app's secret rule is the extension's, plus Hindi words", () => {
  const app = regexIn(read("mobile/app.js")), ext = regexIn(read("extension/content/scanner.js"));
  assert.ok(app === ext || app.startsWith(ext + "|"), "mobile/app.js SENSITIVE_RE must start with extension/content/scanner.js SENSITIVE_RE");
  const SEC = new RegExp(app, "i");
  for (const l of ["Account Number", "a/c no", "A/C Number", "Enter the verification code", "CVC", "CVV", "Card number", "आधार संख्या",
    "ओटीपी", "पासवर्ड", "OTP", "UPI PIN", "Passport no", "PAN"]) assert.ok(SEC.test(l), l);
  for (const l of ["Full name", "PIN code", "Mobile number", "Address", "Nominee name", "Declaration"]) assert.ok(!SEC.test(l), l);
});

test("mobile: app.js and the inline scripts of the result and verify pages parse", () => {
  new vm.Script(read("mobile/app.js"));
  for (const f of ["mobile/done.html", "mobile/verify.html"]) {
    const scripts = [...read(f).matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.ok(scripts.length, f);
    scripts.forEach((s) => new vm.Script(`(async () => {${s}\n})`, { filename: f }));
  }
});
