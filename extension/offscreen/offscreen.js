function playNotificationChime() {
  const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  const now = ctx.currentTime;

  // Crisp, pleasant two-tone notification chime (E5 -> B5)
  const notes = [
    { freq: 659.25, start: 0, duration: 0.14, gain: 0.18 },
    { freq: 987.77, start: 0.13, duration: 0.28, gain: 0.2 },
  ];

  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(note.freq, now + note.start);

    gainNode.gain.setValueAtTime(0.0001, now + note.start);
    gainNode.gain.exponentialRampToValueAtTime(note.gain, now + note.start + 0.02);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(now + note.start);
    osc.stop(now + note.start + note.duration + 0.02);
  }

  setTimeout(async () => {
    try {
      await ctx.close();
    } catch {
      // Ignore close error if already closed
    }
  }, 600);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'PLAY_CHIME') {
    try {
      playNotificationChime();
      sendResponse({ ok: true });
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || 'Audio failed' });
    }
  }
  return false;
});
