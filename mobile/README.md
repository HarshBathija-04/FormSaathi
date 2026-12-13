# FormSaathi smartphone app

An installable web app (PWA) for phones. It runs the same voice assistant as the Chrome extension: the form pages load `extension/content/*.js` through `/ext/demo-loader.js`, so a fix in the extension is a fix here too.

Run the server (`cd server && npm start`) and open http://localhost:8080/app/ on a phone or in Chrome's mobile view. On the hosted site it is at `https://formsaathi-api.onrender.com/app/`. Chrome offers "Install app" (Android) once the page is served over HTTPS.

- `index.html`: pick a form
- `bank.html`, `hospital.html`: sample forms, filled by voice or typing
- `done.html`: the filled form, ready to print or save as PDF (answers pass through this tab's sessionStorage only)
