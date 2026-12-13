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
for (const f of ["core.js", "i18n.js", "parser.js", "scanner.js"]) vm.runInContext(fs.readFileSync(path.join(ext, f), "utf8"), ctx);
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
  for (const y of ["haan", "हाँ सही है", "yes correct", "ji haan", "ஆம்", "ஆமாம்", "হ্যাঁ"]) assert.equal(P.isYes(y), true, y);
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
  // a closing "hai" / "thank you" and the Hindi word ईमेल are not part of the address
  assert.equal(E("mera email ravi at gmail dot com hai"), "ravi@gmail.com");
  assert.equal(E("ravi at gmail dot com thank you"), "ravi@gmail.com");
  assert.equal(E("मेरा ईमेल रवि एट जीमेल डॉट कॉम है"), "ravi@gmail.com");
  assert.equal(E("ravi dot h at gmail dot com"), "ravi.h@gmail.com");
  assert.equal(P.extract(F("email"), "Pooja at the rate").reason, "emailNoDomain");
});

test("name: an email address is never taken as a name", () => {
  for (const t of ["Pooja at the rate gmail.com", "Pooja at the rate", "pooja@gmail.com", "पूजा एट द रेट जीमेल डॉट कॉम"]) {
    assert.equal(P.extract(F("name"), t).reason, "nameIsEmail", t);
  }
  assert.equal(P.extract(F("name"), "Bharat Kumar").value, "Bharat Kumar"); // "at" inside a name is fine
});

test("symbols: spoken symbol words become symbols", () => {
  const A = F("text", { label: "Address" });
  assert.equal(P.extract(A, "house number 12 slash 4 comma sector 21 dash B comma Jaipur").value, "House number 12/4, sector 21-B, Jaipur");
  assert.equal(P.extract(A, "flat hash 21 , MG road").value, "Flat #21, MG road");
  assert.equal(P.extract(A, "12 by 4 Gandhi Nagar").value, "12/4 Gandhi Nagar");
  assert.equal(P.extract(A, "मकान नंबर 12 बटा 4 कॉमा गांधी नगर").value, "Makan Number 12/4, Gandhi Nagar");
  // read back as words, so "12/4" isn't heard as a date or "12 by 4"
  assert.equal(P.extract(A, "12 slash 4 sector 21 dash B").speak, "12 slash 4 sector 21 dash B");
  const C = F("text", { label: "Comments" });
  assert.equal(P.extract(C, "I paid 50 percent open bracket advance close bracket question mark").value, "I paid 50% (advance)?");
  assert.equal(P.extract(C, "meeting at 10 colon 30, A and sign B").value, "Meeting at 10:30, A & B");
  assert.equal(P.extract(C, "call plus 91 98765").value, "Call +91 98765");
  // whole words only, and words that are also ordinary words stay words
  assert.equal(P.extract(C, "pain in the colon, dashboard and commander").value, "Pain in the colon, dashboard and commander");
  assert.equal(P.extract(C, "12 by 4 days").value, "12 by 4 days"); // "by" means / only in addresses
});

test("symbols: email, website and user name", () => {
  assert.equal(P.extract(F("email"), "pooja plus test at the rate gmail dot com").value, "pooja+test@gmail.com");
  assert.equal(P.extract(F("email"), "ram underscore 12 at gmail dot com").speak, "ram underscore 1 2 at the rate gmail dot com");
  assert.equal(P.extract(F("url", { type: "url" }), "my website is w w w dot formsaathi dot com slash apply").value, "https://www.formsaathi.com/apply");
  assert.equal(P.extract(F("url"), "example dot co dot in").value, "example.co.in");
  assert.equal(P.extract(F("url"), "hello there").reason, "urlBad");
  assert.equal(P.extract(F("username"), "my username is pooja underscore jain 99").value, "pooja_jain99");
});

test("yes/no: hedged replies are never a yes", () => {
  assert.equal(P.isYes("hmm not yet, I want to think"), false);
  assert.equal(P.isNo("abhi nahi, ruko"), true);
  assert.equal(P.isNo("wait"), true);
  assert.equal(P.isYes("haan ji, bilkul"), true);
});

