import { describe, expect, it } from 'vitest';
import { createAmbientMusic, TRACKS } from '../src/audio/ambientMusic.js';

function makeMock() {
  const log = { starts: 0, stops: 0, ramps: [], ctx: null };
  const makeParam = () => ({
    value: 0,
    setValueAtTime() {},
    exponentialRampToValueAtTime() {},
    linearRampToValueAtTime: (v) => log.ramps.push(v),
    cancelScheduledValues() {},
  });
  const node = (extra = {}) => ({ connect() {}, disconnect() {}, ...extra });
  function Ctor() {
    log.ctx = {
      state: 'running',
      currentTime: 0,
      sampleRate: 8000,
      destination: {},
      createGain: () => node({ gain: makeParam() }),
      createBiquadFilter: () => node({ frequency: makeParam(), Q: makeParam() }),
      createConvolver: () => node({ buffer: null }),
      createOscillator: () => node({
        frequency: makeParam(),
        detune: makeParam(),
        start: () => { log.starts += 1; },
        stop: () => { log.stops += 1; },
      }),
      createBuffer: (channels, length) => {
        const data = Array.from({ length: channels }, () => new Float32Array(length));
        return { getChannelData: (c) => data[c] };
      },
    };
    return log.ctx;
  }
  let tick = null;
  const timers = {
    setIntervalFn: (fn) => { tick = fn; return 1; },
    clearIntervalFn: () => { tick = null; },
  };
  return { log, Ctor, timers, tick: () => tick };
}

describe('createAmbientMusic', () => {
  it('stays safe without an AudioContext', () => {
    const music = createAmbientMusic({ AudioContextCtor: null });
    expect(() => music.play()).not.toThrow();
    expect(music.isPlaying()).toBe(false);
    expect(() => music.next()).not.toThrow();
    expect(() => music.pause()).not.toThrow();
  });

  it('keeps composing notes ahead of the clock until paused', () => {
    const mock = makeMock();
    const music = createAmbientMusic({ AudioContextCtor: mock.Ctor, ...mock.timers });
    music.play();
    expect(music.isPlaying()).toBe(true);
    const atStart = mock.log.starts;
    expect(atStart).toBeGreaterThan(2);

    for (let i = 1; i <= 80; i++) {
      mock.log.ctx.currentTime = i * 0.25;
      mock.tick()();
    }
    expect(mock.log.starts).toBeGreaterThan(atStart + 4);

    music.pause();
    expect(music.isPlaying()).toBe(false);
    expect(mock.tick()).toBeNull();
    expect(mock.log.stops).toBeGreaterThan(0);
  });

  it('wraps through the records, clamps volume, and mutes without stopping', () => {
    const mock = makeMock();
    const music = createAmbientMusic({ AudioContextCtor: mock.Ctor, ...mock.timers });
    expect(TRACKS.length).toBeGreaterThanOrEqual(3);
    music.prev();
    expect(music.trackIndex()).toBe(TRACKS.length - 1);
    music.next();
    expect(music.trackIndex()).toBe(0);

    music.setVolume(4);
    expect(music.volume()).toBe(1);
    music.setVolume(-1);
    expect(music.volume()).toBe(0);
    music.setVolume(0.5);

    music.play();
    mock.log.ramps.length = 0;
    music.setMuted(true);
    expect(mock.log.ramps.at(-1)).toBe(0);
    expect(music.isPlaying()).toBe(true);
    music.setMuted(false);
    expect(mock.log.ramps.at(-1)).toBeGreaterThan(0);
  });
});
