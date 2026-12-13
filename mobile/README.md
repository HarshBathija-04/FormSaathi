# FormSaathi smartphone app

An installable web app (PWA) for phones. It runs the same voice assistant as the Chrome extension: the form pages load `extension/content/*.js` through `/ext/demo-loader.js`, so a fix in the extension is a fix here too.

Run the server (`cd server && npm start`) and open http://localhost:8080/app/ on a phone or in Chrome's mobile view. On the hosted site it is at `https://formsaathi-api.onrender.com/app/`. Chrome offers "Install app" (Android) once the page is served over HTTPS.

- `index.html`: pick a form
- `bank.html`, `hospital.html`: sample forms, filled by voice or typing
- `done.html`: the filled form, ready to print or save as PDF (answers pass through this tab's sessionStorage only)
- `scan.html`: photograph a paper form; `/api/digitize` (server/src/digitize.js, Groq vision, needs `GROQ_API_KEY`) turns it into questions in about 2 seconds, then FormSaathi asks them by voice. "Use the sample paper form" works with no key. Print `paper-form.html` to have a real paper form to scan.

## Kiosk (touchscreen at a reception desk)

Open http://localhost:8080/app/kiosk. It forgets the last person's language and answers, uses bigger touch targets, prints the filled form automatically, then returns to the start screen. Answers are wiped after printing or after 2 minutes without a touch.

To print with no dialog and lock the screen to FormSaathi, start Chrome like this (Windows):

    chrome.exe --kiosk --kiosk-printing --use-fake-ui-for-media-stream http://localhost:8080/app/kiosk

`--kiosk-printing` sends the page straight to the default printer. `--use-fake-ui-for-media-stream` allows the mic without a prompt; use it only on a dedicated kiosk machine.

## Explain a document

`explain.html`: photograph a letter, bill or notice; `/api/explain` (Groq vision) explains it in plain words in the chosen language (what it is, key amounts and dates, what to do) and reads it aloud. The photo is not stored.

## Digital signature

`done.html` computes a SHA-256 fingerprint of exactly what is printed (form title, each question and answer) in the browser and sends only that fingerprint to `/api/sign`, which signs `fingerprint.time` with an Ed25519 key (`server/src/sign.js`). The signature block is printed with the form. "Check signature" recomputes the fingerprint and calls `/api/verify`; "Try changing an answer" lets you edit a value to show that the check then fails. The public key is at `/api/public-key`. Set `FORMSAATHI_SIGNING_KEY` (an Ed25519 private key in PEM) on the server so signatures survive restarts; without it a new key is made at every start.

## What is stored

Scanned forms keep only the blank template (title and questions) on the device, for reuse; never on the kiosk. Answers live only in the tab's sessionStorage until the result page, and the kiosk wipes them after printing or 2 idle minutes.

## Form template library (data architecture)

```
phone / kiosk camera ──photo──▶ /api/digitize ──▶ Groq vision ──▶ questions + form details
                                     │                              (who issues it, purpose, documents)
                                     ▼
                     SQLite `templates` table (server/src/templates.js)
                     title · questions · organisation · purpose · documents · help · verified
                     ── no column for answers; conversations are never written anywhere ──
                                     ▲
 company view (/app/company) ──edit details / "Fill from our website"──┘
                                     (Scrapingdog reads the site, Groq turns it into details)
```

- Every scan adds the blank form to the shared library (the same form scanned again just counts up). Everyone can pick it from "Form library" on the scan page without a photo, and sees the company's notes before the questions start.
- Company edits need `FORMSAATHI_ADMIN_KEY` (sent as `X-Admin-Key`); with no key set, only the server's own machine may edit.
- What a person says or types, their answers, and live-mode camera frames are used in memory for one reply and never stored.
- Database file: `server/data/formsaathi.db`, or `FORMSAATHI_DB`. On Render's free plan the disk resets on each deploy: attach a disk or move to a hosted database before relying on it.

## Live mode

`live.html`: the camera stays on and the mic keeps listening. Each time the person finishes a sentence, the current frame and what they said go to `/api/live` (Groq vision, about one second) and the reply is spoken. Talking over FormSaathi, or tapping the button, stops it mid-sentence so the person can carry on, like a video call. Shortcut: this is turn by turn with fast replies, not a streaming audio model.
