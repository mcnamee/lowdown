import type { LickNote } from '../data/types.ts';
import { ATTACK, HIGHEST, type Drum, type Kit, type Take } from './kit.ts';

/** One time through a lick, or through one bar of it. Slots are sixteenths. */
export interface LickLine {
  slots: number;
  /** Where the "e" and "a" land between the eighths on each side, as a percentage. */
  swing: number;
  /** Seconds the bass sits behind the drums. */
  late: number;
  /** One bar looping alone: a note that would ring over the bar line stops there. */
  stopsAtEnd: boolean;
  drums: Record<'kick' | 'snare' | 'ghost' | 'closed' | 'open', readonly number[]>;
  /** Each pluck, with the slides and hammers that follow on from it. Empty with the bass off. */
  plucks: readonly (readonly BassNote[])[];
}

export interface BassNote {
  slot: number;
  length: number;
  midi: number;
  play: LickNote['play'];
}

export interface DrumHit {
  kind: 'drum';
  drum: Drum;
  /** Counts up through the go, so no two hits in a row are the same recording. */
  take: number;
  at: number;
  level: number;
  /** When a closed hi-hat cuts an open one off. */
  until: number | null;
}

export interface DeadNote {
  kind: 'dead';
  at: number;
  midi: number;
}

/** One sounding pitch, with any slides. A hammer starts another. */
export interface Tone {
  kind: 'tone';
  at: number;
  until: number;
  midi: number;
  /** The recording to use, as a MIDI number. */
  recording: number;
  /** Each slide starts and arrives at these times. */
  slides: { from: number; to: number; midi: number }[];
  /** Joined on to the tone before, with no new attack. */
  hammered: boolean;
  /** Ends because a hammer takes over. */
  handsOver: boolean;
}

export type LickSound = DrumHit | DeadNote | Tone;

const SLIDE = 0.07;
const COUNT_IN_LEVEL = 1.3;

/** A number of slots, with the swing: every second sixteenth is a little late. */
export const swung = (slot: number, swing: number): number => slot + (slot & 1 ? swing / 50 - 1 : 0);

const wrap = (n: number, size: number) => ((n % size) + size) % size;

/**
 * What starts in one slot of a go. `from` is where it came in, after the count-in, and `slots` is where it
 * ends. Slides and hammers belong to the slot of their pluck.
 */
export function soundsAt(line: LickLine, slot: number, { from, slots, tempo, zero }: { from: number; slots: number; tempo: number; zero: number }): LickSound[] {
  const sixteenth = 15 / tempo;
  const timeOf = (n: number) => zero + swung(n, line.swing) * sixteenth;
  if (slot < from) {
    return slot % 4 === 0 ? [{ kind: 'drum', drum: 'hat', take: wrap(slot / 4, 4), at: timeOf(slot), level: COUNT_IN_LEVEL, until: null }] : [];
  }
  const place = slot % line.slots;
  const round = Math.floor(slot / line.slots);
  const start = slot - place;
  const sounds: LickSound[] = [];

  const { kick, snare, ghost, closed, open } = line.drums;
  const hit = (row: readonly number[], drum: Drum, until: number | null = null) => {
    const i = row.indexOf(place);
    if (i >= 0) sounds.push({ kind: 'drum', drum, take: round * row.length + i, at: timeOf(slot), level: 1, until });
  };
  hit(kick, 'kick');
  hit(snare, 'snare');
  hit(ghost, 'ghost');
  hit(closed, slot & 1 ? 'softHat' : 'hat');
  if (open.includes(place)) {
    const next = [1, 2].flatMap((n) => [...closed, ...open].map((s) => s + (n - 1) * line.slots)).filter((s) => s > place);
    const cut = start + Math.min(...next);
    hit(open, 'openHat', cut < slots ? timeOf(cut) : null);
  }

  const i = line.plucks.findIndex(([first]) => first!.slot === place);
  const notes = line.plucks[i];
  if (!notes) return sounds;
  const bassAt = (n: number) => timeOf(n) + line.late;
  const { midi, play } = notes[0]!;
  const at = bassAt(slot);
  if (play === 'dead') return [...sounds, { kind: 'dead', at, midi }];

  // A length is in straight sixteenths. The next note stops this one, and so does the end.
  const last = notes.at(-1)!;
  const following = line.plucks[i + 1]?.[0]!.slot ?? line.slots + line.plucks[0]![0]!.slot;
  const end = Math.min(
    bassAt(start + last.slot) + last.length * sixteenth * 0.97,
    bassAt(start + following),
    line.stopsAtEnd ? bassAt(start + line.slots) : Infinity,
    bassAt(slots),
  );
  // Every second pluck borrows the recording next door, so a repeated note is never the same twice.
  const recording = (pitch: number) => ((round * line.plucks.length + i) % 2 === 0 ? pitch : pitch < HIGHEST ? pitch + 1 : pitch - 1);
  let tone: Tone = { kind: 'tone', at, until: end, midi, recording: recording(midi), slides: [], hammered: false, handsOver: false };
  sounds.push(tone);
  for (const next of notes.slice(1)) {
    const to = bassAt(start + next.slot);
    if (next.play === 'slide') {
      const before = tone.slides.at(-1)?.to ?? tone.at;
      tone.slides.push({ from: to - Math.min(SLIDE, (to - before) * 0.6), to, midi: next.midi });
    } else {
      tone.until = to;
      tone.handsOver = true;
      tone = { kind: 'tone', at: to, until: end, midi: next.midi, recording: recording(next.midi), slides: [], hammered: true, handsOver: false };
      sounds.push(tone);
    }
  }
  return sounds;
}

