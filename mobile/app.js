// Shared by every app page: offline support, and on form pages the same FormSaathi voice assistant the extension uses.
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/app/sw.js", { scope: "/app/" });
const form = document.querySelector("form");
if (form) {
  // answers go to the result page through this tab's memory only: never in a URL, a log or a cache
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    sessionStorage.setItem("formsaathi.filled", JSON.stringify([...new FormData(form)]));
    location.href = "/app/done";
  });
  const s = document.createElement("script");
  s.src = "/ext/demo-loader.js"; // loads extension/content/*.js unchanged: one voice assistant for extension and app
  document.body.appendChild(s);
}
