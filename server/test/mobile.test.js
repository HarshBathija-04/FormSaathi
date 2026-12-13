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

test("mobile: the app's secret rule is exactly the extension's", () => {
  const app = regexIn(read("mobile/app.js")), ext = regexIn(read("extension/content/scanner.js"));
  assert.equal(app, ext, "mobile/app.js SENSITIVE_RE must equal extension/content/scanner.js SENSITIVE_RE");
  const SEC = new RegExp(app, "i");
  for (const l of ["Account Number", "a/c no", "A/C Number", "Enter the verification code", "CVC", "CVV", "Card number", "आधार संख्या",
    "ओटीपी", "पासवर्ड", "OTP", "UPI PIN", "Passport no", "PAN", "aadhar", "adhaar card", "one time password"]) assert.ok(SEC.test(l), l);
  for (const l of ["Full name", "PIN code", "Mobile number", "Address", "Nominee name", "Declaration", "Adarsh Kumar", "Adarsh Nagar",
    "one time fee", "Account nominee"]) assert.ok(!SEC.test(l), l);
});

test("mobile: app.js and the inline scripts of the result and verify pages parse", () => {
  new vm.Script(read("mobile/app.js"));
  for (const f of ["mobile/done.html", "mobile/verify.html"]) {
    const scripts = [...read(f).matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.ok(scripts.length, f);
    scripts.forEach((s) => new vm.Script(`(async () => {${s}\n})`, { filename: f }));
  }
});

// ---- secret fields: the extension's word-splitting helper, and the real answer list app.js builds ----
const helperIn = (f) => {
  const m = read(f).match(/^\s*(const forSecretCheck = .+;)\s*$/m);
  assert.ok(m, `${f}: no "const forSecretCheck = ...;" line`);
  return m[1];
};

test("mobile: forSecretCheck is the same line in app.js and the extension's scanner.js", () => {
  assert.equal(helperIn("mobile/app.js"), helperIn("extension/content/scanner.js"));
});

// app.js run against a tiny fake form: returns what Submit would hand to the result page, and the phone's storage
const KEY = "formsaathi.draft.Test form";
function runApp(fields, draft, { dataset = {}, session = {} } = {}) {
  const store = (init) => { const m = new Map(Object.entries(init)); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const elements = fields.map(({ label, ...o }) => ({ tagName: "INPUT", type: "text", id: "", value: "x", placeholder: "", autocomplete: "", disabled: false, checked: false,
    labels: label ? [{ textContent: label }] : [], closest: () => null, getAttribute: () => null, dispatchEvent() {}, ...o }));
  const node = () => ({ style: {}, append() {}, before() {}, remove() {}, querySelectorAll: () => [{}, {}] });
  let submit;
  const button = { disabled: true };
  const form = { dataset, elements, reportValidity: () => true, before() {}, append() {}, addEventListener: (t, f) => { submit = f; },
    querySelectorAll: (s) => (s === "[data-fs-submit]" ? [button].filter((b) => b.disabled) : elements).filter((e) => e === button || e.name === s.match(/^\[name="(.*)"\]$/)?.[1]), querySelector: (s) => form.querySelectorAll(s)[0] || null };
  const sessionStorage = store(session), localStorage = store(draft ? { [KEY]: JSON.stringify(draft) } : {});
  vm.runInNewContext(read("mobile/app.js"), { window: {}, navigator: {}, sessionStorage, localStorage, location: { pathname: "/app/bank", href: "" }, CSS: { escape: (s) => s }, addEventListener() {},
    document: { documentElement: { classList: { add() {} } }, querySelector: (s) => (s === "form" ? form : null), createElement: node, body: { appendChild() {}, append() {} }, head: { appendChild() {} } } });
  return { filled: () => { submit({ preventDefault() {} }); return JSON.parse(sessionStorage.getItem("formsaathi.filled")); }, draft: () => localStorage.getItem(KEY), session: sessionStorage, button };
}

test("mobile: identifiers and labels like AccountNumber, OTPCode, otp1, acctno, 'Bank account #', 'Enter O T P' never leave the form", () => {
  const secrets = [{ name: "AccountNumber" }, { name: "account_number" }, { name: "otp_code" }, { name: "f1", label: "Bank account #" },
    { name: "f2", placeholder: "Enter O T P" }, { name: "mPIN" }, { name: "otpCode" }, { name: "f3", id: "bankAccountNumber" },
    ...["OTPCode", "otp1", "OTPDigit1", "accountnumber", "acctno", "accno", "acno", "accountno", "otpcode", "cardnumber", "cardno", "cvvno",
      "aadhaarno", "aadharno", "upipin", "mpin"].map((name) => ({ name })), { name: "f7", label: "One-time password" }, { name: "f8", label: "Adhaar card" }];
  const plain = [{ name: "form", type: "hidden", value: "Test form" }, { name: "f4", label: "PIN code" }, { name: "pin_code" }, { name: "pinCode" },
    { name: "f5", label: "Mobile Number" }, { name: "f6", label: "Date of Birth" }, { name: "PINCode" }, { name: "Phone1" },
    { name: "f9", label: "Address line 1" }, { name: "f10", label: "Adarsh Kumar" }, { name: "f11", label: "Adarsh Nagar" }, { name: "f12", label: "One time fee" }];
  const got = runApp([...secrets, ...plain]).filled().map(([k]) => k);
  assert.deepEqual(got, plain.map((f) => f.name));
});

test("mobile: 4-8 one-character boxes side by side (an OTP) never leave the form; shorter or longer runs do", () => {
  const row = (n, prefix, parent) => Array.from({ length: n }, (_, i) => ({ name: `${prefix}${i}`, parentElement: parent, getAttribute: (a) => (a === "maxlength" ? "1" : null) }));
  const six = row(6, "d", "otp-row"), three = row(3, "c", "captcha"), ten = row(10, "g", "grid");
  const got = runApp([{ name: "form", type: "hidden", value: "Test form" }, ...six, ...three, ...ten, { name: "full_name" }]).filled().map(([k]) => k);
  assert.deepEqual(got, ["form", ...three.map((f) => f.name), ...ten.map((f) => f.name), "full_name"]);
});

test("mobile: a saved draft keeps only answers of fields still on the form and not secret", () => {
  const fields = [{ name: "form", type: "hidden", value: "Test form" }, { name: "dob" }, { name: "pin_code" }, { name: "AccountNumber" }];
  const app = runApp(fields, [["form", "Test form"], ["dob", "1990-01-01"], ["AccountNumber", "1234567890"], ["gone_field", "x"],
    ["old_otp", "481516"], ["aadhaar_no", "999988887777"], ["pin_code", "110001"], "junk"]);
  assert.deepEqual(JSON.parse(app.draft()), [["form", "Test form"], ["dob", "1990-01-01"], ["pin_code", "110001"]]);
  // nothing left to keep: the draft is gone from the phone
  assert.equal(runApp(fields, [["AccountNumber", "1234567890"], ["upi_pin", "1234"]]).draft(), null);
});

// ---- signed copies: the result page signs, the verify page checks, with the real server signing code ----
import nodeCrypto from "node:crypto";
import { sign, verify } from "../src/sign.js";

const inline = (f) => [...read(f).matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
const fetchStub = async (url, o) => ({ json: async () => (url === "/api/sign" ? sign : verify)(JSON.parse(o.body)) });
const settle = async () => { for (let i = 0; i < 50; i++) await new Promise((r) => setImmediate(r)); };
const IMG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";
const fakeEl = (hidden = false) => {
  const e = { hidden, textContent: "", style: {}, kids: [], src: "", disabled: false, removeAttribute() {}, focus() {}, click() {}, setPointerCapture() {},
    append(...c) { for (const x of c) { if (e.kids.length) e.kids.at(-1).nextElementSibling = x; e.kids.push(x); } }, replaceChildren(...c) { e.kids = c; },
    querySelectorAll: (s) => e.kids.filter((k) => k.tag === s), querySelector: (s) => e.kids.find((k) => k.tag === s) || null,
    getContext: () => ({ scale() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} }),
    getBoundingClientRect: () => ({ width: 300, height: 160, left: 0, top: 0 }), toDataURL: () => IMG };
  return e;
};
const pageDom = (hiddenIds) => {
  const els = new Map();
  const $ = (id) => { if (!els.has(id)) els.set(id, fakeEl(hiddenIds.includes(id))); return els.get(id); };
  return { $, document: { getElementById: $, querySelector: () => fakeEl(), createElement: (tag) => Object.assign(fakeEl(), { tag }) } };
};

async function runDone(filled, session = {}) {
  const { $, document } = pageDom(["sigFig", "sigBox", "partial"]);
  const blobs = [];
  vm.runInNewContext(inline("mobile/done.html"), { document, fetch: fetchStub, crypto: globalThis.crypto, TextEncoder, setTimeout, devicePixelRatio: 1, addEventListener() {},
    sessionStorage: { getItem: (k) => (k === "formsaathi.filled" ? JSON.stringify(filled) : session[k] ?? null), removeItem: (k) => delete session[k] },
    Blob: class { constructor(p) { blobs.push(p.join("")); } }, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} } });
  await settle();
  return { $, download: async () => { await $("dl").onclick(); return JSON.parse(blobs.at(-1)); } };
}
async function verdictFor(file) {
  const { $, document } = pageDom(["verdict", "doc", "partial", "sigFig"]);
  vm.runInNewContext(inline("mobile/verify.html"), { document, fetch: fetchStub, crypto: globalThis.crypto, TextEncoder, sessionStorage: { getItem: () => null } });
  await $("file").onchange({ target: { value: "", files: [{ text: async () => JSON.stringify(file) }] } });
  verdictFor.when = $("when").textContent;
  return $("verdict").textContent;
}

