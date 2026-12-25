import type { GameEvent, Landing } from '../engine/types.ts';

/** What can be heard: how a move landed, what the loupe found, her price, the shouts, the tea and the two endings. */
export type Cue = Landing | 'true' | 'stretched' | 'price' | Extract<GameEvent, { type: 'shout' }>['line'] | 'left' | 'sip' | 'sit';

export interface Sound {
  /** Call it from a click or a key press, because browsers let no sound begin before one. It is safe to call it again. */
  start(): void;
  cue(name: Cue): void;
  /** The cat purrs while he is in view and warm. After a while he falls asleep. */
  purr(on: boolean): void;
  mute(on: boolean): void;
}

/**
 * The strings, in commas: 53 of them make an octave, and a semitone of the piano has about 4.4. They are called rast,
 * dügâh, segâh, çârgâh, nevâ, hüseynî, acem, eviç, gerdâniye and muhayyer. The music is in makam Hüseynî, which comes
 * to rest on string 1. The happy ending is in makam Rast, which rests on string 0 and sounds brighter.
 */
export const STRINGS = [-9, 0, 8, 13, 22, 31, 35, 39, 44, 53] as const;

/** A line of the score. In the notes a digit plucks a string, a dot waits one step, and ~ lets the string give way. */
type Line = readonly [voice: Voice, secondsPerStep: number, notes: string, loud: number];

export const CUES: Readonly<Record<Cue, readonly Line[]>> = {
  sit: [['wood', 0.1, '0', 0.12], ['oud', 0.075, '123.5....', 0.17]],
  sip: [['glass', 0.07, '1.3', 0.25]],
  fair: [['kanun', 0.065, '4.5.9..', 0.27]],
  low: [['kanun', 0.065, '4.3.1..', 0.27]],
  walkaway: [['wood', 0.12, '1..0', 0.6]],
  wrong: [['oud', 0.08, '2..0.', 0.22]],
  admired: [['glass', 0.05, '5', 0.14], ['kanun', 0.07, '89....', 0.26]],
  insult: [], caught: [], // a shout always follows these two, and says it better
  true: [['kanun', 0.03, '1.5.9..........', 0.24]],
  stretched: [['kanun', 0.1, '5~...', 0.42]],
  price: [['coin', 0.05, '5.31..0', 0.27]],
  'yok-artik': [['tile', 0.1, '1', 0.75], ['oud', 0.1, '.6.2..', 0.32]],
  'son-fiyat': [['tile', 0.1, '0', 0.75], ['oud', 0.1, '.5..1...', 0.32]],
  insaf: [['tile', 0.1, '4', 0.75], ['kanun', 0.055, '.3.4.5.8.9...', 0.3]],
  'hayirli-olsun': [['tile', 0.1, '4', 0.75], ['kanun', 0.105, '0.2.4.5432.4.7.8........', 0.27],
    ['oud', 0.105, '0........4.....0........', 0.24], ['coin', 0.105, '...............5.31', 0.14]],
  left: [['wood', 0.09, '0..9', 0.7]],
};

/** The path of the makam: a phrase around string 5, one that shows the high strings, and one that comes down to rest. */
export const SEYIR = [
  ['1...5.....4.3.4.5............', '5...8.7.5...4...5............', '3.4.5.....434...5............', '5.....4.5.7.8...5............'],
  ['8...9...8.7.8...5............', '9.....8.6.5.6.4..............', '5.7.8.....6.5.4.5.3..........', '5.8...9.8.7.5...4............'],
  ['5...4.3.2...3.2.1............', '3...4.3.2.0...2.1............', '4.5.4.3.2.1.0...1............', '6.5.4...3.2.3...1............'],
] as const;
const MUSIC = 0.075, PURR = 0.08;

/** Samples per second. The voices keep their own rate, so that they sound the same on every device. */
const RATE = 32000, TURN = 2 * Math.PI;
const noise = () => 2 * Math.random() - 1;

/**
 * A plucked string, after Karplus and Strong: the pluck runs round a loop, and every round wears it smoother.
 * `aside` says where along the string the finger plucks. Near the end it sounds brighter.
 */
