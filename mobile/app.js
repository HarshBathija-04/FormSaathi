// Shared by every app page: offline support, the FormSaathi voice assistant on form pages, and kiosk mode.
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/app/sw.js", { scope: "/app/" }).catch(() => {});

// Kiosk (shared reception-desk screen): set once by /app/kiosk, kept for this tab only
const KIOSK = sessionStorage.getItem("formsaathi.kiosk") === "1";
if (KIOSK) {
  document.documentElement.classList.add("kiosk");
  // someone walked away: after 2 idle minutes, wipe their answers and go back to the start screen
  let idle;
  const reset = () => { clearTimeout(idle); idle = setTimeout(() => { sessionStorage.removeItem("formsaathi.filled"); location.href = "/app/kiosk"; }, 120000); };
  ["pointerdown", "keydown"].forEach((e) => addEventListener(e, reset, true));
  if (!/\/kiosk$/.test(location.pathname)) reset();
}

// Loads the same scripts as the extension (extension/content/*.js) once the page's form exists.
function startAssistant() {
  const form = document.querySelector("form");
  if (!form || form.dataset.fs) return;
  form.dataset.fs = "1";
  // answers go to the result page through this tab's memory only: never in a URL, a log or a cache
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    sessionStorage.setItem("formsaathi.filled", JSON.stringify([...new FormData(form)]));
    location.href = "/app/done";
  });
  window.FORMSAATHI_PROMPT = true; // show "Form detected — fill it by speaking?" instead of opening straight away
  const s = document.createElement("script");
  s.src = "/ext/demo-loader.js";
  document.body.appendChild(s);
}
startAssistant();
