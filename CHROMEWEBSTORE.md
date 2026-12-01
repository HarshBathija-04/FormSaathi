# Chrome Web Store Listing — FormSaathi

> Last Updated: 2026-11-30

Everything needed for the Chrome Developer Dashboard, in one place. Lines marked **TODO** must be filled in before submitting.

## Store Listing

**Extension Name**
FormSaathi — fill any form by talking

**Short Description** (106 / 132 characters)
Voice assistant that helps you fill any online form in Hindi, English, Hinglish and more Indian languages.

**Detailed Description**

FormSaathi fills online forms with you, by voice, in your own language.

It asks one simple question at a time, in Hindi, English, Hinglish, Tamil, Bengali, Marathi, Telugu, Kannada or Gujarati, and writes your answer into the form for you. It reads it back so you can check it, and shows you every answer before anything is submitted.
If you are not sure what a question means, just ask: "What is this?", "Why do they need it?", "Where do I find it?" or "Is it compulsory?". FormSaathi explains, using the website's own help pages.
If an answer looks wrong, for example a mobile number with only 9 digits, it tells you what is missing.
Names can be spelled letter by letter, and are written the way they are usually spelled.

How to use it:
1. Open any page with a form.
2. Tap the orange mic in the corner.
3. Answer each question by speaking, tapping a choice, or typing.
4. Check your answers, then submit.

Privacy: your answers are written into the form on the page and are not stored. When FormSaathi doesn't understand what you said, it sends just those words to its server's AI to understand them (long numbers hidden, never secret fields), and they are not saved. FormSaathi never asks for passwords, OTPs, card or Aadhaar numbers: it tells you to type those into the form yourself, and does not listen to them. To explain the form, it sends only the page's own text and the form's question labels to the FormSaathi server.

Help and feedback: TODO support URL or email.

**Category**
Accessibility

**Single Purpose**
Helps people fill in web forms by speaking, in Indian languages.

**Primary Language**
English (the assistant itself speaks 9 Indian languages)

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon | 128×128 PNG | ✅ Ready | `extension/icons/128.png` |
| Screenshot 1 | 1280×800 | ⬜ Not created | |
| Screenshot 2 | 1280×800 | ⬜ Not created | |
| Screenshot 3 | 1280×800 | ⬜ Not created | |
| Small Promo Tile | 440×280 | ⬜ Not created | |
| Marquee Promo Tile | 1400×560 | ⬜ Not created | |

### Screenshot Notes
1. The bank demo form with the panel open, mid-conversation in Hindi, a field highlighted on the page.
2. A "why do I need this?" question being answered from the website's help text.
3. The review card before submitting, with an "Incomplete answer" warning on a 9-digit mobile number.
4. A secret field (Aadhaar): the lock message telling the person to type it themselves.

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `storage` | permissions | Remembers the person's chosen language, speaking speed and (optionally) their own FormSaathi server address. Form answers are never stored. |
| `http://localhost/*`, `http://127.0.0.1/*` | host_permissions | Lets the extension reach a FormSaathi server running on the same computer, which reads the website's help pages and writes plain-language explanations of each form question. |
| `https://*/*`, `http://*/*` | optional_host_permissions | Not granted at install. Requested only for the single server address a person types into the popup (for example a hosted FormSaathi server), and only that origin is requested. |
| Content script on `http://*/*`, `https://*/*` | content_scripts | Forms can be on any website. The script looks for a form with at least two fields and only then shows the mic button; on pages without a form it stops checking after 2 minutes. It does nothing else until the person taps the mic. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** Yes — website content and the page address, only after the person starts the assistant.

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personally identifiable info | Only when FormSaathi can't understand a spoken answer: those words (long numbers masked) | Yes, to the FormSaathi server, not stored or logged | Understanding what the person meant | The AI provider the server uses (Groq) |
| Health info | No | No | — | No |
| Financial info | No | No | — | No |
| Authentication info | No — passwords, OTPs, PINs and ID numbers are never asked for or listened to | No | — | No |
| Personal communications | Voice is turned into text by Chrome's built-in speech recognition | Yes, by Chrome itself (Google's speech service), not by FormSaathi | Understanding spoken answers | Google (Chrome's speech service) |
| Location | No | No | — | No |
| Web history | Page address (origin and path, query string removed) | Yes, to the FormSaathi server | Knowing which form to explain | The AI provider the server uses (Groq), as part of the page text |
| User activity | No | No | — | No |
| Website content | Visible page text (up to 6,000 characters), title, heading, form question labels and options (never their values), up to 150 same-site links, and text from up to 10 public same-site help pages | Yes, to the FormSaathi server | Writing plain-language explanations of each question | The AI provider the server uses (Groq) and the page reader it uses (Scrapingdog) |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL**
TODO — publish a page that says the same as the table above, in the same words as the popup's privacy note. It must also say how long the server keeps page text (today: explanations are cached in memory for up to 30 minutes and site pages for up to 6 hours; nothing is written to disk), and name Groq and Scrapingdog with links to their privacy policies.

## Distribution

**Visibility**: TODO (Unlisted is a good first step while testing)
**Regions**: India first, or all regions

## Developer Info

**Publisher Name**: TODO
**Contact Email**: TODO
**Support URL / Email**: TODO (GitHub Issues works: https://github.com/HarshBathija-04/FormSaathi/issues)
**Homepage URL**: TODO (the landing page, once hosted)

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 0.1.0 | 2026-11-30 | First version: voice form filling in 9 Indian languages, field explanations, answer checks, secret-field protection | Draft |

## Review Notes

### Before submitting
- The default server is `http://localhost:8080`, which a store user won't have. Host the server on HTTPS and make that the default (in `extension/background.js` and `extension/content/core.js`), and add its origin to `host_permissions`. Without a server the extension still works, using only the form's own labels.
- Give reviewers a test URL: a hosted copy of the Gramin Bank demo form, with the server running.

### Known Issues / Limitations
- The microphone permission is asked for per website, because speech recognition runs on the page. A site whose Permissions-Policy blocks the microphone can still be used by typing or tapping choices.
- Speech recognition needs an internet connection (it is Chrome's own service).

### Rejection History
None yet.
