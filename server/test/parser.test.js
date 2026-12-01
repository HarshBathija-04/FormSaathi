// Unit tests for the in-browser answer parser (run: npm test, from /server).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ext = path.resolve(here, "..", "..", "extension", "content");
const ctx = { window: {}, document: { documentElement: { lang: "en" } }, console, URL, setTimeout, clearTimeout };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ["core.js", "i18n.js", "parser.js"]) vm.runInContext(fs.readFileSync(path.join(ext, f), "utf8"), ctx);
const P = ctx.FS.parser;
const F = (kind, extra = {}) => ({ kind, label: extra.label || kind, type: extra.type || "text", options: extra.options || [] });

test("name: pulls the name out of a full sentence", () => {
  assert.equal(P.extract(F("name"), "mera naam Ramesh Kumar hai").value, "Ramesh Kumar");
  assert.equal(P.extract(F("name"), "My name is sunita devi").value, "Sunita Devi");
  assert.equal(P.extract(F("name"), "मेरा नाम रमेश कुमार है").value, "Ramesh Kumar");
  assert.equal(P.extract(F("name"), "Ramesh nahi, Suresh").value, "Suresh");
});

test("number: self-correction keeps the last number", () => {
  assert.equal(P.extract(F("number", { label: "Age" }), "meri umar 35 saal hai").value, "35");
  assert.equal(P.extract(F("number", { label: "Age" }), "nahi, 35 nahi, 53").value, "53");
  assert.equal(P.extract(F("number", { label: "Age" }), "thirty five").value, "35");
  assert.equal(P.extract(F("number", { label: "Age" }), "200").ok, false); // impossible age → ask again
});

test("phone: digits, double/triple, country code, never guesses", () => {
  assert.equal(P.extract(F("phone"), "98765 43210").value, "9876543210");
  assert.equal(P.extract(F("phone"), "nine eight seven six double five four three two one").value, "9876554321");
  assert.equal(P.extract(F("phone"), "+91 98765 43210").value, "9876543210");
  assert.equal(P.extract(F("phone"), "98765").ok, false);
  assert.equal(P.extract(F("phone"), "98765 43210").speak, "9 8 7 6 5 4 3 2 1 0");
});

test("date: spoken in English, Hinglish and Hindi", () => {
  assert.equal(P.extract(F("date", { type: "date" }), "12 March 1990").value, "1990-03-12");
  assert.equal(P.extract(F("date", { type: "date" }), "baarah march unnis sau nabbe").ok, true);
  assert.equal(P.extract(F("date", { type: "date" }), "5 अगस्त 1985").value, "1985-08-05");
  assert.equal(P.extract(F("date", { type: "date" }), "12/03/1990").value, "1990-03-12");
  assert.equal(P.extract(F("date", { type: "date" }), "kuch yaad nahi").ok, false);
});

test("choice: synonyms in Hindi/Hinglish, ambiguity is rejected", () => {
  const gender = F("choice", { options: [{ value: "M", label: "Male" }, { value: "F", label: "Female" }, { value: "T", label: "Transgender" }] });
  assert.equal(P.extract(gender, "main mahila hoon").value, "F");
  assert.equal(P.extract(gender, "पुरुष").value, "M");
  const occ = F("choice", { options: [{ value: "farmer", label: "Farmer / Agriculture" }, { value: "salaried", label: "Salaried (private / govt job)" }, { value: "labour", label: "Daily wage worker" }] });
  assert.equal(P.extract(occ, "main kheti karta hoon").value, "farmer");
  assert.equal(P.extract(occ, "मज़दूरी").value, "labour");
  assert.equal(P.extract(occ, "kuch nahi").ok, false);
  const income = F("choice", { options: [{ value: "lt1", label: "Below ₹1 lakh" }, { value: "1to5", label: "₹1 lakh – ₹5 lakh" }, { value: "gt10", label: "Above ₹10 lakh" }] });
  assert.equal(P.extract(income, "saal ka 80 hazaar").value, "lt1");
  assert.equal(P.extract(income, "teen lakh").value, "1to5");
  const income4 = F("choice", { options: [{ value: "lt1", label: "Below ₹1 lakh" }, { value: "1to5", label: "₹1 lakh – ₹5 lakh" }, { value: "5to10", label: "₹5 lakh – ₹10 lakh" }, { value: "gt10", label: "Above ₹10 lakh" }] });
  assert.equal(P.extract(income4, "saal ka 3 lakh").value, "1to5");
  const plus = (n) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  assert.equal(P.extract(F("date", { type: "date" }), "kal").value, plus(1));
  assert.equal(P.extract(F("date", { type: "date" }), "parson aana hai").value, plus(2));
  assert.equal(P.extract(F("date", { type: "date" }), "कल").value, plus(1));
  assert.equal(P.extract(income4, "ek lakh se kam").value, "lt1"); // "less than 1 lakh" is not the 1–5 lakh band
  assert.equal(P.extract(income4, "das lakh se zyada").value, "gt10");
  assert.equal(P.extract(income4, "zero balance wala").ok, false);
});

