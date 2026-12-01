# FormSaathi — fill any online form by talking

FormSaathi is a **Chrome extension** that helps first-time, rural, elderly and low-literacy users, non-English speakers and anyone who finds typing hard fill **any** online form by voice. It starts with **Hindi, English and Hinglish**. Tamil, Bengali, Marathi, Telugu, Kannada and Gujarati are in the language list.

> Tap the big orange mic → say *"Help me fill this"* / *"Mujhe form bharna hai"* → answer one question at a time → hear everything read back → say *"haan"* to submit.

**▶ Demo video (2:59):** https://youtu.be/MeehTBBJ8y4

**▶ Live demo:** https://formsaathi-api.onrender.com (no install: open a demo form and press **"Try FormSaathi on this page"**; the first visit after a quiet spell takes about a minute while the free server wakes up)

---

## Quick start (one command)

```bash
docker compose up --build
```

| URL | What it is |
|---|---|
| http://localhost:8080 | Main screen: status (shows **"API key not set"** if you have no key), demo links, install steps |
| http://localhost:8081/apply | **Demo site 1:** Gramin Sahayak Bank savings-account (KYC) form. **Has** `/.well-known/formsaathi.json` |
| http://localhost:8082/register | **Demo site 2:** Sehat District Hospital OPD registration. **No** context file, plus a hidden prompt-injection test |

**No secret key is needed.** Without a key, FormSaathi uses its built-in form reader: form labels, help text, the site context file and FAQ answers from the site. To turn on the AI summarizer, set a Groq key before starting (or `ANTHROPIC_API_KEY` to use Claude instead):

```bash
GROQ_API_KEY=gsk_... docker compose up --build
```

Locally you can also put `GROQ_API_KEY=...` (and `SCRAPINGDOG_API_KEY=...`) in a `.env` file in the repository root; it is gitignored.

Without Docker: `cd server && npm install && npm start` (Node 20+).

After changing `extension/`, commit it and run `cd server && npm run zip-extension` to rebuild the download ZIP (it packs the last commit).

