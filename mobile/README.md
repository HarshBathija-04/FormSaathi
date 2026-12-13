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