test("free text keeps the user's capitals and commas", () => {
  assert.equal(P.extract(F("text", { label: "Address" }), "mera pata hai House 12, Rampur, Sitapur").value, "House 12, Rampur, Sitapur");
  assert.equal(P.extract(F("text", { label: "Village / Town and district" }), "रामपुर, सीतापुर").value, "Rampur, Sitapur");
});

test("yes / no in many languages", () => {
  for (const y of ["haan", "हाँ सही है", "yes correct", "ji haan", "ஆம்", "হ্যাঁ"]) assert.equal(P.isYes(y), true, y);
  for (const n of ["nahi", "नहीं", "no", "galat hai", "இல்லை"]) assert.equal(P.isNo(n), true, n);
  assert.equal(P.isYes("nahi sahi nahi hai"), false);
});

test("voice commands", () => {
  assert.equal(P.intent("Hindi mein bolo").lang, "hi");
  assert.equal(P.intent("speak in English").lang, "en");
  assert.equal(P.intent("iska matlab kya hai").type, "explain");
  assert.equal(P.intent("yeh number kahan milega").type, "where");
  assert.equal(P.intent("go back").type, "back");
  assert.equal(P.intent("pata nahi").type, "skip");
  assert.equal(P.intent("mujhe form bharna hai", { idle: true }).type, "start");
  const fields = [{ label: "Full name", name: "fullName" }, { label: "Age", name: "age" }];
  assert.equal(P.intent("change my name", { fields }).field.name, "fullName");
  assert.equal(P.intent("umar badlo", { fields }).field.name, "age");
  assert.equal(P.intent("Ramesh Kumar"), null);
});

test("email", () => {
  assert.equal(P.extract(F("email"), "ramesh at gmail dot com").value, "ramesh@gmail.com");
  // "at" / "dot" inside a word are letters, not @ / .
  assert.equal(P.extract(F("email"), "bharat at gmail dot com").value, "bharat@gmail.com");
  assert.equal(P.extract(F("email"), "fatima123 at the rate of gmail dot com").value, "fatima123@gmail.com");
  assert.equal(P.checkValue(F("email"), "pratap.dotiwal@gmail.com"), null);
});

test("wrong answers say exactly what is wrong", () => {
  const short = P.extract(F("phone"), "98765 4321");
  assert.equal(short.ok, false);
  assert.equal(short.reason, "phoneShort");
  assert.equal(short.n, 9);
  assert.equal(short.missing, 1);
  assert.equal(P.extract(F("phone"), "12345 67890").reason, "phoneStart");
  assert.equal(P.extract(F("pincode"), "4520").reason, "pinShort");
  assert.equal(P.extract(F("pincode"), "045201").reason, "pinStart");
  assert.equal(P.extract(F("email"), "ramesh gmail dot com").reason, "emailNoAt");
  assert.equal(P.extract(F("email"), "ramesh at gmail").reason, "emailNoDomain");
  assert.equal(P.extract(F("number", { label: "Age" }), "200").reason, "ageRange");
});

test("checkValue flags values typed straight into the form", () => {
  assert.equal(P.checkValue(F("phone"), "987654321").reason, "phoneShort");
  assert.equal(P.checkValue(F("phone"), "9876543210"), null);
  assert.equal(P.checkValue(F("phone"), ""), null);
  assert.equal(P.checkValue(F("name"), "x"), null); // only phone, PIN, email and number are checked
});