function string(hz: number, aside: number) {
  const ring = 2.6, y = new Float32Array(ring * RATE), wear = 0.001 ** (1 / hz / ring);
  const round = Math.ceil(RATE / hz), slack = RATE / hz - round + 1;
  for (let i = 0; i < y.length; i++) {
    y[i] = i < round ? (i < aside * round ? 1 - aside : -aside) + 0.1 * noise() : wear * (slack * y[i - round]! + (1 - slack) * y[i - round + 1]!);
  }
  return y;
}
/** A thing that is struck rings in a few tones of its own, each until nobody can hear it. 0 hertz stands for noise. */
function struck(...tones: readonly (readonly [hz: number, fade: number, loud: number])[]) {
  const y = new Float32Array(RATE / 2);
  for (const [hz, fade, loud] of tones) {
    for (let i = 0, now = loud; i < 6 * fade * RATE; i++, now *= 1 - 1 / fade / RATE) y[i]! += now * (hz ? Math.sin(TURN * hz / RATE * i) : noise());
  }
  return y;
}
const VOICES = {
  /** Each note of a kanun has three strings, never quite in tune with each other. */
  kanun: () => [295.3, 295.6, 296].map((hz) => string(hz, 1 / 7)).reduce((a, b) => a.map((x, i) => x + b[i]!)).map((x) => x / 3),
  oud: () => string(147.8, 1 / 4),
  coin: () => struck([0, 0.004, 0.12], [3710, 0.08, 0.4], [3745, 0.06, 0.2], [6420, 0.05, 0.18], [8640, 0.03, 0.1]),
  glass: () => struck([0, 0.002, 0.1], [2630, 0.07, 0.6], [6050, 0.04, 0.2], [10900, 0.02, 0.1]),
  wood: () => struck([0, 0.005, 0.15], [240, 0.04, 0.35], [560, 0.03, 0.25], [1250, 0.018, 0.17], [2600, 0.008, 0.08]),
  tile: () => struck([0, 0.014, 0.2], [110, 0.07, 0.3], [230, 0.05, 0.2], [1450, 0.03, 0.17], [2380, 0.02, 0.13]),
  /** A breath out and a breath in, of noise that beats 70 times. Played 16 times slower, the hiss becomes a purr. */
  cat: () => new Float32Array(5600).map((_, i) => {
    const breath = TURN * i / 5600;
    return noise() * (0.2 + Math.sin(breath)) * Math.max(0, Math.sin(70 * breath + 4 * Math.cos(breath))) ** 2;
  }),
};
type Voice = keyof typeof VOICES;