function runWorker(missing) {
  const store = new Map([["formsaathi-app-v1", new Map([["https://x/app/app.js", "old"]])], ["other-app-data", new Map()]]);
  const open = async (n) => { if (!store.has(n)) store.set(n, new Map()); const m = store.get(n);
    const abs = (r) => new URL(r.url || r, "https://x").href; // the real Cache API keys by full address
    const add = async (u) => { if (u.includes(missing)) throw new Error("404"); m.set(abs(u), "ok"); };
    // addAll saves all or nothing, like the real one
    return { add, addAll: async (us) => { if (us.some((u) => u.includes(missing))) throw new Error("404"); for (const u of us) await add(u); },
      put: async (r, v) => m.set(abs(r), v), match: async (r) => m.get(abs(r)) }; };
  const on = {};
  vm.runInNewContext(read("mobile/sw.js"), { self: { addEventListener: (t, f) => { on[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } },
    caches: { open, keys: async () => [...store.keys()], delete: async (k) => store.delete(k), match: async () => "from another cache" }, location: { origin: "https://x" },
    fetch: async () => { throw new Error("offline"); }, URL });
  const run = async (t, ev = {}) => { let p; on[t]({ ...ev, waitUntil: (x) => { p = x; }, respondWith: (x) => { p = x; } }); return p; };
  return { store, run };
}

test("mobile: an app update stops, keeping the older copy, when a page's script fails to download", async () => {
  const { store, run } = runWorker("app.js");
  await assert.rejects(run("install")); // the browser keeps the old worker and never activates this one
  assert.equal(store.get("formsaathi-app-v1").get("https://x/app/app.js"), "old");
  assert.equal([...store.keys()].some((k) => k !== "formsaathi-app-v1" && k !== "other-app-data" && store.get(k).has("https://x/app/bank")), false);
});

test("mobile: the bank, hospital and scanned forms keep Submit off until app.js has put its guard on", () => {
  for (const f of ["mobile/bank.html", "mobile/hospital.html"]) assert.match(read(f), /<button class="btn" type="submit" data-fs-submit disabled>/, f);
  assert.match(read("mobile/scan.html"), /type: "submit", disabled: true,[^\n]*\.setAttribute\("data-fs-submit", ""\)/);
  assert.doesNotMatch(read("mobile/app.js"), /button\[disabled\]/); // only the marked Submit is switched on, never other disabled buttons
  assert.equal(runApp([{ name: "Full name" }]).button.disabled, false);
});

test("mobile: an app update saves the main pages first and drops only FormSaathi's own older caches", async () => {
  const { store, run } = runWorker("logo");
  await run("install");
  await run("activate");
  const v = [...store.keys()].find((k) => k.startsWith("formsaathi-app-"));
  assert.deepEqual([...store.keys()].sort(), [v, "other-app-data"]); // the other app's cache stays
  assert.notEqual(v, "formsaathi-app-v1");
  assert.equal(store.get(v).get("https://x/app/done"), "ok"); // saved during the update, despite the missing logo
  // the voice assistant opens offline too: every script demo-loader.js loads is saved
  const files = JSON.parse(read("server/public/demo-loader.js").match(/const files = (\[.*?\]);/)[1]);
  for (const f of ["demo-loader.js", ...files.map((n) => `content/${n}.js`)]) assert.equal(store.get(v).get(`https://x/ext/${f}`), "ok", f);
  // offline right after the update: the result page still opens, from FormSaathi's own cache only
  assert.equal(await run("fetch", { request: { method: "GET", url: "https://x/app/done" } }), "ok");
  assert.equal(await run("fetch", { request: { method: "GET", url: "https://x/app/elsewhere" } }), undefined);
});

test("mobile: 'Fill another form' clears the answers together with the partial and signature marks", async () => {
  const session = { "formsaathi.filled": "x", "formsaathi.partial": "1", "formsaathi.sign": "required" };
  const done = await runDone([["form", "Test form"], ["Full name", "Asha"]], session);
  done.$("again").onclick({ preventDefault() {} });
  assert.deepEqual(Object.keys(session), []);
});

test("mobile: the result page and verify page fingerprint v2 copies the same way", () => {
  const line = (f) => read(f).match(/^\s*(const payloadV2 = .+;)\s*$/m)?.[1];
  assert.ok(line("mobile/done.html"), "payloadV2 missing in done.html");
  assert.equal(line("mobile/done.html"), line("mobile/verify.html"));
});

test("mobile: a signed copy downloads as v2, verifies, and a moved signature image does not", async () => {
  const done = await runDone([["form", "Test form"], ["Full name", "Asha"], ["Mobile", "9876543210"]]);
  assert.equal(done.$("sigBox").hidden, false, "signed on load");
  done.$("pad").onpointerdown({ pointerId: 1, clientX: 1, clientY: 1 }); done.$("pad").onpointermove({ clientX: 9, clientY: 9 });
  await done.$("padAdd").onclick();
  await done.$("check").onclick();
  assert.match(done.$("verdict").textContent, /^✅/, "Check signature");
  const file = await done.download();
  assert.equal(file.v, 2);
  assert.equal(file.signatureImage, IMG);
  assert.match(await verdictFor(file), /^✅ Unchanged/);
  // the signature image moved into the answers and cleared: same document text, but no longer the signed one
  assert.match(await verdictFor({ ...file, answers: [...file.answers, ["Signature image", IMG]], signatureImage: null }), /^❌ Changed/);
  assert.match(await verdictFor({ ...file, answers: [["Full name", "Ravi"], file.answers[1]] }), /^❌ Changed/);
  // stripping v to fall back to the old computation does not match either
  const { v, ...noV } = file;
  assert.match(await verdictFor(noV), /^❌ Changed/);
  // "Try changing an answer" still breaks the match on the result page
  done.$("out").kids.find((k) => k.tag === "dd").textContent = "Ravi";
  await done.$("check").onclick();
  assert.match(done.$("verdict").textContent, /^❌/);
});

test("mobile: copies signed before v2 still verify, but not with the signature image posing as an answer", async () => {
  const legacy = (title, answers, img, partial) => {
    const data = JSON.stringify([title, ...answers, ...(img ? [["Signature image", img]] : []), ...(partial ? [{ partial: true }] : [])]);
    const s = sign({ hash: nodeCrypto.createHash("sha256").update(data).digest("hex") });
    return { formsaathi: "signed-form-v1", title, answers, partial: !!partial, signatureImage: img || null, ...s };
  };
  const answers = [["Full name", "Asha"], ["Mobile", "9876543210"]];
  assert.match(await verdictFor(legacy("Test form", answers)), /^✅/);
  assert.match(await verdictFor(legacy("Test form", answers, null, true)), /^✅ .*PARTLY FILLED/);
  const withImg = legacy("Test form", answers, IMG);
  assert.match(await verdictFor(withImg), /^✅/);
  // the old fingerprint can't tell these apart, so the page refuses them
  assert.match(await verdictFor({ ...withImg, answers: [...answers, ["Signature image", IMG]], signatureImage: null }), /isn’t a FormSaathi signed copy/);
  assert.match(await verdictFor({ ...legacy("Test form", [...answers, ["Signature image", IMG]]), signatureImage: IMG }), /isn’t a FormSaathi signed copy/);
  // an old copy with no key id still verifies; one naming another key does not
  const { keyId, ...noKey } = legacy("Test form", answers);
  assert.match(await verdictFor(noKey), /^✅/);
  assert.match(await verdictFor({ ...noKey, keyId: "other" }), /^❌ Not genuine/);
});

test("mobile: the verify page shows FormSaathi's own key id and refuses a v2 copy naming another or none", async () => {
  const file = await (await runDone([["form", "Test form"], ["Full name", "Asha"]])).download();
  assert.match(await verdictFor(file), /^✅ Unchanged/);
  assert.ok(verdictFor.when.endsWith("key " + verify({}).keyId), verdictFor.when);
  assert.match(await verdictFor({ ...file, keyId: "other" }), /^❌ Not genuine/);
  assert.ok(!verdictFor.when.includes("other"), "the file's claimed key is not shown as FormSaathi's");
  const { keyId, ...noKey } = file;
  assert.match(await verdictFor(noKey), /isn’t a FormSaathi signed copy/);
});

test("mobile: a scanned form's signature box goes to the result page with the answers; another form clears it", () => {
  const fields = [{ name: "form", type: "hidden", value: "Test form" }, { name: "full_name" }];
  const scanned = runApp(fields, null, { dataset: { sign: "required" } });
  scanned.filled();
  assert.equal(scanned.session.getItem("formsaathi.sign"), "required");
  const other = runApp(fields, null, { session: { "formsaathi.sign": "required" } });
  other.filled();
  assert.equal(other.session.getItem("formsaathi.sign"), null);
});

test("mobile: a required signature not drawn yet keeps the copy partial; once drawn it is signed whole", async () => {
  const session = { "formsaathi.sign": "required" };
  const done = await runDone([["form", "Test form"], ["Full name", "Asha"]], session);
  assert.equal(done.$("partial").hidden, false, "partial warning shown");
  assert.match(done.$("partial").textContent, /signature/);
  assert.match(done.$("dl").textContent, /signature is still needed/);
  const unsigned = await done.download();
  assert.equal(unsigned.partial, true);
  assert.equal(unsigned.signatureImage, null);
  assert.match(await verdictFor(unsigned), /^✅ .*PARTLY FILLED/);
  done.$("pad").onpointerdown({ pointerId: 1, clientX: 1, clientY: 1 }); done.$("pad").onpointermove({ clientX: 9, clientY: 9 });
  await done.$("padAdd").onclick();
  assert.equal(done.$("partial").hidden, true);
  assert.equal(done.$("dl").textContent, "Download signed copy");
  const full = await done.download();
  assert.equal(full.partial, false);
  assert.equal(full.signatureImage, IMG);
  assert.match(await verdictFor(full), /^✅ Unchanged since .*: these are the exact answers/);
  // "Fill another form" forgets this form's signature box
  done.$("again").onclick();
  assert.equal(session["formsaathi.sign"], undefined);
});