test("questions about a field are recognised in English, Hindi and Hinglish", () => {
  const I = (t, ctx) => P.intent(t, ctx) || {};
  assert.equal(I("What do I fill here?").type, "fill");
  assert.equal(I("what should i write in this").type, "fill");
  assert.equal(I("isme kya bharna hai").type, "fill");
  assert.equal(I("इसमें क्या भरना है?").type, "fill");
  assert.equal(I("what does this mean").type, "explain");
  assert.equal(I("iska matlab kya hai").type, "explain");
  assert.equal(I("यह क्या है").type, "explain");
  assert.equal(I("why do you need this").type, "why");
  assert.equal(I("iski zaroorat kyon hai").type, "why");
  assert.equal(I("किस लिए").type, "why");
  assert.equal(I("where do i find it").type, "where");
  assert.equal(I("ye kahan milega").type, "where");
});

test("a question can name another field; the current field wins ties", () => {
  const abha = { label: "ABHA number (optional)", name: "abha" };
  const phone = { label: "Mobile number", name: "phone" };
  const ctx = { fields: [phone, abha], current: phone };
  assert.equal(P.intent("ABHA kya hai", ctx).field, abha);
  assert.equal(P.intent("what is ABHA number", ctx).field, abha);
  assert.equal(P.intent("what is this number", ctx).field, phone);
  assert.equal(P.intent("what does this mean", ctx).field, null); // no field named → the current one
});

test("real answers are not mistaken for questions", () => {
  assert.equal(P.intent("Sunita Devi"), null);
  assert.equal(P.intent("98765 43210"), null);
  assert.equal(P.intent("pet mein dard hai pata nahi kyon", { freeText: true }), null);
  assert.equal(P.intent("kyon", { freeText: true }).type, "why");
});

test("help: why / is it needed / is it safe / I don't have it — in three languages", () => {
  const phone = { kind: "phone", label: "Mobile number", name: "mobile" };
  const aadhaar = { kind: "text", label: "Aadhaar number", name: "aadhaar" };
  const name = { kind: "name", label: "Full name", name: "fullName" };
  const ctx = { fields: [name, phone, aadhaar], current: phone };
  const I = (t, c = ctx) => (P.intent(t, c) || {}).type;
  for (const q of ["why do i want to fill it", "why do I need to fill this", "what is the use of this", "mujhe ye kyon bharna hai", "ye kis kaam ka hai", "मुझे ये क्यों भरना है"]) assert.equal(I(q), "why", q);
  for (const q of ["is it necessary", "is this compulsory", "do i have to fill this", "can i leave this", "ye bharna zaroori hai kya", "isko bharna padega kya", "ये भरना ज़रूरी है क्या"]) assert.equal(I(q), "need", q);
  for (const q of ["is it safe to give my number", "what will you do with my number"]) assert.equal(I(q), "safe", q);
  for (const q of ["i don't understand", "samajh nahi aaya", "मुझे समझ नहीं आया", "can you give an example", "what kind of name", "help"]) assert.equal(I(q), "fill", q);
  assert.equal(P.intent("i don't have aadhaar", ctx).field, aadhaar);
  assert.equal(I("mere paas aadhaar nahi hai"), "noHave");
  // any other question about the current field is answered, not taken as the answer
  assert.equal(I("which one is better?"), "fill");
  // …but real answers stay answers
  for (const a of ["9876543210", "my number is 98765 43210", "Ramesh Kumar", "mera naam Ramesh hai", "haan"]) assert.equal(P.intent(a, ctx), null, a);
  // "I don't have any allergies" is an answer in a free-text field
  assert.equal(P.intent("I don't have any allergies", { ...ctx, current: { kind: "text", label: "Allergies" }, freeText: true }), null);
});

