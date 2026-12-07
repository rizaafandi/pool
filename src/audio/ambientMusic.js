// Generative ambient records: a soft drone plus slowly wandering notes, all synthesized.

export const TRACKS = [
  {
    id: 'still-water', title: 'Still water', mood: 'Warm pads and slow bells', color: '#2f8793',
    voice: 'bell', root: 293.66, scale: [0, 2, 4, 7, 9], drone: [-24, -17, -8], gap: [1.1, 2.8],
  },
  {
    id: 'koto-garden', title: 'Koto garden', mood: 'Plucked strings, evening key', color: '#b0503a',
    voice: 'pluck', root: 293.66, scale: [0, 2, 3, 7, 8], drone: [-24, -17, -12], gap: [0.4, 1.5],
  },
  {
    id: 'singing-bowls', title: 'Singing bowls', mood: 'Long, deep resonance', color: '#a8822f',
    voice: 'bowl', root: 220, scale: [0, 5, 7, 10], drone: [-24, -17, -12], gap: [3.5, 6.5],
  },
  {
    id: 'music-box', title: 'Music box', mood: 'Light drifting arpeggios', color: '#55794f',
    voice: 'box', root: 523.25, scale: [0, 2, 4, 6, 7, 9, 11], drone: [-24, -17, -8], gap: [0.35, 0.8],
  },
];

// partials: [frequency ratio, level]
const VOICES = {
  bell: { wave: 'sine', partials: [[1, 1], [2.76, 0.18]], attack: 0.012, decay: 3.4, level: 0.11 },
  pluck: { wave: 'triangle', partials: [[1, 1], [2, 0.25]], attack: 0.004, decay: 1.8, level: 0.13 },
  bowl: { wave: 'sine', partials: [[1, 1], [1.004, 0.7], [2.71, 0.28], [5.15, 0.08]], attack: 0.35, decay: 8, level: 0.085 },
  box: { wave: 'sine', partials: [[1, 1], [4, 0.1]], attack: 0.004, decay: 1.6, level: 0.08 },
};

const LOOKAHEAD_S = 1.6; // covers the 1 s timer throttling of background tabs

function getDefaultAudioCtor() {
  if (typeof window === 'undefined') return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

export function createAmbientMusic({
  AudioContextCtor = getDefaultAudioCtor(),
  rng = Math.random,
  setIntervalFn = (fn, ms) => setInterval(fn, ms),
  clearIntervalFn = (id) => clearInterval(id),
} = {}) {
  let ctx = null;
  let master = null;
  let reverb = null;
  let deck = null; // nodes of the record currently sounding
  let timer = null;
  let index = 0;
  let volume = 0.55;
  let muted = false;
  let playing = false;
  let nextNoteAt = 0;
  let degree = 0;

  const level = () => (muted ? 0 : volume);

  function ramp(param, value, seconds) {
    const t = ctx.currentTime;
    if (param.cancelScheduledValues) param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
    param.linearRampToValueAtTime(value, t + seconds);
  }

  function ensureContext() {
    if (!AudioContextCtor) return null;
    if (!ctx) {
      ctx = new AudioContextCtor();
      master = ctx.createGain();
      master.gain.value = level();
      master.connect(ctx.destination);

      // Procedural hall: three seconds of decaying stereo noise
      const length = Math.floor(ctx.sampleRate * 3);
      const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
      for (let channel = 0; channel < 2; channel++) {
        const data = impulse.getChannelData(channel);
        for (let i = 0; i < length; i++) data[i] = (rng() * 2 - 1) * Math.pow(1 - i / length, 3);
      }
      reverb = ctx.createConvolver();
      reverb.buffer = impulse;
      const wet = ctx.createGain();
      wet.gain.value = 0.35;
      reverb.connect(wet);
      wet.connect(master);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function startDeck() {
    const track = TRACKS[index];
    const t = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.value = 0;
    bus.connect(master);
    bus.connect(reverb);
    ramp(bus.gain, 1, 1.5);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 620;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.032;
    lowpass.connect(padGain);
    padGain.connect(bus);

    const oscillators = [];
    for (const semitone of track.drone) {
      for (const detune of [-4, 4]) {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = track.root * 2 ** (semitone / 12);
        osc.detune.value = detune;
        osc.connect(lowpass);
        osc.start(t);
        oscillators.push(osc);
      }
    }

    // Very slow filter sweep so the drone breathes
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 0.06;
    depth.gain.value = 260;
    lfo.connect(depth);
    depth.connect(lowpass.frequency);
    lfo.start(t);
    oscillators.push(lfo);

    deck = { bus, oscillators };
    degree = 0;
    nextNoteAt = t + 0.4;
  }

  function stopDeck(seconds) {
    if (!deck) return;
    const { bus, oscillators } = deck;
    deck = null;
    ramp(bus.gain, 0, seconds);
    const stopAt = ctx.currentTime + seconds + 0.05;
    for (const osc of oscillators) osc.stop(stopAt);
    setTimeout(() => bus.disconnect(), (seconds + 0.1) * 1000);
  }

  function playNote(track, at) {
    const voice = VOICES[track.voice];
    const steps = track.scale.length;
    // Random walk across two octaves keeps the line melodic instead of jumpy
    degree = Math.max(0, Math.min(steps * 2 - 1, degree + Math.floor(rng() * 5) - 2));
    const semitone = track.scale[degree % steps] + 12 * Math.floor(degree / steps);
    const freq = track.root * 2 ** (semitone / 12);
    for (const [ratio, partial] of voice.partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = voice.wave;
      osc.frequency.value = freq * ratio;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(voice.level * partial, at + voice.attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + voice.decay);
      osc.connect(gain);
      gain.connect(deck.bus);
      osc.start(at);
      osc.stop(at + voice.decay + 0.05);
    }
  }

  function schedule() {
    if (!deck) return;
    const track = TRACKS[index];
    if (nextNoteAt < ctx.currentTime) nextNoteAt = ctx.currentTime + 0.05;
    while (nextNoteAt < ctx.currentTime + LOOKAHEAD_S) {
      playNote(track, nextNoteAt);
      nextNoteAt += track.gap[0] + rng() * (track.gap[1] - track.gap[0]);
    }
  }

  function select(next) {
    const wrapped = ((next % TRACKS.length) + TRACKS.length) % TRACKS.length;
    if (wrapped === index) return;
    index = wrapped;
    if (!playing) return;
    stopDeck(1.2);
    startDeck();
    schedule();
  }

  return {
    isPlaying: () => playing,
    trackIndex: () => index,
    volume: () => volume,

    play() {
      if (playing || !ensureContext()) return;
      playing = true;
      startDeck();
      schedule();
      timer = setIntervalFn(schedule, 250);
    },

    pause() {
      if (!playing) return;
      playing = false;
      clearIntervalFn(timer);
      stopDeck(0.5);
    },

    select,
    next: () => select(index + 1),
    prev: () => select(index - 1),

    setVolume(value) {
      volume = Math.max(0, Math.min(1, Number(value) || 0));
      if (ctx) ramp(master.gain, level(), 0.1);
    },

    setMuted(value) {
      muted = Boolean(value);
      if (ctx) ramp(master.gain, level(), 0.1);
    },
  };
}
