// audio.js — tiny WebAudio synth: no audio files, everything is oscillators.
let ctx = null;
let muted = false;

function setMuted(value) { muted = value; }
function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  } catch { /* audio is decoration; never break the game for it */ }
}

const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.06),
  play:   () => { tone(392, 0.12, 'triangle', 0.12); tone(587, 0.16, 'triangle', 0.1, null, 0.07); },
  hit:    () => tone(160, 0.14, 'square', 0.07, 70),
  burn:   () => tone(880, 0.25, 'sawtooth', 0.05, 220),
  heal:   () => { tone(523, 0.14, 'sine', 0.1); tone(784, 0.2, 'sine', 0.1, null, 0.09); },
  shield: () => tone(330, 0.18, 'triangle', 0.1, 495),
  death:  () => tone(300, 0.35, 'triangle', 0.1, 60),
  win:    () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.12, null, i * 0.13)),
  lose:   () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.32, 'triangle', 0.11, null, i * 0.15)),
  turn:   () => tone(440, 0.09, 'sine', 0.07, 554),
  error:  () => tone(140, 0.12, 'square', 0.06),
};