test("name: spelled letters become the name, and names get their usual spelling", () => {
  const N = (t) => P.extract(F("name"), t).value;
  // usual spelling for a person, from English or Hindi speech
  assert.equal(N("Puja Jain"), "Pooja Jain");
  assert.equal(N("पूजा जैन"), "Pooja Jain");
  assert.equal(N("मेरा नाम पूजा जैन है"), "Pooja Jain");
  assert.equal(N("दीपक सिंह"), "Deepak Singh");
  assert.equal(N("हरप्रीत कौर"), "Harpreet Kaur");
  assert.equal(N("Sunita Devi"), "Sunita Devi");
  // spelled letter by letter, run together, with dashes, mixed, in Hindi letter names, with letter-name words
  assert.equal(N("p o o j a j a i n"), "Pooja Jain");
  assert.equal(N("P-O-O-J-A J-A-I-N"), "Pooja Jain");
  assert.equal(N("my name is p o o j a jain"), "Pooja Jain");
  assert.equal(N("mera naam puja hai p o o j a j a i n"), "Pooja Jain");
  assert.equal(N("पी ओ ओ जे ए जैन"), "Pooja Jain");
  assert.equal(N("R A M E S H K U M A R"), "Ramesh Kumar");
  assert.equal(N("are a m e s h"), "Ramesh");
  assert.equal(N("s a double d a m"), "Saddam");
  // a spelling is kept exactly: "P U J A" stays Puja
  assert.equal(N("p u j a"), "Puja");
  // and is read back letter by letter
  assert.match(P.extract(F("name"), "p o o j a").speak, /P, O, O, J, A/);
});

test("'likh do' / 'bhar do' is a verb, not the number 2", () => {
  assert.equal(P.extract(F("phone"), "mera number 9876543210 likh do").value, "9876543210");
  assert.equal(P.extract(F("phone"), "98765 43210 bhar do").value, "9876543210");
  assert.equal(P.extract(F("number", { label: "Age" }), "45 likh do").value, "45");
  assert.equal(P.extract(F("pincode"), "466116 daal do").value, "466116");
  assert.equal(P.extract(F("number", { label: "Age" }), "४५ लिख दो").value, "45");
  // a real "do" (2) still counts
  assert.equal(P.extract(F("phone"), "nau aath saat chhe paanch chaar teen do ek shunya").value, "9876543210");
});

test("language choice: any of the 9 languages by name, in any script; unsupported ones are named", () => {
  const pick = (t) => ctx.FS.i18n.pickLang(t) || {};
  const cases = { "Tamil": "ta", "तमिल": "ta", "தமிழ்": "ta", "tamizh": "ta", "Bangla": "bn", "बांग्ला": "bn", "মরাঠি": undefined,
    "Marathi": "mr", "मराठी": "mr", "telugu": "te", "తెలుగు": "te", "kannada": "kn", "ಕನ್ನಡ": "kn", "gujarati": "gu", "ગુજરાતી": "gu",
    "Hindi": "hi", "हिन्दी": "hi", "English": "en", "angrezi": "en", "Hinglish": "hinglish", "mujhe tamil mein baat karni hai": "ta" };
  for (const [t, code] of Object.entries(cases)) assert.equal(pick(t).code, code, t);
  assert.equal(pick("Punjabi").unsupported, "Punjabi");
  assert.equal(pick("മലയാളം").unsupported, "Malayalam");
  assert.deepEqual(pick("I don't know"), {});
});

test("email: 'at the rate' and other ways people say an address", () => {
  const E = (t) => P.extract(F("email"), t).value;
  assert.equal(E("Pooja at the rate gmail.com"), "pooja@gmail.com");
  assert.equal(E("Pooja at the rate gmail dot com"), "pooja@gmail.com");
  assert.equal(E("Pooja at the rate gmail com"), "pooja@gmail.com");
  assert.equal(E("my email is pooja at the rate gmail dot com"), "pooja@gmail.com");
  assert.equal(E("mera email id hai pooja at the rate gmail dot com"), "pooja@gmail.com");
  assert.equal(E("p o o j a at gmail dot com"), "pooja@gmail.com");
  assert.equal(E("pooja underscore jain at the rate yahoo dot co dot in"), "pooja_jain@yahoo.co.in");
  assert.equal(E("पूजा एट द रेट जीमेल डॉट कॉम"), "pooja@gmail.com");
  assert.equal(E("pooja dot jain at the red gmail dot com"), "pooja.jain@gmail.com");
  assert.equal(E("bharat at gmail dot com"), "bharat@gmail.com");
  assert.equal(P.extract(F("email"), "Pooja at the rate").reason, "emailNoDomain");
});

test("name: an email address is never taken as a name", () => {
  for (const t of ["Pooja at the rate gmail.com", "Pooja at the rate", "pooja@gmail.com", "पूजा एट द रेट जीमेल डॉट कॉम"]) {
    assert.equal(P.extract(F("name"), t).reason, "nameIsEmail", t);
  }
  assert.equal(P.extract(F("name"), "Bharat Kumar").value, "Bharat Kumar"); // "at" inside a name is fine
});