test("review fixes: hundreds, extra digits, other scripts, own spellings, 'not' answers, Aadhaar spellings", () => {
  const V = (kind, t, type) => P.extract({ kind, label: kind, type: type || "text", options: [] }, t);
  // hundreds stay in the number, years too
  assert.equal(V("number", "ek sau bees").value, "120");
  assert.equal(V("number", "one hundred twenty five").value, "125");
  assert.equal(V("date", "12 march unnis sau nabbe", "date").value, "1990-03-12");
  // extra digits are cut away only after a correction, never quietly (an Aadhaar number is not a phone number)
  assert.equal(V("phone", "my aadhaar 9876 5432 1098").ok, false);
  assert.equal(V("phone", "98765 43210 nahi 98765 43211").value, "9876543211");
  assert.equal(V("pincode", "mera phone 98765 43210").ok, false);
  // vowel signs of Tamil/Bengali names are kept
  assert.equal(V("name", "ராமேஷ்").value, "ராமேஷ்");
  // a real spelling said in English is kept; Hindi script still gets the usual spelling
  assert.equal(V("name", "my name is Gita").value, "Gita");
  assert.equal(V("name", "Rina Chaudhari").value, "Rina Chaudhari");
  assert.equal(V("name", "मेरा नाम पुजा है").value, "Pooja");
  // "not sure" / "not correct" are never a yes, and never tick a declaration
  for (const t of ["not sure", "not correct", "isn't right"]) assert.equal(P.isYes(t), false, t);
  assert.equal(V("check", "not sure", "checkbox").value, false);
  // Aadhaar however it is spelled is a secret field; an ordinary word is not
  const SEC = ctx.FS.scanner.SENSITIVE_RE;
  for (const l of ["Adhaar Number", "adhar_no", "आधार संख्या", "A/C Number", "Enter the verification code"]) assert.ok(SEC.test(l), l);
  for (const l of ["Full name", "Radar model", "Candidate's name"]) assert.ok(!SEC.test(l), l);
});

test("scanner rules: field types, the submit button, and spoken email/phone fixes", () => {
  const S = ctx.FS.scanner;
  const el = { id: "", placeholder: "", getAttribute: () => "" };
  const K = (label, type = "text") => S.kindOf({ label, name: "", type, el });
  assert.equal(K("Name of the Candidate"), "name"); // "candiDATE" is not a date
  assert.equal(K("Candidate's Name"), "name");
  assert.equal(K("Date of birth"), "date");
  assert.equal(K("DOB"), "date");
  assert.equal(K("Place of Birth"), "text");
  // a code that arrived by email is a code, not an email address
  assert.equal(K("Team Check-In Code (as received on email)"), "text");
  assert.equal(K("OTP sent to your email"), "text");
  assert.equal(K("Email ID of Team Leader (Team Lead Only)"), "email");
  assert.equal(K("Email (optional)"), "email");
  assert.equal(K("(Email)"), "email");
  // submit: "Submit" wins over "Send OTP"; hidden, disabled, coupon and draft buttons are never pressed
  ctx.getComputedStyle = () => ({ visibility: "visible", display: "block" });
  const root = { tagName: "FORM" };
  const btn = (text, extra = {}) => ({ textContent: text, form: root, disabled: false, isConnected: true, closest: () => null, getClientRects: () => [1], ...extra });
  const pick = (...b) => { root.querySelectorAll = (sel) => (sel.startsWith("button[type=submit]") ? [] : b); return S.findSubmit(root)?.textContent; };
  assert.equal(pick(btn("Send OTP"), btn("Submit")), "Submit");
  assert.equal(pick(btn("Apply Coupon"), btn("Save as Draft"), btn("Register")), "Register");
  assert.equal(pick(btn("Submit", { disabled: true }), btn("Continue")), "Continue");
  assert.equal(pick(btn("Submit", { getClientRects: () => [] })), undefined);
  // email and phone as people say them
  const V = (kind, t) => P.extract({ kind, label: kind, type: "text", options: [] }, t).value;
  assert.equal(V("email", "raju at the rate gmail dot com hai na"), "raju@gmail.com");
  assert.equal(V("email", "ankit at gmail dot com nahi ankit2 at gmail dot com"), "ankit2@gmail.com");
  assert.equal(V("email", "ramesh one two three at gmail dot com"), "ramesh123@gmail.com");
  assert.equal(V("email", "double r at gmail dot com"), "rr@gmail.com");
  assert.equal(V("email", "simone at gmail dot com"), "simone@gmail.com"); // "one" inside a word stays
  assert.equal(V("phone", "ninety eight seventy six five four three two one zero"), "9876543210");
  assert.equal(V("phone", "double nine eight seven six five four three two one"), "9987654321");
});

