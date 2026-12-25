import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createSound, CUES, SEYIR, STRINGS, type Cue } from './sound.ts';

const NAMES = Object.keys(CUES) as Cue[];
const plucks = (name: Cue) => CUES[name].map((line) => line[2]).join('').replace(/\D/g, '').length;
const cents = (rate: number) => 1200 * Math.log2(rate);

/** Just enough of the browser's sound to write down what is asked of it. Its clock moves only when a test moves it. */
class Context {
  static all: Context[] = [];
  currentTime = 0; sampleRate = 48000; state = 'running'; destination = {};
  constructor() { Context.all.push(this); }
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
}
class Param {
  value: number; later: number[] = [];
  constructor(value = 1) { this.value = value; }
  setTargetAtTime(value: number, at: number) { if (at > Context.all[0]!.currentTime) this.later.push(value); else this.value = value; }
  cancelScheduledValues() { this.later = []; }
}
class Data { samples: Float32Array = new Float32Array(); copyToChannel(data: Float32Array) { this.samples = data; } }
class Source {
  static all: Source[] = [];
  buffer: Data; loop: boolean; playbackRate: Param; at = 0; onended = () => {}; into: { gain?: Param } = {};
  constructor(_: Context, { buffer, loop = false, playbackRate = 1 }: { buffer: Data; loop?: boolean; playbackRate?: number }) {
    this.buffer = buffer; this.loop = loop; this.playbackRate = new Param(playbackRate);
  }
  connect(node: object) { this.into = node; }
  start(at = 0) { this.at = at; Source.all.push(this); }
  stop() {}
}
class Other { gain: Param; constructor(_: Context, { gain }: { gain?: number }) { this.gain = new Param(gain); } connect() {} }

const page = { hidden: false, look: () => {}, addEventListener(_: string, look: () => void) { page.look = look; } };
/** The notes since the last time this was asked, without the purr, which runs all the time. */
const notes = () => Source.all.splice(0).filter((source) => !source.loop);

