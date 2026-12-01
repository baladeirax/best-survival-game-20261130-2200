// Tiny synthesized sounds, no audio files: a few oscillator blips through
// the Web Audio API, created on the first user gesture. Silent when the
// browser has no audio or the player muted with M.

let ctx = null;
let muted = false;

export function setMuted(m) {
  muted = m;
}

export function isMuted() {
  return muted;
}

function audio() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null) {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  try {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo !== null) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ac.currentTime + dur);
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    o.connect(g);
    g.connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + dur + 0.02);
  } catch {
    // Audio is decoration; a failure never stops the game.
  }
}

/** Play one named game event. */
export function playSound(name) {
  switch (name) {
    case 'chop': tone(180, 0.09, 'square', 0.08, 90); break;
    case 'pickup': tone(660, 0.07, 'sine', 0.1); tone(880, 0.09, 'sine', 0.09); break;
    case 'eat': tone(520, 0.08, 'sine', 0.1, 700); break;
    case 'swing': tone(300, 0.08, 'sawtooth', 0.05, 140); break;
    case 'hurt': tone(140, 0.22, 'sawtooth', 0.14, 60); break;
    case 'kill': tone(440, 0.1, 'square', 0.08, 220); tone(660, 0.12, 'square', 0.07, 330); break;
    case 'build': tone(392, 0.1, 'triangle', 0.11); tone(523, 0.14, 'triangle', 0.11); break;
    case 'deny': tone(160, 0.12, 'square', 0.07, 120); break;
    case 'howl': tone(620, 0.7, 'sine', 0.06, 340); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.11), i * 130)); break;
    case 'die': tone(220, 0.6, 'sawtooth', 0.1, 55); break;
    case 'start': tone(440, 0.08, 'triangle', 0.1); tone(660, 0.12, 'triangle', 0.1); break;
    default: break;
  }
}
