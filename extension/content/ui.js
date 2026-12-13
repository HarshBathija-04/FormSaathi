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
  .fab:hover { background: #FFFFEB; }
  .fab { background: #FFFDF9; }
  .fabmark { width: 38px; height: 38px; display: block; pointer-events: none; }
  .launch.left { flex-direction: row; }
  .fab { touch-action: none; cursor: grab; }
  .launch.dragging .fab { cursor: grabbing; transform: scale(1.08); box-shadow: 0 10px 24px rgba(26,26,26,.3); }
  .launch.dragging .pill { display: none; }
  .pill { background: #FFFDF9; color: #1A1A1A; border: 1px solid #E4E4D0; padding: 8px 14px; border-radius: 999px; font-size: 15px; font-weight: 600;
    box-shadow: 0 2px 8px rgba(26,26,26,.1); max-width: 240px; }

  /* "form detected" prompt: offers help the moment a form opens, then gets out of the way */
  .det { position: fixed; right: 16px; bottom: 92px; width: 310px; max-width: calc(100vw - 32px); background: #FFFDF9; color: #1A1A1A; border: 1px solid #1A1A1A;
    border-radius: 18px; padding: 14px 16px; box-shadow: 0 8px 24px rgba(26,26,26,.18); z-index: 3; font-size: 15px; line-height: 1.4; animation: detIn .25s ease-out; }
  .det[hidden] { display: none; }
  .det .dt { font-weight: 700; display: flex; align-items: center; gap: 8px; }
  .det .dt::before { content: ""; width: 10px; height: 10px; border-radius: 50%; background: #FF6C4C; box-shadow: 0 0 0 4px rgba(255,108,76,.25); }
  .det .dd { margin: 4px 0 12px; }
  .det .db { display: flex; gap: 8px; }
  .det button { min-height: 44px; padding: 0 18px; border-radius: 999px; font: inherit; font-weight: 600; cursor: pointer; border: 1px solid #1A1A1A; }
  .det .go { background: #FF6C4C; color: #1A1A1A; flex: 1; }
  .det .no { background: transparent; border-color: #E4E4D0; }
  @keyframes detIn { from { opacity: 0; transform: translateY(12px); } }
  @media (prefers-reduced-motion: reduce) { .det { animation: none; } }

  /* panel */
  .wrap { position: fixed; top: 0; right: 0; width: ${W}px; height: 100vh; height: var(--fs-h, 100dvh); max-width: 100vw;
    background: #FFFFEB; color: #1A1A1A; display: flex; flex-direction: column; border-left: 1px solid #E4E4D0;
    box-shadow: -4px 0 16px rgba(26,26,26,.08); transform: translateX(105%); visibility: hidden; transition: transform .22s ease, visibility 0s .22s; z-index: 2; font-size: 16px; line-height: 1.5;
    color-scheme: light; }
  .wrap.open { transform: none; visibility: visible; transition: transform .22s ease; }

  /* header */
  .hd { background: #FFFFEB; border-bottom: 1px solid #E4E4D0; padding: 8px 8px 8px 16px; display: flex; align-items: center; gap: 4px; position: relative; }
  .logo { width: 40px; height: 40px; flex: none; margin-right: 6px; object-fit: contain; }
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
  .seg button[aria-pressed="true"] { background: #FFFDF9; color: #1A1A1A; box-shadow: 0 1px 3px rgba(26,26,26,.15); }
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
  .type:focus-within { border-color: #1A1A1A; outline: 3px solid #1A1A1A; outline-offset: 2px; }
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

  const MARK = "data:image/png;base64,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"; // the FormSaathi "FS" mark (same as the favicon)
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
        <button class="fab" id="fab"><img class="fabmark" alt="" src="${MARK}"></button>
        <span class="pill" id="pill" aria-hidden="true"></span>
      </div>
      <div class="det" id="det" role="dialog" aria-labelledby="detT" aria-describedby="detD" hidden>
        <div class="dt" id="detT"></div><div class="dd" id="detD"></div>
        <div class="db"><button class="go" id="detGo"></button><button class="no" id="detNo"></button></div>
      </div>
      <section class="wrap" id="wrap" role="region" aria-label="FormSaathi">
        <header class="hd">
          <img class="logo" alt="" src="${MARK}">
          <div class="brand"><div class="name">Form<span>Saathi</span></div><div class="sub" id="sub"></div></div>
          <label class="lang" id="langWrap">${icon("languages", 18)}<span class="sr-only" id="langLbl"></span>
            <select id="lang">${Object.entries(LANGS).map(([k, v]) => `<option value="${k}" lang="${k === "hinglish" ? "en-IN" : k}">${v.name}</option>`).join("")}</select></label>
          <button class="ib" id="menuBtn" aria-expanded="false" aria-controls="menu">${icon("more")}</button>
          <button class="ib" id="close">${icon("x")}</button>
          <div class="menu" id="menu" hidden>
            <div class="mlabel" id="speedLbl">${icon("gauge", 16)}<span></span></div>
            <div class="seg" role="group" aria-labelledby="speedLbl" id="speed">
              <button data-rate="0.8"></button><button data-rate="0.95"></button><button data-rate="1.15"></button>
            </div>
            <button class="mi" id="restart">${icon("restart")}<span></span></button>
            <button class="mi danger" id="end">${icon("power")}<span></span></button>
            <details class="dev"><summary>${icon("info", 16)}<span>Developer info</span></summary><ul id="devList"></ul></details>
          </div>
        </header>
        <div class="formbar">
          <div class="frow"><div class="fname" id="fname"></div><div class="step" id="step"></div></div>
          <div class="bar" id="bar" role="progressbar" aria-labelledby="fname" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="barFill"></i></div>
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
    $("wrap").inert = true; // closed: keyboard and screen readers skip it

    $("fab").onclick = () => H.onMic();
    dragFab();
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
    root.querySelectorAll("#speed button").forEach((b) => b.setAttribute("aria-pressed", String(Math.abs(Number(b.dataset.rate) - Number(r)) < 0.01)));
  }

  function setLang(l) {
    lang = l;
    if (!root) return;
    const T = (k) => t(l, k);
    $("lang").value = l;
    $("wrap").lang = l === "hinglish" ? "en-IN" : l;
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
    const vl = $("vlabel");
    vl.textContent = label;
    vl.className = "vlabel" + (s === "error" ? " err" : "");
    const c = $("vctrl");
    const hadFocus = c.contains(root.activeElement);
    c.innerHTML = "";
    const add = (ic, key, fn) => { const b = document.createElement("button"); b.className = "vb"; b.innerHTML = icon(ic, 16); const sp = document.createElement("span"); sp.textContent = T(key); b.appendChild(sp); b.onclick = fn; c.appendChild(b); };
    if (s === "speaking") { add("pause", "pause", () => H.onPause()); add("volumeX", "stopSpeaking", () => H.onStopSpeaking()); }
    else if (s === "listening") add("pause", "pause", () => H.onPause());
    else if (s === "paused") add("play", "resume", () => H.onPause());
    else if (s === "error") { add("restart", "retry", () => H.onMic()); add("keyboard", "typeYourself", () => focusInput()); }
    if (hadFocus) (c.firstElementChild || $("mic")).focus({ preventScroll: true });
    if (s !== "speaking" && s !== "processing") $("announce").textContent = label; // screen readers hear state changes (speech already audible)
  }

  // ---------- panel open / close ----------
  // Like a chat head: drag the mic anywhere along the screen edge; it snaps to the nearer side and
  // stays there next time (only the position is remembered).
  function placeFab(side, bottom) {
    const l = $("launch"), d = $("det");
    bottom = Math.max(8, Math.min(window.innerHeight - 80, Number(bottom) || 16));
    l.classList.toggle("left", side === "left");
    l.style.left = side === "left" ? "16px" : "auto";
    l.style.right = side === "left" ? "auto" : "16px";
    l.style.top = "auto";
    l.style.bottom = bottom + "px";
    d.style.left = side === "left" ? "16px" : "auto";
    d.style.right = side === "left" ? "auto" : "16px";
    d.style.bottom = Math.min(bottom + 76, window.innerHeight - 160) + "px";
  }
  function dragFab() {
    const l = $("launch"), fab = $("fab");
    FS.store.getPref("fabPos").then((p) => { if (p) { const [side, b] = String(p).split(","); placeFab(side, b); } });
    let start = null, moved = false;
    fab.addEventListener("pointerdown", (e) => {
      start = { x: e.clientX, y: e.clientY, r: fab.getBoundingClientRect() };
      moved = false;
      fab.setPointerCapture(e.pointerId);
    });
    fab.addEventListener("pointermove", (e) => {
      if (!start) return;
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8) return; // a tap, not a drag
      moved = true;
      l.classList.add("dragging");
      hideDetected();
      const x = Math.max(0, Math.min(window.innerWidth - start.r.width, start.r.left + e.clientX - start.x));
      const y = Math.max(0, Math.min(window.innerHeight - start.r.height, start.r.top + e.clientY - start.y));
      Object.assign(l.style, { left: x + "px", top: y + "px", right: "auto", bottom: "auto" });
    });
    const end = () => {
      if (!start) return;
      start = null;
      if (!moved) return;
      const r = fab.getBoundingClientRect(); // measured before the label comes back and widens the launcher
      l.classList.remove("dragging");
      const side = r.left + r.width / 2 < window.innerWidth / 2 ? "left" : "right";
      const bottom = Math.round(window.innerHeight - r.bottom);
      placeFab(side, bottom);
      FS.store.setPref("fabPos", `${side},${bottom}`);
    };
    fab.addEventListener("pointerup", end);
    fab.addEventListener("pointercancel", end);
    // a drag must not also count as a tap that opens the assistant
    fab.addEventListener("click", (e) => { if (moved) { e.stopImmediatePropagation(); e.preventDefault(); moved = false; } }, true);
  }

  let detTimer = null;
  function hideDetected() { clearTimeout(detTimer); if (root) { $("det").hidden = true; $("pill").hidden = false; } }
  // shows "Form detected — fill it by speaking?" next to the mic; Start opens the assistant
  function detected() {
    if (!root) return;
    const T = (k) => t(lang, k);
    $("detT").textContent = T("formDetected");
    $("detD").textContent = T("formDetectedAsk");
    $("detGo").textContent = T("detStart");
    $("detNo").textContent = T("detLater");
    $("detGo").onclick = () => { hideDetected(); H.onMic(); };
    $("detNo").onclick = () => { hideDetected(); try { sessionStorage.setItem("formsaathi.later", location.pathname); } catch {} };
    $("pill").hidden = true;
    $("det").hidden = false;
    clearTimeout(detTimer);
    detTimer = setTimeout(hideDetected, 20000);
  }

  function open() {
    hideDetected();
    if (!root || $("wrap").classList.contains("open")) return;
    $("wrap").inert = false;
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
    $("wrap").inert = true;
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
    g.lang = $("wrap").lang; // old messages keep the language they were said in
    for (const part of chunks(text)) {
      const b = document.createElement("div");
      b.className = "b" + (opts.kind === "lock" ? " lock" : opts.kind === "warn" ? " warn" : "");
      if (opts.kind === "lock") { b.innerHTML = icon("lock", 18); const sp = document.createElement("span"); sp.textContent = part; b.appendChild(sp); }
      else if (opts.kind === "warn") {
        // "Incorrect answer" / "Incomplete answer" card: icon + bold title + the reason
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
      live.lang = $("wrap").lang;
      live.setAttribute("aria-hidden", "true"); // partial results change many times a second
      const b = document.createElement("div"); b.className = "b"; live.appendChild(b);
      append(live, true);
    }
    live.firstChild.textContent = interim ? text + "…" : text;
    if (!interim) { live.classList.remove("live"); live.removeAttribute("aria-hidden"); live = null; lastBot = ""; }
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
    const hadFocus = q.contains(root.activeElement);
    q.innerHTML = "";
    for (const it of items) {
      const b = document.createElement("button");
      b.className = "qr " + (it.kind || "secondary");
      if (it.icon) b.innerHTML = icon(it.icon, 18);
      const sp = document.createElement("span"); sp.textContent = it.label; b.appendChild(sp);
      b.onclick = () => { H.onSend(it.value || it.label); scrollChat(true); };
      q.appendChild(b);
    }
    // the pressed chip is gone: keep the keyboard user in the panel instead of dropping them on the page
    if (hadFocus) (q.firstElementChild || $("mic")).focus({ preventScroll: true });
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
    if (summaryCard) {
      const hadFocus = summaryCard.contains(root.activeElement);
      summaryCard.classList.add("stale");
      summaryCard = null;
      if (hadFocus) $("mic").focus({ preventScroll: true }); // its buttons are gone; stay in the panel
    }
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

  FS.ui = { mount, detected, setLang, setState, open, close, isOpen, say, explain, heard, note, info, quick, progress, badges, summary, setForm, setRate, focusInput, getState: () => state };
})();