beforeEach(() => {
  Context.all = []; Source.all = []; page.hidden = false;
  vi.useFakeTimers();
  vi.stubGlobal('document', page);
  vi.stubGlobal('AudioContext', Context); vi.stubGlobal('AudioBuffer', Data); vi.stubGlobal('AudioBufferSourceNode', Source);
  for (const node of ['GainNode', 'WaveShaperNode', 'BiquadFilterNode', 'ConvolverNode']) vi.stubGlobal(node, Other);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test('the strings give two makams, in steps that no piano has', () => {
  const steps = (...strings: number[]) => strings.slice(1).map((s, i) => STRINGS[s]! - STRINGS[strings[i]!]!);
  expect(steps(1, 2, 3, 4, 5, 7, 8, 9)).toEqual([8, 5, 9, 9, 8, 5, 9]); // Hüseynî on the way up, from dügâh to its octave
  expect(steps(1, 2, 3, 4, 5, 6)).toEqual([8, 5, 9, 9, 4]); // on the way down, acem takes the place of eviç
  expect(steps(0, 1, 2, 3, 4, 5, 7, 8)).toEqual([9, 8, 5, 9, 9, 8, 5]); // Rast, from rast to its octave
  expect([1, 2, 3, 4, 5, 7, 8, 9].map((s) => Math.round((STRINGS[s]! * 1200) / 53))).toEqual([0, 181, 294, 498, 702, 883, 996, 1200]);
});

test('every cue has its notes, on the strings of the makam', () => {
  expect(NAMES).toHaveLength(17);
  expect(NAMES.filter((name) => plucks(name) === 0)).toEqual(['insult', 'caught']); // a shout follows them
  const sound = createSound(false);
  sound.start();
  for (const name of NAMES) {
    notes(); sound.cue(name);
    expect(notes(), name).toHaveLength(plucks(name));
  }
  sound.cue('fair');
  notes().forEach((note, i) => expect(cents(note.playbackRate.value)).toBeCloseTo((STRINGS[[4, 5, 9][i]!]! * 1200) / 53, 9));
  for (const [, , line] of Object.values(CUES).flat()) expect(line).toMatch(/^[\d.~]+$/);
});

test('the voices stay in bounds, die away, and are in tune with each other', () => {
  const sound = createSound(false);
  sound.start();
  /** The frequency around `hz` that is strongest in one second of the sound. */
  const pitch = (data: Float32Array, hz: number) => {
    let best = 0, most = 0;
    for (let f = hz - 2; f <= hz + 2; f += 0.1) {
      let re = 0, im = 0;
      for (let i = 0; i < 32000; i++) { re += data[i]! * Math.cos((2 * Math.PI * f * i) / 32000); im += data[i]! * Math.sin((2 * Math.PI * f * i) / 32000); }
      if (Math.hypot(re, im) > most) { most = Math.hypot(re, im); best = f; }
    }
    return best;
  };
  for (const name of NAMES) sound.cue(name);
  const voices = [...new Set(notes().map((note) => note.buffer.samples))];
  expect(voices).toHaveLength(6);
  for (const data of voices) {
    expect(data.reduce((most, x) => Math.max(most, Math.abs(x)), 0)).toBeLessThanOrEqual(1);
    expect(data.slice(-500).reduce((most, x) => Math.max(most, Math.abs(x)), 0)).toBeLessThan(0.005);
  }
  sound.cue('fair'); sound.cue('wrong');
  const [kanun, , , oud] = notes().map((note) => note.buffer.samples);
  expect(pitch(kanun!, 295.6)).toBeCloseTo(2 * pitch(oud!, 147.8), 0);
});

test('nothing is made before start(), and then only one context', () => {
  const sound = createSound(false);
  sound.cue('fair'); sound.purr(true); sound.mute(true); sound.mute(false);
  expect([Context.all.length, Source.all.length]).toEqual([0, 0]);
  sound.start(); sound.start(); sound.mute(true); sound.mute(false); sound.start();
  expect(Context.all).toHaveLength(1);
  const [cat, ...others] = Source.all.filter((source) => source.loop).map((purr) => purr.into.gain!);
  expect(others).toHaveLength(0);
  expect(cat!.value).toBeGreaterThan(0); // it was asked for before
  expect(cat!.later).toEqual([0]); // he falls asleep
  sound.purr(false);
  expect([cat!.value, cat!.later]).toEqual([0, []]);
});

test('a key that is no gesture starts nothing', () => {
  vi.stubGlobal('navigator', { userActivation: { hasBeenActive: false } });
  createSound(false).start();
  expect(Context.all).toHaveLength(0);
});

test('mute() is remembered, puts the context to sleep, and wakes it again', async () => {
  const sound = createSound(true);
  sound.start(); sound.cue('fair');
  expect(Context.all).toHaveLength(0);
  sound.mute(false);
  const [context] = Context.all;
  expect(context!.state).toBe('running');
  sound.mute(true);
  expect(context!.state).toBe('running'); // it fades out first
  await vi.advanceTimersByTimeAsync(200);
  expect(context!.state).toBe('suspended');
  notes(); sound.cue('fair'); sound.start(); sound.cue('price');
  expect(notes()).toHaveLength(0);
  expect(context!.state).toBe('suspended');
  sound.mute(false); sound.mute(true); sound.mute(false);
  await vi.advanceTimersByTimeAsync(200);
  expect(context!.state).toBe('running');
});

test('a hidden page is silent, and goes on afterwards unless it is muted', async () => {
  const sound = createSound(false), turn = async (hidden: boolean) => { page.hidden = hidden; page.look(); await vi.advanceTimersByTimeAsync(200); return Context.all[0]!.state; };
  sound.start();
  expect([await turn(true), await turn(false)]).toEqual(['suspended', 'running']);
  sound.mute(true);
  expect([await turn(true), await turn(false)]).toEqual(['suspended', 'suspended']);
});

test('cues never sound at once, and old ones do not wait for a sleeping context', () => {
  const sound = createSound(false);
  sound.start();
  const [context] = Context.all;
  notes(); context!.currentTime = 5;
  for (const name of ['left', 'caught', 'sip', 'left'] as const) sound.cue(name);
  const at = notes().map((note) => note.at);
  [5, 5.08, 5.16].forEach((from, i) => expect(at[2 * i]! - from).toBeCloseTo(0, 1));
  // The browser puts the context to sleep, and its clock stops. Whatever comes now is over when it wakes.
  context!.currentTime = 9; context!.state = 'suspended';
  for (let i = 0; i < 5; i++) sound.cue('left');
  expect(notes()).toHaveLength(2);
  sound.start();
  expect(context!.state).toBe('running');
});

test('the music walks the path of the makam, softly and with rests', async () => {
  for (const phrase of SEYIR.flat()) expect(phrase).toMatch(/^\d[\d.]*\.{6,}$/);
  expect(SEYIR.map((phrases) => [...new Set(phrases.map((phrase) => phrase.replace(/\./g, '').at(-1)))].sort().join(''))).toEqual(['5', '345', '1']);
  const sound = createSound(false);
  sound.start();
  const [context] = Context.all, heard: string[] = [], rests: number[] = [];
  notes(); await vi.advanceTimersByTimeAsync(1000);
  for (let turn = 0; turn < 30; turn++) {
    const phrase = notes(), kanun = phrase.filter((note) => note.buffer === phrase.at(-1)!.buffer);
    rests.push(kanun[0]!.at - context!.currentTime);
    heard.push(kanun.map((note) => STRINGS.findIndex((commas) => Math.abs(2 ** (commas / 53) - note.playbackRate.value) < 1e-9)).join(''));
    expect(SEYIR[turn % 3]!.map((notes) => notes.replace(/\./g, ''))).toContain(heard.at(-1));
    context!.currentTime = kanun.at(-1)!.at + 2;
    phrase.at(-1)!.onended();
  }
  expect(new Set(heard).size).toBeGreaterThan(5);
  expect(Math.min(...rests)).toBeGreaterThan(1.4);
  expect(Math.min(...rests.slice(-5))).toBeGreaterThan(7); // the rests grow
});

test('a browser without sound, or one that refuses, is no trouble', async () => {
  const said = (['log', 'info', 'warn', 'error'] as const).map((how) => vi.spyOn(console, how));
  const all = () => {
    const sound = createSound(false);
    for (let i = 0; i < 2; i++) {
      sound.start(); sound.purr(true); NAMES.forEach(sound.cue); sound.mute(true); sound.mute(false); sound.purr(false);
    }
  };
  let asked = 0;
  vi.stubGlobal('AudioContext', class { constructor() { asked++; throw new Error('no'); } });
  expect(all).not.toThrow();
  expect(asked).toBe(1);
  vi.stubGlobal('AudioContext', class extends Context { override resume() { return Promise.reject(new Error('no')); } override suspend() { return Promise.reject(new Error('no')); } });
  expect(all).not.toThrow();
  await vi.advanceTimersByTimeAsync(200); // Vitest fails here if a refusal was left lying around
  vi.unstubAllGlobals();
  expect(typeof AudioContext).toBe('undefined');
  expect(all).not.toThrow();
  for (const spy of said) expect(spy).not.toHaveBeenCalled();
});
