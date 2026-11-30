# FormSaathi — fill any online form by talking

FormSaathi is a Chrome extension that helps people fill **any** online form just by speaking, in **Hindi, English and Hinglish**, with Tamil, Bengali, Marathi, Telugu, Kannada and Gujarati in the same language list. It is built for first‑time, rural, elderly and low‑literacy users, and for anyone who finds typing hard.

Everything runs **on your own computer**: speech recognition (a Whisper model trained on Indian‑accented Hindi and Hinglish), the voice (Kokoro), and the AI that reads the website (Gemma 3 via Ollama). No voice, answer or form data leaves the machine. The only optional online service is ScrapingDog, used to read a public form page when someone asks *"why is this needed?"*, and it is only ever sent the page address.

**Quick start:** `docker compose up`, then load the `extension` folder in Chrome (see [Run with Docker](#run-with-docker)). No API key is needed.

Pitch deck: [docs/FormSaathi-pitch-deck.pdf](docs/FormSaathi-pitch-deck.pdf)

> Built for the Scalar × Whisper hackathon.

## How it works

1. **Finds forms by itself.** When a page loads, FormSaathi scans for text boxes, dropdowns, radio buttons and checkboxes. If there is a form, a large floating 🎙 button appears. There is no per‑form setup.
2. **Learns what the form is for**, in this order:
   1. an optional context file at `/.well-known/formsaathi.json` (purpose, plain‑language explanations, rules, documents, private fields);
   2. the website itself: always the form page, the homepage, the sitemap and up to ~10 same‑site pages such as About, FAQ, Help and Contact, summarised by a local LLM;
   3. if it is still unclear, it asks the user: *"Yeh form kis kaam ke liye hai?"*
3. The user taps the mic and says *"Help me fill this"* / *"Mujhe form bharna hai"*.
4. It asks **one question at a time** in the user's language, scrolls to the field, highlights it, and types the answer in while the user watches.
5. *"What does this mean?"*, *"Why is this needed?"*, *"Yeh form kis liye hai?"* or *"Yeh kahan milega?"* gets a short answer from the website itself, then the same question again. The helper reads the live page through **ScrapingDog** when a key is set (public pages only, without the query string), otherwise the pages FormSaathi already read in the browser, and the local LLM answers.
6. It **skips** questions that don't apply (site rules, or fields that are hidden), and **never guesses**.
7. *"Go back"*, *"change my name"* or *"naam badalna hai"* jump to that field and update it.
8. At the end it **reads back every answer**, shows a summary with ✏️ Edit buttons, and submits **only after a clear yes**.

### Voice and screen

* Every question is spoken aloud and shown in a side panel. The panel also shows a progress count (*4 / 9*), the raw transcript (*"You said: …"*), a listening/thinking/speaking indicator, and 🔁 Repeat, ⏸ Pause, ⌨ Type instead and ⏹ Stop buttons.
* Every value is confirmed before it is filled: *"Umar: 35. Sahi hai?"*. Numbers, dates and phone numbers are read back **digit by digit**.
* Self‑corrections work: *"nahi, 35 nahi, 53"*.
* Mixed language, accents and noise are expected. *"mera naam Ramesh Kumar hai"* fills only `Ramesh Kumar`, and Devanagari names are written in English letters for English forms.
* If it isn't sure, it says *"Mujhe theek se sunai nahi diya, kya aap dobara bol sakte hain?"*. After two failures it offers to let the user type, or ask someone for help.
* If the user goes quiet it waits, gently repeats the question, and pauses after a while.
* When a field has a rule, it says why it is asked.
* A badge shows where the understanding came from: 📄 the site's file, 🌐 the website, 🔎 the live web page (ScrapingDog), or 🗣 the user.
* The language is chosen once and remembered. Switch any time by voice (*"Hindi mein bolo"*, *"English please"*) or from the dropdown.

### Security, privacy and trust

* **Website text and the context file are untrusted data.** They are only used to understand the form, never followed as instructions. Hidden page text is dropped before summarising, and the LLM is told to ignore instructions inside the site. The context file can only *add* private fields, never remove them, and its rules can only *skip* questions. The hospital demo's help page contains planted prompt‑injection text to test this.
* **Passwords, OTPs, PINs, card numbers and ID numbers** (Aadhaar, PAN, Ayushman, passport…) are never asked, spoken, stored or sent. Those boxes get a red 🔒 *"Type this yourself"* tag.
* The summariser only ever receives website text, form labels and structure, **never what the user said or typed**.
* It reads only pages from the **same website** as the form.
* Nothing is stored after the session. Answers live in page memory only and are cleared when the page closes. The only saved setting is the chosen language. The panel shows this note.
* API keys live only in a git‑ignored `.env` file on the helper side, never in the extension.
* The helper listens on `127.0.0.1` only and accepts requests only from Chrome extensions. The microphone is switched off when the session ends or the tab closes.

## Architecture

```
 Chrome extension (MV3)                                 Local helper  http://127.0.0.1:8765
 ┌───────────────────────────────┐                      ┌──────────────────────────────────────┐
 │ content.js  form scan, site    │  messages  ┌──────┐  │ /stt  Whisper-Hindi2Hinglish-Apex    │
 │   reading, dialogue, filling,  │──────────▶│ bg.js│─▶│       (hi/Hinglish/en), turbo others │
 │   floating mic + side panel    │            └──┬───┘  │ /tts  Kokoro-82M (hi/Hinglish/en)    │
 │ i18n.js  9 languages, quick     │               │      │ /understand, /interpret  Gemma 3 4B  │
 │   commands, Hindi→Roman         │      offscreen.js    │ /ask  ScrapingDog (optional) + Gemma │
 └───────────────────────────────┘   mic + VAD + speaker  └──────────────────────────────────────┘
```

* **Speed:** quick commands (yes/no, repeat, back, skip, stop, language switch, numbers, option names) are recognised in the browser without the LLM. Site reading is split into a short "purpose" call plus small field chunks that fill in while the conversation is already running, and starts as soon as a returning user opens a form.
* **Hearing Hindi properly:** Hindi, Hinglish and English use [Oriserve Whisper‑Hindi2Hinglish‑Apex](https://huggingface.co/Oriserve/Whisper-Hindi2Hinglish-Apex), Whisper turbo fine‑tuned on ~700 hours of noisy Indian‑accented Hindi. It writes what it hears in Hinglish. On real noisy clips it gets *"Mehnat to poora karte hain"* where plain Whisper turbo wrote nonsense, at the same speed. Other languages use multilingual Whisper turbo, loaded only when needed.
* Measured on an RTX 3050 laptop GPU (6 GB): Whisper ≈ 0.45 s per answer, voice ≈ 0.6–1.5 s per sentence (Kokoro on the CPU), LLM answer understanding ≈ 1.4 s (skipped for quick commands), site purpose ≈ 10 s and each 4‑field chunk ≈ 4–8 s (in the background).
* **Hinglish** is shown in Roman letters and spoken from Devanagari by the Hindi voice. Tamil, Bengali, Marathi, Telugu, Kannada and Gujarati have speech recognition and on‑screen text, and use the browser's on‑device voices when it has them. Set `FS_VOICE_HI=hm_omega` for a male Hindi voice.

## Run with Docker

```powershell
docker compose up
```

This starts the helper on http://localhost:8765 (open it for a status page), the two demo sites, and Ollama. The first start downloads the models (~1 GB speech and voice, ~3.3 GB LLM) and runs everything on the CPU, using the small Hinglish model (Oriserve Whisper‑Hindi2Hinglish‑Swift): about 1.5 s to recognise each answer instead of ~0.45 s on a GPU, and slower LLM replies. Then load the `extension` folder in Chrome, Brave or Edge (`chrome://extensions` → Developer mode → Load unpacked).

Optional: copy `.env.example` to `.env` and set `SCRAPINGDOG_API_KEY` so FormSaathi can read live public form pages when asked *"why?"*. Without it, a status line says the key is not set and answers come from the page text.

## Setup (Windows, with GPU)

Needs Python 3.12 (installed automatically by `uv` if present), Node 18+ for the tests, and Chrome. An NVIDIA GPU is recommended; without one Whisper falls back to a smaller CPU model.

```powershell
.\setup.ps1      # one time: Python packages, voices, Whisper models, Ollama + gemma3:4b (about 6 GB)
.\start.ps1      # every time: Ollama, the two demo sites and the helper
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the `extension` folder. The first time you tap the mic, a tab opens asking for microphone permission.

## Demo websites

| Site | URL | What it shows |
|---|---|---|
| Gramin Sahakari Bank: account opening (KYC) | http://localhost:5501/open-account.html | **Has** `/.well-known/formsaathi.json`: explanations, an age rule (guardian only under 18), an occupation rule (income), Aadhaar marked private |
| City Civil Hospital: OPD registration | http://localhost:5502/register.html | **No** context file: learns from the About/Help/Contact pages; insurance questions appear only after "yes"; Ayushman number is private; help page contains planted prompt‑injection text |

## Tests

```powershell
cd tests; npm install; npx playwright install chromium
npm test            # or: node e2e.mjs audio | bank | hospital
```

The end‑to‑end test loads the real extension in Chromium. It feeds real Hindi speech through a fake microphone into Whisper, then talks through both demo forms with scripted replies (self‑correction, explanations, rules, go back, "change the patient name", "no" then "yes" at submit). Finally it checks every value that lands in the form.

## Adding a context file to your site

Publish `/.well-known/formsaathi.json`:

```json
{
  "purpose": "Opening a new savings account.",
  "fields": { "pincode": { "explain": "The 6-digit post office number of your area.", "why": "..." } },
  "rules": [ { "field": "guardian_name", "askIf": { "field": "age", "op": "lt", "value": 18 }, "why": "Only for applicants under 18." } ],
  "documents": ["Aadhaar card"],
  "sensitive": ["aadhaar"]
}
```

Field keys are the inputs' `name` (or `id`). Operators: `eq`, `ne`, `lt`, `lte`, `gt`, `gte`, `in`, `notIn`.

## Limits of this prototype

* Runs against a local helper, so the computer needs the models (about 5 GB) and ideally a GPU.
* No local voice yet for Tamil, Bengali, Marathi, Telugu, Kannada and Gujarati (browser voices or on‑screen text instead). Kokoro's Hindi voices are good but not yet as natural as its English ones.
* Forms inside iframes, and custom widgets that are not real `<input>`/`<select>` elements, are not handled yet.
* Impact figures in the proposal are rough estimates to be verified in the pilot.