test("corrections: the latest try wins, two tries are never glued, 'mobile no' is not a 'no'", () => {
  const X = (kind, t) => P.extract(F(kind), t);
  // a half-said correction asks again instead of inventing a number from both tries
  assert.deepEqual({ ...X("phone", "9876543210 sorry 98") }, { ok: false, reason: "digits" });
  assert.deepEqual({ ...X("pincode", "452001 nahi 4520") }, { ok: false, reason: "digits" });
  // "no" here means "number": 12 digits is not a phone number, so ask again
  assert.equal(X("phone", "my mobile no 129876543210").ok, false);
  assert.equal(X("phone", "my mobile no 9876543210").value, "9876543210");
  assert.equal(X("phone", "phone no. 9876543210").value, "9876543210");
  assert.equal(X("pincode", "pin code no 452001").value, "452001");
  // still working: plain, spaced, and a full correction in English or Hindi
  assert.equal(X("phone", "9876543210").value, "9876543210");
  assert.equal(X("phone", "98765 43210").value, "9876543210");
  assert.equal(X("phone", "9876543211 nahi 9876543210").value, "9876543210");
  assert.equal(X("phone", "98765 43210 नहीं 98765 43211").value, "9876543211");
  assert.equal(X("pincode", "452001 nahi 452010").value, "452010");
});

test("email: a written address is kept whole; broken addresses are refused", () => {
  const X = (t) => P.extract(F("email"), t);
  assert.equal(X("ram.no.reply@example.com").value, "ram.no.reply@example.com");
  assert.equal(X("my email is ram.no.reply@example.com").value, "ram.no.reply@example.com");
  assert.equal(X("ram dot no dot reply at example dot com").value, "ram.no.reply@example.com");
  assert.equal(X("ankit at gmail dot com nahi ankit2 at gmail dot com").value, "ankit2@gmail.com");
  // a correction counts whether the address was written or spoken: the latest try wins
  assert.equal(X("ram@example.com sorry ravi at gmail dot com").value, "ravi@gmail.com");
  assert.equal(X("ravi at gmail dot com nahi ram@example.com").value, "ram@example.com");
  assert.equal(X("ram@example.com nahi").value, "ram@example.com");
  for (const t of [".ram@example.com", "ram.@example.com", "ram..x@example.com", "ram dot at gmail dot com"]) assert.equal(X(t).ok, false, t);
});

test("email: a half-said correction asks again; placeholder-shaped text never breaks the parser", () => {
  const X = (t) => P.extract(F("email"), t);
  // something new but incomplete was said after the correction word: ask again, never keep the old address
  assert.equal(X("ram@example.com sorry ravi").ok, false);
  assert.equal(X("ram@example.com nahi ravi").ok, false);
  assert.equal(X("ravi at gmail dot com nahi ram").ok, false);
  assert.equal(X("ram@example.com no ravi@example.com").value, "ravi@example.com");
  // text shaped like the old internal placeholder is just text
  assert.equal(X("qzq0qzq@qzq").ok, false);
  assert.equal(X("qzq0qzq@qzq.com").value, "qzq0qzq@qzq.com");
  assert.equal(X("ram@example.com qzq9qzq@qzq").value, "ram@example.com"); // used to throw: index 9 has no address
  const odd = ["", " ", "@", "@@", "a@", "@b", "@.com", "qzq0qzq@qzq", "qzq99qzq@qzq", "qzq-1qzq@qzq", "qzqqzq@qzq",
    "0", "q0q@q", "q9q@q", "@", "nahi", "sorry", "no no no", "nahi @ nahi",
    "ram@example.com nahi nahi", "sorry ram@example.com sorry", "at at at", "dot dot", "ram at", "at gmail dot com",
    "राम एट जीमेल डॉट कॉम", "😀@😀.com", "ram@exa mple.com", "a".repeat(5000) + "@x.com", "ram@example.com".repeat(50),
    "ram@ex\u0000ample.com", "__proto__@constructor.com", "constructor", "toString@x", "1@2.3", "0", null, undefined];
  for (const t of odd) assert.doesNotThrow(() => X(t), String(t).slice(0, 40));
});