### Install the extension (about 2 minutes, desktop Chrome)
1. [Download the extension ZIP](https://formsaathi-api.onrender.com/FormSaathi-extension.zip) (only the extension, ~100 KB) and unzip it. If you cloned the repo, use the [`extension/`](extension) folder instead.
2. Open `chrome://extensions` and switch on **Developer mode** (top right).
3. Click **Load unpacked** and select the unzipped `FormSaathi-extension` folder (the one with `manifest.json`).
4. Pin FormSaathi from Chrome's puzzle menu and open it. Set the server to `https://formsaathi-api.onrender.com/` (or leave it empty if you run the server yourself on `http://localhost:8080`). Press Enter, click **Allow** if Chrome asks, and pick your language.
5. Open any page with a form. Tap the orange mic, allow the microphone and talk.

**No extension?** Each demo form has a **"Try FormSaathi on this page"** button. It loads the same code into the page, which is also how the optional live link works.

---

## What it does

| Requirement | How FormSaathi does it |
|---|---|
| Detects forms automatically | Scans every page for text boxes, dropdowns, radios and checkboxes. A `MutationObserver` catches forms that appear later. There is no per-form setup. |
| Understands the form's purpose | ① `/.well-known/formsaathi.json` if the site has one. ② It **always** reads the website too: the form page (headings, labels, help text, errors), the homepage, and up to ~10 same-site About/FAQ/Help/Instructions/Contact pages found through links and `sitemap.xml`, then summarizes them. ③ If the purpose is still unclear, it asks *"What is this form for?"* |
| One question at a time, in your language | It scrolls to each field and highlights it, speaks the question, shows the same text in the side panel and fills the answer while you watch |
| "What does this mean?" / "Where do I find this?" / "Why?" | Gives a one-line explanation from the site file, the AI summary or the site's FAQ, then asks the same question again |
| Skips what doesn't apply, never guesses | Fields hidden by the site and rules in the context file (e.g. guardian only if age < 18) are skipped, and it says why. If it isn't confident, it asks again. |
| "Go back", "change my name", "Hindi mein bolo" | Voice navigation: it jumps to the field, scrolls there and updates it. Language can be switched by voice at any time. |
| Talks like a person | Clear answers are understood instantly in the browser. Loose talk ("my surname, well, it's Jain"), questions ("why do you need my email?"), feelings ("I'm scared") and corrections ("wait, my last name is Sharma") go to the server's AI, which picks one safe action. |
| Checks what's already filled | Answers already in the form are kept and named, and only the empty questions are asked. A site's defaults (today's date, a pre-ticked box) don't count as answers. |
| Confirms everything | "Aapki umar 5 3 hai, sahi?" Numbers, dates and phone numbers are read back **digit by digit**. Self-corrections such as "nahi, 35 nahi, 53" are understood. |
| Submits only after "yes" | At the end there is a spoken read-back and a summary screen with **Edit** on every answer. It submits only after a clear yes. |
| Noise, silence, failures | Silence → it waits and gently repeats the question. Two failures → it offers typing or a helper. There is a listening indicator, Repeat, Pause and Stop, plus the raw transcript and a progress counter. |
| Chat drawer + tap-to-answer | A full-height drawer docks on the right, and the page shifts so the form stays visible. It shows the conversation as chat bubbles, Yes/No and option chips to tap, and a review card with Edit buttons. |
| Source badge | **Site file**, **Website** or **You** shows where the context came from. |

### Voice commands (any language mix)
`help me fill this` · `mujhe form bharna hai` · `iska matlab kya hai` · `yeh kahan milega` · `kyun` · `go back` / `peeche` · `skip` / `chhodo` / `pata nahi` · `change my name` / `umar badlo` · `dobara bolo` · `ruko` · `band karo` · `submit karo` · `Hindi mein bolo` / `speak in English` / `Tamil mein bolo`

---

## Security, privacy and trust
- **Website text and context files are untrusted data.** They are filtered for injected instructions, size-capped, schema-validated and only ever used as text. The summarizer prompt marks them as data, and its output is schema-checked. Website text can never trigger an action: only the user's own voice or clicks can.
- **Secrets are never handled.** Passwords, OTPs, card, Aadhaar, ABHA, PAN and account numbers are detected locally and marked 🔒, and the user types them. A context file can **add** sensitive fields but can never remove one. Long digit strings are masked in the transcript.
- **What the user says is understood locally first.** Clear answers are parsed in the browser (`extension/content/parser.js`). Only when FormSaathi can't tell what the person meant (loose talk, a question, a correction) does it send what they just said to `/api/converse`, with the current question, the form's question labels (never their values) and a few recent turns. Long numbers are masked in the browser, secret fields are never sent, and the server neither stores nor logs it. The AI can only pick one of a fixed set of actions, every value it returns is checked again in the browser, and submitting always needs the person's own clear "yes".
- **Same website only.** The crawler reads pages from the form's own origin, ~10 pages at most.
- **Nothing is stored after the session.** Answers live in memory only. Only the language and speaking-speed preferences are remembered.
- Speech recognition uses the browser's Web Speech API. In Chrome this sends audio to Google's speech service, which is noted in the pitch deck as a dependency.

---

## Architecture

```
extension/                      Chrome MV3 extension (plain JS, no build step)
  manifest.json
  background.js                 relays summarizer calls to the server (no page CORS)
  popup.html / popup.js         language, server URL, status
  content/
    core.js                     namespace, storage (language only), API bridge
    i18n.js                     9 languages, phrases, voice-command vocabulary
    scanner.js                  zero-setup form detection, labels, sensitive fields, filling
    parser.js                   local answer extraction: names, numbers, phones, dates, choices,
                                Devanagari→Latin transliteration, corrections, commands
    context.js                  context file + same-site crawl + injection filter
    voice.js                    speech recognition + speech synthesis
    ui.js                       docked chat drawer + floating mic (Shadow DOM)
    agent.js                    conversation state machine
    main.js                     auto-detect forms, mount UI
server/                         Node 20+, no framework
  src/server.js                 :8080 main screen + API, :8081 / :8082 demo sites
  public/demo-loader.js         "try without installing" loader for demo pages (served at /ext/demo-loader.js)
  src/summarizer.js             Claude summarizer (optional) + built-in heuristic reader
  src/converse.js               AI that understands loose talk, questions and corrections (one safe action per turn)
  test/parser.test.js           unit tests for the parser (npm test)
demo-sites/
  gramin-bank/                  with .well-known/formsaathi.json
  sehat-hospital/               without a context file
docs/                           pitch deck (HTML + PDF), demo video script
```

**Why this stack (fast responses):** speech runs in the browser, and answer parsing is local with no network round trip per answer. The only server call is one summarization per form, made in parallel with the greeting and cached for 30 minutes per site. The summarizer uses Claude (`claude-opus-5-5` at `effort: low` by default; set `FORMSAATHI_MODEL` / `FORMSAATHI_EFFORT` to change it). If it is slow or down, the conversation starts anyway after 9 s using the built-in reader.

### API
- `GET /api/health` → `{ ok, llm, model, message }`
- `POST /api/converse` → body: `{ lang, mode, form, purpose, field, fields[], history[], said }` → `{ action, value, field_id, reply }` (one of: answer, question, chat, skip, back, repeat, stop, go_to, yes, no, submit, unclear)
- `POST /api/summarize` → body: `{ url, title, heading, description, lang, formText, pages[], fields[], contextFile }` (website data only) → `{ purpose, fields: { id: { question, explain, why, whereToFind } }, mode }`

### Context file spec: `/.well-known/formsaathi.json`
```json
{
  "formsaathi": "1.0",
  "purpose": "One line: what this form is for.",
  "requiredDocuments": ["Aadhaar card"],
  "sensitiveFields": ["aadhaar"],
  "fields": {
    "<field id or name>": {
      "explain": "Plain-language meaning",
      "whereToFind": "Where people find this",
      "rule": "Why/when it is asked",
      "condition": { "field": "age", "lessThan": 18 }
    }
  },
  "forms": { "/apply": { "...": "per-page overrides" } }
}
```
Conditions support `equals`, `notEquals`, `lessThan` and `greaterThan`. Unknown keys are ignored.

---

## Tests
```bash
cd server && npm install && npm test
```
The 9 parser test groups cover name extraction in Hindi and English, self-corrections, digit-by-digit phones, dates in three scripts, Hindi synonyms for options, income ranges, yes/no in 7 languages and voice commands.

## Limitations (prototype)
- Speech quality depends on Chrome's recognizer and the TTS voices installed. Tamil, Bengali, Marathi, Telugu, Kannada and Gujarati have core phrases translated, and other phrases fall back to English.
- Without an API key, questions come from templates and field labels, and explanations come only from the context file or the site's FAQ.
- Multi-page "wizard" forms are handled one page at a time.

## Deliverables
- Demo video: https://youtu.be/MeehTBBJ8y4 (file: [docs/FormSaathi-demo.mp4](docs/FormSaathi-demo.mp4))
- Live demo: https://formsaathi-api.onrender.com, hosted on Render from [render.yaml](render.yaml)
- Pitch deck: [docs/FormSaathi-Pitch-Deck.pdf](docs/FormSaathi-Pitch-Deck.pdf) ([HTML source](docs/pitch-deck.html))
- Demo video script: [docs/demo-video-script.md](docs/demo-video-script.md)