/** Everything that needs the browser: one AudioContext, and what plays on it. */
function open() {
  const ctx = new AudioContext(), rate = ctx.sampleRate, made: Partial<Record<Voice, AudioBuffer>> = {};
  const plug = <N extends AudioNode>(node: N, into: AudioNode) => { node.connect(into); return node; };
  const level = (into: AudioNode, gain = 1) => plug(new GainNode(ctx, { gain }), into);
  const buffer = (data: Float32Array<ArrayBuffer>, sampleRate: number) => { const b = new AudioBuffer({ length: data.length, sampleRate }); b.copyToChannel(data, 0); return b; };
  // A voice is worked out when it is first needed, so that the first click stays quick.
  const voice = (name: Voice) => (made[name] ??= buffer(VOICES[name](), RATE));

  // However much sounds at once, the sum bends before it could crackle.
  const curve = Float32Array.from({ length: 1025 }, (_, i) => 0.8 * Math.tanh((i / 512 - 1) / 0.8));
  const knob = level(ctx.destination), soft = plug(new WaveShaperNode(ctx, { curve }), knob);
  // The shop echoes a little, and the music comes from the back of it.
  const shop = level(soft), back = plug(new BiquadFilterNode(ctx, { frequency: 1800 }), shop);
  const echo = new Float32Array(rate / 2).map((_, i) => noise() * Math.exp(-i / rate / 0.09));
  shop.connect(plug(new ConvolverNode(ctx, { buffer: buffer(echo, rate) }), level(soft, 0.25)));
  const cat = level(shop, 0);
  plug(new AudioBufferSourceNode(ctx, { buffer: voice('cat'), playbackRate: 1 / 16, loop: true }), cat).start();
  function purr(on: boolean) {
    const now = ctx.currentTime;
    cat.gain.cancelScheduledValues(now); // he may still have been about to fall asleep
    cat.gain.setTargetAtTime(on ? PURR : 0, now, 0.4);
    if (on) cat.gain.setTargetAtTime(0, now + 20, 5);
  }

  function play([name, step, notes, loud]: Line, at: number, into: AudioNode = shop) {
    const hand = level(into, loud), end = at + notes.length * step;
    hand.gain.setTargetAtTime(0, end, 0.04); // it damps the strings
    return [...notes.matchAll(/\d/g)].map(({ 0: digit, index: i }) => {
      const playbackRate = 2 ** (STRINGS[+digit]! / 53), when = at + (i + 0.1 * Math.random()) * step;
      const source = plug(new AudioBufferSourceNode(ctx, { buffer: voice(name), playbackRate }), level(hand, 0.8 + 0.2 * Math.random()));
      if (notes[i + 1] === '~') source.playbackRate.setTargetAtTime(playbackRate * 0.8, when + step, 0.1);
      source.start(when);
      source.stop(end + 0.4);
      return source;
    });
  }
  /** A rest and a phrase, over and over. The rests grow, so that a page left open falls silent by and by. */
  function music(turn: number) {
    const phrases = SEYIR[turn % 3]!, notes = phrases[Math.floor(Math.random() * phrases.length)]!;
    const step = 0.2 + 0.04 * Math.random(), at = ctx.currentTime + 1.5 + 4 * Math.random() + turn / 4;
    // The left hand doubles the long notes an octave lower, a little late.
    play(['oud', step, notes.replace(/\d(?!\.{3})/g, '.'), MUSIC * 0.6], at + 0.03, back);
    play(['kanun', step, notes, MUSIC], at, back).at(-1)!.onended = () => music(turn + 1);
  }
  // The kanun takes the longest to work out, and the first click should not wait for it.
  setTimeout(() => music(0), 1000);
  return { ctx, knob, purr, play };
}

export function createSound(muted: boolean): Sound {
  // `null` stands for a browser that has no sound, or refuses it. The game goes on without.
  let band: ReturnType<typeof open> | null | undefined, started = false, purrs = false, next = 0;
  const heard = () => !muted && !document.hidden;

  /** The sound runs while it is wanted and the page is in view. Otherwise it fades out, and then all of it sleeps. */
  function sync() {
    if (band === undefined && started && !muted) {
      try { band = open(); band.purr(purrs); document.addEventListener('visibilitychange', sync); } catch { band = null; }
    }
    if (!band) return;
    const { ctx, knob } = band;
    knob.gain.setTargetAtTime(+heard(), ctx.currentTime, 0.015);
    if (heard()) ctx.resume().catch(() => {});
    else setTimeout(() => { if (!heard()) ctx.suspend().catch(() => {}); }, 120);
  }
  return {
    // Not every key counts as a gesture. A context made before the first one would write a warning to the console.
    start() { if (navigator.userActivation?.hasBeenActive !== false) { started = true; sync(); } },
    cue(name) {
      if (!band || !heard() || !CUES[name].length) return;
      // A player in a hurry skips the pauses between the cues. They then follow each other closely, but not all at once.
      const { ctx, play } = band, at = Math.max(ctx.currentTime, next);
      // The clock of a sleeping context stands still. One cue may wait for it to wake, but not a whole row of old ones.
      if (ctx.state !== 'running' && at > ctx.currentTime) return;
      next = at + 0.08;
      for (const line of CUES[name]) play(line, at);
    },
    purr(on) { purrs = on; band?.purr(on); },
    mute(on) { muted = on; sync(); },
  };
}
