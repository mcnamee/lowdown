import type { Curriculum, KeyId, Lick, LickNote } from '../data/types.ts';
import type { BassNote, LickLine } from '../audio/lickSounds.ts';
import type { Position } from './neck.ts';

/** Licks count in sixteenths. The other exercises count in eighths. */
export const LICK_SLOTS_PER_BAR = 16;

/** MIDI number of the open E string, where `Position.pitch` counts from. */
const OPEN_E = 28;

export interface LickPosition extends Position {
  /** Bar of the lick, from 0. */
  bar: number;
  /** Sixteenth of that bar, from 0. */
  slot: number;
  length: number;
  play: LickNote['play'];
}

/** Every note of a lick in one key, in order. Throws rather than return a note that is off the neck. */
export function lickPositions(c: Curriculum, lick: Lick, key: KeyId): LickPosition[] {
  const one = lick.ones[key];
  if (!one) throw new Error(`${lick.id} has no place in ${key}`);
  const oneString = c.strings.findIndex((s) => s.name === one.string);
  return lick.bars.flatMap(({ notes }, bar) =>
    notes.map(({ slot, length, label, finger, play, ...from }) => {
      const stringIndex = oneString + from.string;
      const fret = one.fret + from.fret;
      const string = c.strings[stringIndex];
      // No lick uses an open string. Its fingers wouldn't be the ones in the table.
      if (!string || fret < 1 || fret > c.highestFret) throw new Error(`${lick.id} in ${key}: ${label} is off the neck`);
      return { bar, slot, length, play, label, string: string.name, stringIndex, fret, finger, pitch: string.pitch + fret };
    }),
  );
}

const hitsIn = (row: string, start: number) => [...row].flatMap((c, slot) => (c === 'x' ? [start + slot] : []));

/** What a note that rings into this bar has left of it, counted from the bar line. Null if nothing does. */
export function ringsInto(lick: Lick, bar: number): { length: number; note: LickNote } | null {
  const note = lick.bars.at(bar - 1)!.notes.at(-1)!;
  const length = note.slot + note.length - LICK_SLOTS_PER_BAR;
  return length > 0 ? { length, note } : null;
}

/** The chord the band is on, from a slot of a bar, and when it next changes. */
export function chordAt(lick: Lick, bar: number, slot: number): { now: string; next: string } {
  const { chords } = lick.bars[bar]!;
  const at = chords.findLastIndex((change) => change.slot <= slot);
  return { now: chords[at]!.chord, next: (chords[at + 1] ?? lick.bars[(bar + 1) % lick.bars.length]!.chords[0]!).chord };
}

/** What the band plays, once through: the whole lick, or one bar of it to loop alone. */
export function lickLine(c: Curriculum, lick: Lick, key: KeyId, { bar, bass }: { bar: number | null; bass: boolean }): LickLine {
  const bars = lick.bars.flatMap(({ drums }, i) => (bar === null || bar === i ? [{ i, drums }] : []));
  const startOf = (i: number) => bars.findIndex((b) => b.i === i) * LICK_SLOTS_PER_BAR;
  const hits = (row: keyof Lick['bars'][number]['drums']) => bars.flatMap(({ i, drums }) => hitsIn(drums[row], startOf(i)));

  const plucks: BassNote[][] = [];
  for (const note of bass ? lickPositions(c, lick, key) : []) {
    if (bar !== null && bar !== note.bar) continue;
    const { length, play } = note;
    const next = { slot: startOf(note.bar) + note.slot, length, play, midi: OPEN_E + note.pitch };
    const last = plucks.at(-1);
    if (play === 'pluck' || play === 'dead' || !last) plucks.push([next]);
    else last.push(next);
  }
  return {
    slots: bars.length * LICK_SLOTS_PER_BAR,
    swing: lick.swing,
    late: lick.late / 1000,
    stopsAtEnd: bar !== null,
    drums: { kick: hits('kick'), snare: hits('snare'), ghost: hits('ghost'), closed: hits('closed'), open: hits('open') },
    plucks,
  };
}

interface Lit {
  /** The notes on the neck, in the order they are played. */
  positions: readonly LickPosition[];
  /** The bar being played or looked at. */
  bar?: number | undefined;
  now: LickPosition | null;
  next: LickPosition | null;
}

/** The finger to name over a fret. One fret can take two fingers in a lick, so the nearest use of it wins. */
export function fingerOver(fret: number, { positions, bar, now, next }: Lit): LickPosition['finger'] | undefined {
  // The finger that slides came from the note before, so that fret is still its own.
  const from = now?.play === 'slide' ? positions[positions.indexOf(now) - 1] : undefined;
  return [now, from, next, ...positions.filter((note) => note.bar === bar), ...positions].find((note) => note?.fret === fret)?.finger;
}
