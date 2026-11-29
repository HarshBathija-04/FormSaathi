// One-time page that asks Chrome for microphone permission for the extension.
const msg = document.getElementById('msg');
document.getElementById('allow').addEventListener('click', async () => {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    msg.className = 'ok';
    msg.textContent = '✅ Done! Close this tab and tap the mic on your form. / हो गया! यह टैब बंद करें और फ़ॉर्म पर माइक दबाएँ।';
  } catch (e) {
    msg.className = 'bad';
    msg.textContent = '❌ Microphone was blocked. Click the lock icon in the address bar and allow the microphone. / माइक की अनुमति दें।';
  }
});
