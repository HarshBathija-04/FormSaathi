// FormSaathi UI — a calm, voice-first assistant panel docked on the right (full screen on phones).
// Hierarchy: brand header → form title + progress → conversation → quick replies → mic → text input → privacy.
// Lives in a closed Shadow DOM so host pages can't restyle it or read what the user says.
(() => {
  const FS = window.FS;
  if (FS.ui) return;
  const { t, LANGS } = FS.i18n;
  const W = 400; // desktop panel width (px)

  // ---------- Lucide icons (inlined, no dependency) ----------
  const I = {
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    languages: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
    volumeX: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/>',
    pause: '<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    skip: '<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" x2="19" y1="5" y2="19"/>',
    alert: '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
    lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    bulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
    restart: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    keyboard: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="M6 8h.01"/><path d="M10 8h.01"/><path d="M14 8h.01"/><path d="M18 8h.01"/><path d="M8 12h.01"/><path d="M12 12h.01"/><path d="M16 12h.01"/><path d="M7 16h10"/>',
    power: '<path d="M18.36 6.64A9 9 0 1 1 5.64 6.64"/><line x1="12" x2="12" y1="2" y2="12"/>',
    gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    loader: '<path d="M21 12a9 9 0 1 1-6.219-8.56"/>',
  };
  const icon = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${I[n]}</svg>`;

  const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; margin: 0; }
  .wrap, button, input, select { font-family: Figtree, Inter, "Noto Sans", "Noto Sans Devanagari", "Noto Sans Tamil", "Noto Sans Bengali", "Noto Sans Telugu", "Noto Sans Kannada", "Noto Sans Gujarati", system-ui, "Segoe UI", Roboto, sans-serif; }
  button { font: inherit; cursor: pointer; }
  [hidden] { display: none !important; }
  .ic { flex: none; display: block; }
  .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
  :focus-visible { outline: 3px solid #1A1A1A; outline-offset: 2px; }

  /* launcher */
  .launch { position: fixed; right: 16px; bottom: 16px; display: flex; flex-direction: row-reverse; align-items: center; gap: 12px; z-index: 3; }
  .fab { width: 64px; height: 64px; border-radius: 50%; border: 1px solid #1A1A1A; background: #FF6C4C; color: #1A1A1A; display: grid; place-items: center;
    box-shadow: 0 4px 12px rgba(26,26,26,.25); }
  .fab:hover { background: #FF8466; }
  .pill { background: #FFFDF9; color: #1A1A1A; border: 1px solid #E4E4D0; padding: 8px 14px; border-radius: 999px; font-size: 15px; font-weight: 600;
    box-shadow: 0 2px 8px rgba(26,26,26,.1); max-width: 240px; }

  /* panel */
  .wrap { position: fixed; top: 0; right: 0; width: ${W}px; height: 100vh; height: var(--fs-h, 100dvh); max-width: 100vw;
    background: #FFFFEB; color: #1A1A1A; display: flex; flex-direction: column; border-left: 1px solid #E4E4D0;
    box-shadow: -4px 0 16px rgba(26,26,26,.08); transform: translateX(105%); transition: transform .22s ease; z-index: 2; font-size: 16px; line-height: 1.5; }
  .wrap.open { transform: none; }

  /* header */
  .hd { background: #FFFFEB; border-bottom: 1px solid #E4E4D0; padding: 8px 8px 8px 16px; display: flex; align-items: center; gap: 4px; position: relative; }
  .logo { width: 40px; height: 40px; border-radius: 50%; background: #FF6C4C; color: #1A1A1A; display: grid; place-items: center; flex: none; margin-right: 6px; }
  .brand { flex: 1; min-width: 0; }
  .name { font-family: "EB Garamond", Garamond, Georgia, "Times New Roman", serif; font-size: 25px; font-weight: 500; letter-spacing: -.02em; line-height: 1.1; color: #1A1A1A; }
  .name span { color: inherit; }
  .sub { font-size: 12.5px; color: #5C5C55; line-height: 1.25; overflow-wrap: anywhere; }
  .lang { position: relative; display: flex; align-items: center; height: 48px; border: 1px solid #D3D3BC; border-radius: 999px; padding: 0 10px; gap: 2px; margin-right: 4px; color: #1A1A1A; background: #FFFDF9; }
  .lang:focus-within { outline: 3px solid #1A1A1A; outline-offset: 2px; }
  .lang select { appearance: none; border: 0; background: transparent; font-size: 15px; font-weight: 600; color: #1A1A1A; padding: 0 2px; height: 46px; max-width: 84px; cursor: pointer; outline: none; }
  .ib { width: 48px; height: 48px; border-radius: 50%; border: 0; background: transparent; color: #3A3A36; display: grid; place-items: center; flex: none; }
  .ib:hover { background: #F4F4E0; }

  .menu { position: absolute; top: 60px; right: 8px; width: 280px; background: #FFFDF9; border: 1px solid #E4E4D0; border-radius: 16px;
    box-shadow: 0 12px 32px rgba(26,26,26,.16); padding: 12px; z-index: 5; display: flex; flex-direction: column; gap: 8px; }
  .mlabel { font-size: 12px; font-weight: 500; text-transform: uppercase; letter-spacing: .08em; color: #5C5C55; display: flex; align-items: center; gap: 8px; padding: 4px 4px 0; }
  .seg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; background: #E4E4D0; border-radius: 999px; padding: 4px; }
  .seg button { min-height: 44px; border: 0; border-radius: 999px; background: transparent; font-size: 14px; font-weight: 600; color: #3A3A36; }
  .seg button[aria-checked="true"] { background: #FFFDF9; color: #1A1A1A; box-shadow: 0 1px 3px rgba(26,26,26,.15); }
  .mi { min-height: 48px; display: flex; align-items: center; gap: 12px; border: 0; background: transparent; border-radius: 12px; padding: 0 12px; font-size: 15px; color: #1A1A1A; text-align: left; }
  .mi:hover { background: #F4F4E0; }
  .mi.danger { color: #B91C1C; }
  .dev { border-top: 1px solid #E4E4D0; padding-top: 8px; font-size: 13px; color: #5C5C55; }
  .dev summary { min-height: 40px; display: flex; align-items: center; gap: 8px; cursor: pointer; font-weight: 600; list-style: none; padding: 0 4px; }
  .dev summary::-webkit-details-marker { display: none; }
  .dev ul { padding: 4px 8px 4px 28px; display: flex; flex-direction: column; gap: 4px; }

  /* form title + progress */
  .formbar { background: #FFFFEB; border-bottom: 1px solid #E4E4D0; padding: 8px 16px 12px; }
  .frow { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
  .fname { font-size: 15px; font-weight: 700; color: #1A1A1A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .step { font-size: 13px; font-weight: 600; color: #5C5C55; white-space: nowrap; }
  .bar { height: 6px; background: #E4E4D0; border-radius: 99px; overflow: hidden; margin-top: 8px; }
  .bar i { display: block; height: 100%; width: 0; background: #FF6C4C; border-radius: 99px; transition: width .3s ease; }

  /* conversation */
  .chat { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #D3D3BC transparent; padding: 16px; display: flex; flex-direction: column; gap: 12px; overscroll-behavior: contain; }
  .grp { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; animation: rise .18s ease; }
  @keyframes rise { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
  .b { max-width: 88%; padding: 12px 16px; border-radius: 16px; font-size: 17px; line-height: 1.5; word-break: break-word; }
  .bot .b { background: #FFFDF9; border: 1px solid #E4E4D0; color: #1A1A1A; border-top-left-radius: 4px; }
  .bot.old .b { color: #5C5C55; font-size: 16px; }
  .bot .b.lock { background: #FFE3D9; border-color: #FFC4B3; display: flex; gap: 8px; }
  .bot .b.lock .ic { color: #A3341B; margin-top: 3px; }
  .bot .b.warn { background: #FFF1EE; border: 1px solid #F2B8AA; color: #1A1A1A; display: flex; gap: 8px; }
  .bot .b.warn .ic { color: #B42318; margin-top: 3px; }
  .bot .b.warn strong { display: block; color: #B42318; font-weight: 700; margin-bottom: 2px; }
  .row.bad .v.bad { color: #B42318; text-decoration: underline wavy #F2B8AA; text-underline-offset: 4px; }
  .row .err { display: flex; gap: 6px; align-items: flex-start; margin-top: 4px; font-size: 13.5px; line-height: 1.4; color: #8E1B12; }
  .row .err .ic { margin-top: 2px; flex: none; }
  .bot .b.hint { background: #F4F4E0; border: 0; font-size: 15px; color: #3A3A36; display: flex; gap: 8px; }
  .bot .b.hint .ic { color: #5C5C55; margin-top: 2px; }
  .again { min-height: 48px; display: inline-flex; align-items: center; gap: 8px; border: 0; background: transparent; color: #1A1A1A; font-size: 15px; font-weight: 600; padding: 0 12px; border-radius: 999px; }
  .again:hover { background: #F0D7FF; }
  .me { align-items: flex-end; }
  .me .b { background: #034F46; color: #FFFFEB; border-top-right-radius: 4px; }
  .me.live .b { background: #F0D7FF; color: #1A1A1A; font-style: italic; }

  .card { align-self: stretch; background: #FFFDF9; border: 1px solid #E4E4D0; border-radius: 16px; padding: 8px 16px 16px; }
  .card h3 { font-family: "EB Garamond", Garamond, Georgia, serif; font-size: 21px; font-weight: 500; letter-spacing: -.01em; padding: 8px 0; display: flex; align-items: center; gap: 8px; color: #1A1A1A; }
  .card.stale .act, .card.stale .submit { display: none; }
  .row { display: flex; align-items: center; gap: 12px; padding: 8px 0; border-top: 1px solid #F4F4E0; }
  .row .tx { flex: 1; min-width: 0; }
  .row .l { font-size: 13px; color: #5C5C55; }
  .row .v { font-size: 16px; font-weight: 600; word-break: break-word; }
  .row .v.emp { color: #6B6B63; font-weight: 400; font-style: italic; }
  .row .v.lock { color: #8A2A14; display: flex; align-items: center; gap: 6px; font-weight: 600; }
  .act { min-height: 48px; min-width: 48px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid #D3D3BC;
    background: #FFFDF9; border-radius: 999px; padding: 0 14px; font-size: 14px; font-weight: 600; color: #1A1A1A; flex: none; }
  .act:hover { background: #F0D7FF; border-color: #1A1A1A; }
  .submit { margin-top: 12px; width: 100%; min-height: 52px; border: 0; border-radius: 999px; background: #034F46; color: #FFFFEB; font-size: 17px; font-weight: 700;
    display: flex; align-items: center; justify-content: center; gap: 8px; }
  .submit:hover { background: #023B34; }

  /* bottom area */
  .foot { background: #FFFDF9; border-top: 1px solid #E4E4D0; padding: 12px 16px; padding-bottom: max(12px, env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 12px; }
  .quick { display: flex; flex-wrap: wrap; gap: 8px; }
  .quick:empty { display: none; }
  .qr { min-height: 48px; padding: 0 18px; border-radius: 999px; font-size: 16px; font-weight: 600; display: inline-flex; align-items: center; gap: 8px; }
  .qr.primary { background: #F0D7FF; color: #1A1A1A; border: 1px solid #1A1A1A; }
  .qr.primary:hover { background: #E6C2FB; }
  .qr.secondary { background: #FFFDF9; color: #1A1A1A; border: 1px solid #D3D3BC; }
  .qr.secondary:hover { border-color: #1A1A1A; }
  .qr.ghost { background: transparent; color: #3A3A36; border: 2px solid transparent; padding: 0 12px; }
  .qr.ghost:hover { background: #F4F4E0; }

  .voice { display: flex; align-items: center; gap: 16px; }
  .mic { position: relative; width: 64px; height: 64px; border-radius: 50%; border: 0; flex: none; display: grid; place-items: center; color: #1A1A1A; background: #FF6C4C;
    transition: background .2s; }
  .mic:hover { filter: brightness(1.08); }
  .mic .st { display: none; }
  .mic.idle .st.mic-i, .mic.listening .st.mic-i, .mic.paused .st.play-i, .mic.error .st.alert-i, .mic.processing .st.load-i, .mic.speaking .st.wave-i { display: grid; place-items: center; }
  .mic.listening { background: #034F46; color: #FFFFEB; }
  .mic.listening::after { content: ""; position: absolute; inset: -6px; border-radius: 50%; border: 3px solid #034F46; animation: ring 1.4s ease-out infinite; }
  @keyframes ring { from { transform: scale(.92); opacity: .9; } to { transform: scale(1.18); opacity: 0; } }
  .mic.processing { background: #FFA946; color: #1A1A1A; }
  .mic.processing .load-i svg { animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .mic.speaking { background: #F0D7FF; color: #1A1A1A; }
  .mic.paused { background: #E4E4D0; color: #1A1A1A; }
  .mic.error { background: #FFFDF9; color: #B91C1C; border: 2px solid #B91C1C; }
  .wave-i { display: flex; gap: 3px; align-items: center; height: 24px; }
  .wave-i i { width: 4px; height: 8px; border-radius: 4px; background: currentColor; animation: wv 1s ease-in-out infinite; }
  .wave-i i:nth-child(2) { animation-delay: .15s } .wave-i i:nth-child(3) { animation-delay: .3s } .wave-i i:nth-child(4) { animation-delay: .45s }
  @keyframes wv { 0%,100% { height: 6px } 50% { height: 22px } }
  .mic.speaking .st.wave-i { display: flex; }
  .vtext { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
  .vlabel { font-size: 17px; font-weight: 700; color: #1A1A1A; }
  .vlabel.err { font-size: 15px; font-weight: 600; color: #B91C1C; }
  .vctrl { display: flex; flex-wrap: wrap; gap: 4px; }
  .vctrl:empty { display: none; }
  .vb { min-height: 40px; display: inline-flex; align-items: center; gap: 6px; border: 1px solid #D3D3BC; background: #FFFDF9; color: #1A1A1A; border-radius: 999px; padding: 0 14px; font-size: 14px; font-weight: 600; }
  .vb:hover { background: #FFFFEB; }

  .type { display: flex; align-items: center; gap: 8px; background: #FFFFEB; border: 1px solid #D3D3BC; border-radius: 999px; padding: 0 4px 0 18px; }
  .type:focus-within { border-color: #1A1A1A; box-shadow: 0 0 0 2px rgba(26,26,26,.18); }
  .type input { flex: 1; min-width: 0; border: 0; background: transparent; font-size: 16px; height: 48px; color: #1A1A1A; outline: none; }
  .type input::placeholder { color: #6B6B63; }
  .send { width: 44px; height: 44px; border-radius: 50%; border: 0; background: #1A1A1A; color: #FFFFEB; display: grid; place-items: center; flex: none; }
  .send:hover { background: #333; }

  .priv summary { min-height: 40px; display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; color: #5C5C55; cursor: pointer; list-style: none; border-radius: 10px; }
  .priv summary::-webkit-details-marker { display: none; }
  .priv summary .ic:first-child { color: #034F46; }
  .priv summary .chev { margin-left: auto; transition: transform .2s; }
  .priv[open] summary .chev { transform: rotate(180deg); }
  .priv ul { padding: 4px 0 4px 20px; display: flex; flex-direction: column; gap: 6px; font-size: 14px; color: #3A3A36; }

  @media (max-width: 760px) {
    .wrap { width: 100vw; border-left: 0; }
    .menu { width: calc(100vw - 16px); }
    .chat { padding: 12px; }
    .b { max-width: 92%; }
  }
  @media (max-width: 480px) {
    .lang > svg { display: none; }
    .lang select { max-width: 76px; }
    .name { font-size: 18px; }
    .logo { width: 36px; height: 36px; margin-right: 4px; }
  }
  @media (max-width: 360px) {
    /* the logo carries the brand; the name stays for screen readers */
    .name { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
    .quick { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
    .quick > * { flex: none; }
    .sub { display: none; }
    .lang select { max-width: 70px; }
    .hd { padding-left: 8px; }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation: none !important; transition: none !important; }
    .mic.listening::after { opacity: .6; transform: scale(1.1); }
  }
  `;

  let root, $, H = {}, lang = "hi", hint = "", live = null, lastBot = "", summaryCard = null, pushed = null;
  let state = "idle", diag = { lines: [], sources: [] };

  function mount(handlers, initialLang) {
    H = handlers; lang = initialLang;
    const host = document.createElement("div");
    host.id = "formsaathi-root";
    host.style.cssText = "position:fixed;z-index:2147483647;right:0;bottom:0;width:0;height:0;";
    document.documentElement.appendChild(host);
    root = host.attachShadow({ mode: "closed" });
    root.innerHTML = `<style>${CSS}</style>
      <div class="launch" id="launch">
        <button class="fab" id="fab">${icon("mic", 28)}</button>
        <span class="pill" id="pill" aria-hidden="true"></span>
      </div>
      <section class="wrap" id="wrap" role="region" aria-label="FormSaathi">
        <header class="hd">
          <div class="logo" aria-hidden="true">${icon("mic", 22)}</div>
          <div class="brand"><div class="name">Form<span>Saathi</span></div><div class="sub" id="sub"></div></div>
          <label class="lang" id="langWrap">${icon("languages", 18)}<span class="sr-only" id="langLbl"></span>
            <select id="lang">${Object.entries(LANGS).map(([k, v]) => `<option value="${k}" lang="${k === "hinglish" ? "hi-Latn" : k}">${v.name}</option>`).join("")}</select></label>
          <button class="ib" id="menuBtn" aria-haspopup="true" aria-expanded="false" aria-controls="menu">${icon("more")}</button>
          <button class="ib" id="close">${icon("x")}</button>
          <div class="menu" id="menu" role="menu" hidden>
            <div class="mlabel" id="speedLbl">${icon("gauge", 16)}<span></span></div>
            <div class="seg" role="radiogroup" aria-labelledby="speedLbl" id="speed">
              <button role="radio" data-rate="0.8"></button><button role="radio" data-rate="0.95"></button><button role="radio" data-rate="1.15"></button>
            </div>
            <button class="mi" id="restart" role="menuitem">${icon("restart")}<span></span></button>
            <button class="mi danger" id="end" role="menuitem">${icon("power")}<span></span></button>
            <details class="dev"><summary>${icon("info", 16)}<span>Developer info</span></summary><ul id="devList"></ul></details>
          </div>
        </header>
        <div class="formbar">
          <div class="frow"><div class="fname" id="fname"></div><div class="step" id="step"></div></div>
          <div class="bar" id="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="barFill"></i></div>
        </div>
        <div class="chat" id="chat" role="log" aria-live="polite" aria-relevant="additions"></div>
        <footer class="foot">
          <div class="quick" id="quick" role="group"></div>
          <div class="voice">
            <button class="mic idle" id="mic">
              <span class="st mic-i">${icon("mic", 28)}</span>
              <span class="st load-i">${icon("loader", 28)}</span>
              <span class="st play-i">${icon("play", 26)}</span>
              <span class="st alert-i">${icon("alert", 28)}</span>
              <span class="st wave-i" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
            </button>
            <div class="vtext"><div class="vlabel" id="vlabel"></div><div class="vctrl" id="vctrl"></div></div>
          </div>
          <form class="type" id="typeForm"><input id="typeIn" autocomplete="off" enterkeyhint="send"><button class="send" type="submit" id="send">${icon("send", 20)}</button></form>
          <details class="priv" id="priv"><summary>${icon("shield", 18)}<span id="privTitle"></span><span class="chev">${icon("chevron", 18)}</span></summary><ul id="privList"></ul></details>
        </footer>
        <div class="sr-only" id="announce" aria-live="polite"></div>
      </section>`;
    $ = (id) => root.getElementById(id);

    $("fab").onclick = () => H.onMic();
    $("mic").onclick = () => H.onMic();
    $("close").onclick = () => H.onClose();
    $("lang").onchange = (e) => H.onLang(e.target.value);
    $("typeForm").onsubmit = (e) => {
      e.preventDefault();
      const v = $("typeIn").value.trim();
      if (v) { $("typeIn").value = ""; H.onSend(v); scrollChat(true); }
    };
    // three-dot menu
    $("menuBtn").onclick = () => toggleMenu();
    $("restart").onclick = () => { toggleMenu(false); H.onRestart(); };
    $("end").onclick = () => { toggleMenu(false); H.onStop(); };
    root.querySelectorAll("#speed button").forEach((b) => { b.onclick = () => { setRate(b.dataset.rate); H.onRate(Number(b.dataset.rate)); }; });
    root.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !$("menu").hidden) { toggleMenu(false); $("menuBtn").focus(); }
    });
    root.addEventListener("click", (e) => {
      if (!$("menu").hidden && !e.composedPath().some((n) => n === $("menu") || n === $("menuBtn"))) toggleMenu(false);
    });
    // phones: keep the input above the on-screen keyboard
    if (window.visualViewport) {
      const fit = () => {
        if (window.innerWidth > 760) { $("wrap").style.removeProperty("--fs-h"); return; }
        $("wrap").style.setProperty("--fs-h", `${window.visualViewport.height}px`);
        $("wrap").style.top = `${window.visualViewport.offsetTop}px`;
      };
      window.visualViewport.addEventListener("resize", fit);
      window.visualViewport.addEventListener("scroll", fit);
    }
    setLang(lang);
    setState("idle");
  }

  function toggleMenu(force) {
    const open = force ?? $("menu").hidden;
    $("menu").hidden = !open;
    $("menuBtn").setAttribute("aria-expanded", String(open));
    if (open) renderDiag();
  }

  function setRate(r) {
    if (!root) return;
    root.querySelectorAll("#speed button").forEach((b) => b.setAttribute("aria-checked", String(Math.abs(Number(b.dataset.rate) - Number(r)) < 0.01)));
  }

  function setLang(l) {
    lang = l;
    if (!root) return;
    const T = (k) => t(l, k);
    $("lang").value = l;
    $("sub").textContent = T("subtitle");
    $("langLbl").textContent = T("language");
    $("lang").setAttribute("aria-label", T("language"));
    $("menuBtn").setAttribute("aria-label", T("menu"));
    $("close").setAttribute("aria-label", T("close"));
    $("fab").setAttribute("aria-label", T("openAssistant"));
    $("pill").textContent = T("tapToSpeak");
    $("typeIn").placeholder = T("typeHereShort");
    $("typeIn").setAttribute("aria-label", T("typeHereShort"));
    $("send").setAttribute("aria-label", T("send"));
    $("quick").setAttribute("aria-label", T("quickLabel"));
    root.querySelector("#speedLbl span").textContent = T("speed");
    const sb = root.querySelectorAll("#speed button");
    sb[0].textContent = T("slow"); sb[1].textContent = T("normal"); sb[2].textContent = T("fast");
    root.querySelector("#restart span").textContent = T("startOver");
    root.querySelector("#end span").textContent = T("endSession");
    $("privTitle").textContent = T("privacyTitle");
    const ul = $("privList");
    ul.innerHTML = "";
    for (const k of ["privacy1", "privacy2", "privacy3", "privacy4"]) { const li = document.createElement("li"); li.textContent = T(k); ul.appendChild(li); }
    setState(state, stateMsg);
  }

  // ---------- voice states ----------
  // idle | listening | processing | speaking | paused | error  ("thinking" = processing while reading the form)
  let stateMsg = "";
  function setState(s, msg = "") {
    if (!root) return;
    if (s === "thinking") { s = "processing"; msg = msg || t(lang, "readingForm"); }
    state = s; stateMsg = msg;
    const T = (k) => t(lang, k);
    const label = { idle: msg || T("tapToSpeak"), listening: T("listening"), processing: msg || T("processing"), speaking: T("speaking"),
      paused: T("tapToResume"), error: msg || T("errGeneric") }[s] || T("tapToSpeak");
    $("mic").className = "mic " + s;
    $("mic").setAttribute("aria-label", { idle: msg || T("tapToSpeak"), listening: T("pause"), processing: label, speaking: T("stopSpeaking"),
      paused: T("resume"), error: T("retry") }[s] || T("tapToSpeak"));
    $("mic").setAttribute("aria-pressed", String(s === "listening"));
    const vl = $("vlabel");
    vl.textContent = label;
    vl.className = "vlabel" + (s === "error" ? " err" : "");
    const c = $("vctrl");
    c.innerHTML = "";
    const add = (ic, key, fn) => { const b = document.createElement("button"); b.className = "vb"; b.innerHTML = icon(ic, 16); const sp = document.createElement("span"); sp.textContent = T(key); b.appendChild(sp); b.onclick = fn; c.appendChild(b); };
    if (s === "speaking") { add("pause", "pause", () => H.onPause()); add("volumeX", "stopSpeaking", () => H.onStopSpeaking()); }
    else if (s === "listening") add("pause", "pause", () => H.onPause());
    else if (s === "paused") add("play", "resume", () => H.onPause());
    else if (s === "error") { add("restart", "retry", () => H.onMic()); add("keyboard", "typeYourself", () => focusInput()); }
    if (s !== "speaking") $("announce").textContent = label; // screen readers hear state changes (speech already audible)
  }

  // ---------- panel open / close ----------
  function open() {
    if (!root || $("wrap").classList.contains("open")) return;
    $("wrap").classList.add("open");
    $("launch").hidden = true;
    // Dock beside the page on wide screens so the original form stays visible; overlay on smaller ones.
    if (window.innerWidth - W >= 700) {
      const html = document.documentElement;
      pushed = { mr: html.style.marginRight };
      html.style.transition = "margin-right .22s ease";
      html.style.marginRight = `${W}px`;
    }
    setTimeout(() => $("mic").focus({ preventScroll: true }), 50);
  }
  function close() {
    if (!root) return;
    toggleMenu(false);
    $("wrap").classList.remove("open");
    $("launch").hidden = false;
    if (pushed) { document.documentElement.style.marginRight = pushed.mr; pushed = null; }
    $("fab").focus({ preventScroll: true });
  }
  const isOpen = () => root && $("wrap").classList.contains("open");

  // ---------- conversation ----------
  // Auto-scroll only when the reader is already near the bottom (never yank someone reading older messages).
  function scrollChat(force = false) {
    const c = $("chat");
    if (force || c.scrollHeight - c.scrollTop - c.clientHeight < 160) c.scrollTop = c.scrollHeight;
  }
  function append(node, force) {
    const c = $("chat");
    const near = c.scrollHeight - c.scrollTop - c.clientHeight < 160;
    c.appendChild(node);
    if (near || force) c.scrollTop = c.scrollHeight;
  }

  // Long text → short conversational messages (max 3 bubbles).
  function chunks(text) {
    const s = String(text).split(/(?<=[.!?।])\s+/).filter(Boolean);
    if (s.length <= 1 || text.length < 110) return [text];
    const out = [];
    for (const x of s) {
      if (out.length && (out[out.length - 1].length + x.length < 110 || out.length >= 3)) out[out.length - 1] += " " + x;
      else out.push(x);
    }
    return out;
  }

  function say(text, opts = {}) {
    if (!root || !text || text === lastBot) return;
    lastBot = text;
    root.querySelectorAll(".grp.bot:not(.old)").forEach((g) => { g.classList.add("old"); g.querySelector(".again")?.remove(); });
    const g = document.createElement("div");
    g.className = "grp bot";
    for (const part of chunks(text)) {
      const b = document.createElement("div");
      b.className = "b" + (opts.kind === "lock" ? " lock" : opts.kind === "warn" ? " warn" : "");
      if (opts.kind === "lock") { b.innerHTML = icon("lock", 18); const sp = document.createElement("span"); sp.textContent = part; b.appendChild(sp); }
      else if (opts.kind === "warn") {
        // "Incorrect answer" / "Incomplete answer" card: icon + bold title + the reason
        b.setAttribute("role", "alert");
        b.innerHTML = icon("alert", 18);
        const sp = document.createElement("span");
        if (opts.title && !g.querySelector(".warn")) { const tt = document.createElement("strong"); tt.textContent = opts.title; sp.appendChild(tt); }
        sp.appendChild(document.createTextNode(part));
        b.appendChild(sp);
      } else b.textContent = part;
      g.appendChild(b);
    }
    if (hint && !text.includes(hint)) {
      const h = document.createElement("div");
      h.className = "b hint";
      h.innerHTML = icon("bulb", 18);
      const sp = document.createElement("span"); sp.textContent = hint; h.appendChild(sp);
      g.appendChild(h);
    }
    hint = "";
    if (opts.listenAgain !== false) {
      const a = document.createElement("button");
      a.className = "again";
      a.innerHTML = icon("volume", 18);
      const sp = document.createElement("span"); sp.textContent = t(lang, "listenAgain"); a.appendChild(sp);
      a.onclick = () => H.onRepeat();
      g.appendChild(a);
    }
    append(g);
  }
  function explain(text) { hint = text || ""; }

  function heard(text, interim = false) {
    if (!root) return;
    if (!text) { if (live) { live.remove(); live = null; } return; }
    if (!live) {
      live = document.createElement("div");
      live.className = "grp me live";
      const b = document.createElement("div"); b.className = "b"; live.appendChild(b);
      append(live, true);
    }
    live.firstChild.textContent = interim ? text + "…" : text;
    if (!interim) { live.classList.remove("live"); live = null; lastBot = ""; }
    scrollChat(true);
  }

  // short inline notices (validation, warnings) — shown as an assistant message
  function note(text, kind = "") { if (text) say(text, { kind: kind === "lock" ? "lock" : "", listenAgain: false }); }

  // technical diagnostics live in the menu's Developer info, not in the conversation
  function info(lines) { diag.lines = lines || []; }
  function badges(list) { diag.sources = list || []; }
  function renderDiag() {
    const ul = $("devList");
    ul.innerHTML = "";
    const names = { file: "Site context file", site: "Website pages", user: "User", builtin: "Form labels only" };
    const items = [`Context: ${diag.sources.map((s) => names[s] || s).join(", ") || "—"}`, ...diag.lines, `Speech recognition: ${FS.voice.supported.stt ? "available" : "not available"}`];
    for (const x of items) { const li = document.createElement("li"); li.textContent = x; ul.appendChild(li); }
  }

  // quick replies: [{label, value, kind: primary|secondary|ghost, icon}]
  function quick(items = []) {
    if (!root) return;
    const q = $("quick");
    q.innerHTML = "";
    for (const it of items) {
      const b = document.createElement("button");
      b.className = "qr " + (it.kind || "secondary");
      if (it.icon) b.innerHTML = icon(it.icon, 18);
      const sp = document.createElement("span"); sp.textContent = it.label; b.appendChild(sp);
      b.onclick = () => { H.onSend(it.value || it.label); scrollChat(true); };
      q.appendChild(b);
    }
  }

  function setForm(name) { if (root) { $("fname").textContent = name || t(lang, "formFallback"); $("fname").title = name || ""; } }
  function progress(n, total, label) {
    if (!root) return;
    $("step").textContent = label || (total ? t(lang, "step", { n, total }) : "");
    const pct = total ? Math.round((n / total) * 100) : 0;
    $("barFill").style.width = `${pct}%`;
    $("bar").setAttribute("aria-valuenow", String(pct));
    $("bar").setAttribute("aria-valuetext", $("step").textContent || "0%");
  }

  // answer review card with Edit on every answer
  function summary(rows) {
    if (summaryCard) { summaryCard.classList.add("stale"); summaryCard = null; }
    if (!rows) return;
    const card = document.createElement("div");
    card.className = "card";
    const h = document.createElement("h3"); h.innerHTML = icon("check", 18); const hs = document.createElement("span"); hs.textContent = t(lang, "reviewTitle"); h.appendChild(hs);
    card.appendChild(h);
    for (const r of rows) {
      const d = document.createElement("div"); d.className = "row";
      const tx = document.createElement("div"); tx.className = "tx";
      const l = document.createElement("div"); l.className = "l"; l.textContent = r.label;
      const v = document.createElement("div");
      if (r.locked) { v.className = "v lock"; v.innerHTML = icon("lock", 16); const s = document.createElement("span"); s.textContent = r.value || t(lang, "typeYourself"); v.appendChild(s); }
      else { v.className = "v" + (r.value ? "" : " emp") + (r.problem ? " bad" : ""); v.textContent = r.value || t(lang, "empty"); }
      tx.append(l, v);
      if (r.problem) { // wrong value: mark it and say why
        d.classList.add("bad");
        const e = document.createElement("div"); e.className = "err"; e.innerHTML = icon("alert", 14);
        const es = document.createElement("span");
        if (r.problemTitle) { const tt = document.createElement("strong"); tt.textContent = r.problemTitle + ": "; es.appendChild(tt); }
        es.appendChild(document.createTextNode(r.problem));
        e.appendChild(es); tx.appendChild(e);
      }
      const btn = document.createElement("button");
      btn.className = "act";
      btn.innerHTML = icon(r.locked ? "keyboard" : "pencil", 16);
      const bs = document.createElement("span"); bs.textContent = r.locked ? t(lang, "goToField") : t(lang, "edit"); btn.appendChild(bs);
      btn.setAttribute("aria-label", `${bs.textContent}: ${r.label}`);
      btn.onclick = () => H.onEdit(r.id);
      d.append(tx, btn);
      card.appendChild(d);
    }
    const sub = document.createElement("button");
    sub.className = "submit";
    sub.innerHTML = icon("check", 20);
    const ss = document.createElement("span"); ss.textContent = t(lang, "submit"); sub.appendChild(ss);
    sub.onclick = () => H.onSubmit();
    card.appendChild(sub);
    append(card, true);
    summaryCard = card;
  }

  function focusInput() { if (root) $("typeIn").focus(); }

  FS.ui = { mount, setLang, setState, open, close, isOpen, say, explain, heard, note, info, quick, progress, badges, summary, setForm, setRate, focusInput, getState: () => state };
})();
