import type { Lick } from '../data/types.ts';
import { fingerOver, type LickPosition } from '../music/lick.ts';
import { Fretboard } from './Neck.tsx';

const sameSpot = (a: LickPosition) => (b: LickPosition) => a.stringIndex === b.stringIndex && a.fret === b.fret;

interface LickNeckProps {
  lick: Lick;
  /** The notes to show, so the neck stays put while they play. */
  positions: readonly LickPosition[];
  /** The bar being played or looked at, which names the fingers. */
  bar?: number;
  now?: LickPosition | null;
  next?: LickPosition | null;
  show?: 'play' | 'all' | 'arrive';
}

/** A lick on the fretboard. Notes go by string and fret, as one number can be in two places. */
export function LickNeck({ lick, positions, bar, now = null, next = null, show = 'play' }: LickNeckProps) {
  const spots = positions.filter((note, i) => positions.findIndex(sameSpot(note)) === i);
  const at = (note: LickPosition | null) => (note ? spots.findIndex(sameSpot(note)) : null);
  return (
    <Fretboard
      name={lick.name}
      notes={spots}
      fingerAt={(fret) => fingerOver(fret, { positions, bar, now, next })}
      show={show}
      now={at(now)}
      next={at(next)}
      dead={now?.play === 'dead'}
    />
  );
}
