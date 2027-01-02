// Capnote's own reminder sounds, made with the Web Audio API (no sound files). 'system' leaves the
// sound to the operating system's notification; 'none' is silent.

export const REMINDER_SOUNDS = ['capnote', 'bell', 'soft', 'drop', 'digital', 'system', 'none'];

let context = null;

function audio() {
  if (!context) context = new AudioContext();
  if (context.state === 'suspended') context.resume().catch(() => {});
  return context;
}

// One note: a quick rise and a long, natural fall
function tone(out, at, { freq, dur, type = 'sine', gain = 0.2, attack = 0.006, glideTo = null }) {
  const c = out.context;
  const osc = c.createOscillator();
  const amp = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, at + dur * 0.5);
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.exponentialRampToValueAtTime(gain, at + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(amp).connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

// A struck note with a little shimmer above it
function chime(out, at, freq, dur = 1.2, gain = 0.22) {
  tone(out, at, { freq, dur, gain });
  tone(out, at, { freq: freq * 2, dur: dur * 0.5, gain: gain * 0.25 });
  tone(out, at, { freq: freq * 3.01, dur: dur * 0.25, gain: gain * 0.08 });
}

const SOUNDS = {
  // Three rising notes, warm and short
  capnote(out, t) {
    chime(out, t, 659.25, 0.9);
    chime(out, t + 0.14, 830.61, 0.9);
    chime(out, t + 0.28, 987.77, 1.4);
  },
  // A small bell: inharmonic partials with a long ring
  bell(out, t) {
    const base = 880;
    [
      [1, 0.24, 2.2],
      [2.76, 0.1, 1.4],
      [5.4, 0.05, 0.8],
      [8.93, 0.025, 0.5],
    ].forEach(([ratio, gain, dur]) => tone(out, t, { freq: base * ratio, dur, gain }));
  },
  // Two gentle notes that swell in
  soft(out, t) {
    tone(out, t, { freq: 523.25, dur: 1.3, gain: 0.16, attack: 0.12 });
    tone(out, t + 0.22, { freq: 783.99, dur: 1.5, gain: 0.13, attack: 0.14 });
  },
  // A drop of water: a quick upward glide, twice
  drop(out, t) {
    tone(out, t, { freq: 600, glideTo: 1500, dur: 0.22, gain: 0.26, attack: 0.004 });
    tone(out, t + 0.2, { freq: 750, glideTo: 1900, dur: 0.26, gain: 0.2, attack: 0.004 });
  },
  // Two short electronic beeps
  digital(out, t) {
    [0, 0.16].forEach((d) =>
      tone(out, t + d, { freq: 1318.5, dur: 0.11, type: 'square', gain: 0.07, attack: 0.003 })
    );
  },
};

// Whether the operating system's notification should make its own sound
export function systemSoundWanted(sound) {
  return sound === 'system';
}

// Whether it is one of Capnote's own, which can be listened to
export function isOwnSound(sound) {
  return sound in SOUNDS;
}

export function playReminderSound(sound) {
  const make = SOUNDS[sound];
  if (!make) return false;
  try {
    const c = audio();
    // Several notes together never go past full volume
    const limiter = c.createDynamicsCompressor();
    limiter.connect(c.destination);
    make(limiter, c.currentTime + 0.03);
    return true;
  } catch (err) {
    console.warn('Reminder sound failed', err);
    return false;
  }
}
