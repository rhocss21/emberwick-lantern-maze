// Every sound is synthesized with WebAudio — no audio files, no network.
// A tiny synth kit: blips, chimes, thunks, drones and a win motif.

export function makeAudio() {
  return {
    ctx: null,
    muted: false,
  };
}

function ensure(audio) {
  if (audio.ctx) return audio.ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audio.ctx = new AC();
    return audio.ctx;
  } catch {
    return null;
  }
}

export function resumeAudio(audio) {
  const ctx = ensure(audio);
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function tone(audio, freq, dur, type, gain, when, slideTo) {
  const ctx = ensure(audio);
  if (!ctx || audio.muted) return;
  const t0 = ctx.currentTime + (when || 0);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain || 0.12, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(audio, dur, gain, low) {
  const ctx = ensure(audio);
  if (!ctx || audio.muted) return;
  const t0 = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = low || 900;
  const g = ctx.createGain();
  g.gain.value = gain || 0.15;
  src.connect(filter);
  filter.connect(g);
  g.connect(ctx.destination);
  src.start(t0);
}

// One call per game event. Unknown names are ignored, never crash.
export function playSfx(audio, name) {
  if (!audio.ctx || audio.muted) return;
  switch (name) {
    case 'step':
      tone(audio, 210 + Math.random() * 40, 0.05, 'triangle', 0.03);
      break;
    case 'moth':
      tone(audio, 660, 0.12, 'sine', 0.1);
      tone(audio, 880, 0.16, 'sine', 0.1, 0.07);
      tone(audio, 1320, 0.22, 'sine', 0.08, 0.14);
      break;
    case 'key':
      tone(audio, 520, 0.1, 'square', 0.06);
      tone(audio, 780, 0.18, 'square', 0.06, 0.09);
      break;
    case 'pick':
      noise(audio, 0.28, 0.22, 500);
      tone(audio, 140, 0.2, 'sine', 0.14, 0, 70);
      break;
    case 'flare':
      tone(audio, 330, 0.5, 'sine', 0.1, 0, 990);
      tone(audio, 660, 0.4, 'sine', 0.06, 0.1, 1320);
      break;
    case 'bell':
      tone(audio, 1180, 0.7, 'sine', 0.09);
      tone(audio, 1770, 0.5, 'sine', 0.05, 0.05);
      break;
    case 'gate':
      tone(audio, 392, 0.2, 'triangle', 0.12);
      tone(audio, 523, 0.2, 'triangle', 0.12, 0.15);
      tone(audio, 659, 0.35, 'triangle', 0.12, 0.3);
      break;
    case 'gloom':
      tone(audio, 82, 1.1, 'sawtooth', 0.05, 0, 55);
      break;
    case 'shade':
      tone(audio, 220, 0.25, 'sawtooth', 0.07, 0, 110);
      break;
    case 'deny':
      tone(audio, 160, 0.12, 'square', 0.05);
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => tone(audio, f, 0.4, 'triangle', 0.11, i * 0.16));
      break;
    case 'depth':
      tone(audio, 440, 0.18, 'triangle', 0.1);
      tone(audio, 587, 0.3, 'triangle', 0.1, 0.14);
      break;
    default:
      break;
  }
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  return audio.muted;
}