/** A hammer skips this much of the recording, so there is no pick in it. */
const PAST_THE_PICK = 0.03;
const HAMMER_LEVEL = 0.85;

/** Books one sound on the audio clock. Gives back what is needed to stop it. */
export function playSound(context: BaseAudioContext, output: AudioNode, kit: Kit, sound: LickSound): AudioBufferSourceNode {
  const source = context.createBufferSource();
  source.buffer = kit.buffer;
  const volume = context.createGain();
  source.connect(volume).connect(output);
  const { gain } = volume;
  const begin = (take: Take, at: number, skip = 0) => source.start(Math.max(0, at), take.start + skip, take.length - skip);
  /** Falls quickly at first, then slowly, like a hand touching the string. */
  const fade = (level: number, from: number, seconds: number) => {
    gain.setValueAtTime(level, from);
    gain.linearRampToValueAtTime(level / 4, from + seconds / 2);
    gain.linearRampToValueAtTime(0, from + seconds);
    source.stop(from + seconds);
  };

  if (sound.kind === 'drum') {
    const take = kit.drum(sound.drum, sound.take);
    const level = take.gain * sound.level;
    gain.setValueAtTime(level, 0);
    begin(take, sound.at - ATTACK);
    if (sound.until !== null) fade(level, Math.max(sound.at, sound.until - 0.005), 0.02);
    return source;
  }
  if (sound.kind === 'dead') {
    const take = kit.dead(sound.midi);
    gain.setValueAtTime(take.gain, 0);
    begin(take, sound.at - ATTACK);
    return source;
  }

  const take = kit.note(sound.recording);
  const speed = (midi: number) => 2 ** ((midi - sound.recording) / 12);
  const { playbackRate } = source;
  let pitch = sound.midi;
  playbackRate.value = speed(pitch);
  for (const { from, to, midi } of sound.slides) {
    playbackRate.setValueAtTime(speed(pitch), from);
    playbackRate.exponentialRampToValueAtTime(speed(midi), to);
    pitch = midi;
  }
  const level = take.gain * (sound.hammered ? HAMMER_LEVEL : 1);
  // Set as events, as some versions of Safari glide to a plain value.
  gain.setValueAtTime(sound.hammered ? 0 : level, 0);
  if (sound.hammered) {
    gain.setValueAtTime(0, sound.at);
    gain.linearRampToValueAtTime(level, sound.at + 0.004);
    begin(take, sound.at, PAST_THE_PICK);
  } else {
    begin(take, sound.at - ATTACK);
  }
  if (sound.handsOver) fade(level, sound.at + Math.max(0.005, sound.until - sound.at), 0.006);
  else fade(level, Math.max(sound.at + 0.005, sound.until - 0.005), 0.05);
  return source;
}

const LOUDEST_IN = 3;

/** Where a lick's sounds meet: a soft limit, so the bass and drums together never clip. */
export function lickOutput(context: BaseAudioContext): AudioNode {
  const into = context.createGain();
  into.gain.value = 1 / LOUDEST_IN;
  const limit = context.createWaveShaper();
  // Matches the recordings the player approved, a touch lower so that no key can clip.
  limit.curve = Float32Array.from({ length: 4097 }, (_, i) => 1.12 * Math.tanh((i / 2048 - 1) * LOUDEST_IN * 1.05));
  into.connect(limit).connect(context.destination);
  return into;
}
