import type { CSSProperties } from 'react';
import type { Lick, LickNote } from '../data/types.ts';
import { LICK_SLOTS_PER_BAR, ringsInto, type LickPosition } from '../music/lick.ts';
import { DeadDot, Dot, inWords, type DotMode } from './Neck.tsx';

const COUNT = ['1', '2', '3', '4'].flatMap((beat) => [beat, 'e', '&', 'a']);
/** "a of 4", or "beat 4". */
const countInWords = (slot: number) => (slot % 4 === 0 ? `beat ${COUNT[slot]}` : `${COUNT[slot]} of ${1 + (slot >> 2)}`);

/** Each row is two beats, one cell for each sixteenth. */
const ROW = 8;
const CELL = 44;
/** The panel runs a little past the cells on each side. */
const EDGE = 7;
const WIDTH = ROW * CELL + 2 * EDGE;
const HEAD = 25;

const name = ({ play, label }: LickNote) => (play === 'dead' ? 'dead note' : label);

/** One note for VoiceOver: "& of 2, note 3, D string, fret 4, index finger." */
function noteInWords(position: LickPosition, bar: number, alone: boolean): string {
  const { slot, length, play, label } = position;
  const where = inWords(position).slice(label.length + 2);
  const how = play === 'pluck' ? '' : play === 'dead' ? '' : `, ${play}`;
  const rings = !alone && slot + length > LICK_SLOTS_PER_BAR ? `, rings into bar ${bar + 2}` : '';
  return `${countInWords(slot)}, ${play === 'dead' ? 'dead note' : `note ${label}`}, ${where}${how}${rings}`;
}

interface BarMapProps {
  lick: Lick;
  /** From 0. */
  bar: number;
  /** Across a circle. */
  size: number;
  /** Places in the bar. */
  now?: number;
  next?: number;
  /** The sixteenth playing now. */
  slot?: number;
  /** Drums only: the numbers go, and the rhythm stays. */
  blank?: boolean;
  /** Every note lit, from first to last. */
  lit?: boolean;
  /** Say "hammer", "slide", "dead" and "still ringing". */
  words?: boolean;
  /** A note is ringing in from the bar before. */
  ringing?: boolean;
  /** Nothing rings out of it: a bar on its own, or the last of a go. */
  stops?: boolean;
  /** Makes each note a button. */
  onPick?(place: number): void;
  /** The bar's notes on the neck, for reading out. */
  positions?: readonly LickPosition[];
}

/** One bar as a map: two rows of two beats, with each note under its count. */
export function BarMap({ lick, bar, size, now = -1, next = -1, slot = -1, blank = false, lit = false, words = true, ringing = false, stops = false, onPick, positions }: BarMapProps) {
  const { notes } = lick.bars[bar]!;
  const into = ringing ? ringsInto(lick, bar) : null;
  const colourOf = ({ label }: LickNote) => (label === '1' && !blank ? 'var(--orange)' : 'var(--cream)');
  const modeOf = (place: number): DotMode => (lit || place === now ? 'now' : place === next ? 'next' : 'wait');
  const labels = positions?.map((position) => noteInWords(position, bar, stops)) ?? notes.map((note) => `${countInWords(note.slot)}, ${blank ? 'a note' : name(note)}`);
  const quiet = into && !notes.some((note) => note.slot === 0) ? ['Still ringing. Nothing to play on 1'] : [];
  return (
    <div className="bar-map" role={onPick ? 'group' : 'img'} aria-label={onPick ? `Bar ${bar + 1}` : `Bar ${bar + 1}. ${[...quiet, ...labels].join('. ')}.`}>
      {[0, ROW].map((from) => {
        const here = (at: number) => at >= from && at < from + ROW;
        const x = (at: number) => (at - from) * CELL + CELL / 2;
        const inRow = notes.flatMap((note, place) => (here(note.slot) ? [{ ...note, place }] : []));
        const said = words && !blank && ((into !== null && from === 0) || inRow.some(({ play }) => play !== 'pluck'));
        const height = HEAD + size + 7 + (said ? 14 : 0);
        const middle = HEAD + size / 2 + 2;
        const say = (at: number, word: string) => (
          <text x={at} y={height - 5} className="ct hit" fontSize="16">
            {word}
          </text>
        );
        const tail = (key: string, note: LickNote, starts: number, ends: number) => {
          const comesIn = starts < from;
          const goesOn = ends > from + ROW;
          if (ends <= from || starts >= from + ROW) return null;
          const x1 = comesIn ? 1 - EDGE : x(starts);
          const x2 = goesOn ? WIDTH - EDGE - 1 : (ends - from) * CELL - 11.5;
          return (
            x2 - x1 > size / 2 + 1 && (
              <g key={key}>
                <path d={`M${x1} ${middle}H${x2}`} stroke={colourOf(note)} strokeWidth="9" />
                {!goesOn && <circle cx={x2} cy={middle} r="4.5" fill={colourOf(note)} />}
              </g>
            )
          );
        };
        return (
          <div key={from}>
            <svg viewBox={`${-EDGE} 0 ${WIDTH} ${height}`} aria-hidden="true">
              {[0, 1].map((beat) => (
                <rect key={beat} x={beat ? 177.5 : -6} width="180.5" height={height} rx="13" fill={beat ? 'var(--moss-2)' : 'var(--moss)'} />
              ))}
              {COUNT.slice(from, from + ROW).map((label, i) => {
                const at = from + i;
                const on = at === slot;
                return (
                  <g key={at}>
                    {on && <rect x={i * CELL + 6} y="2" width="32" height={HEAD - 3} rx="8" fill="var(--cream)" />}
                    <text
                      x={x(at)}
                      y={HEAD - 6}
                      className={`ct ${notes.some((note) => note.slot === at) ? 'hit' : ''} ${on ? 'lit' : ''}`}
                      fontSize={i % 4 === 0 ? 22 : 20}
                    >
                      {label}
                    </text>
                  </g>
                );
              })}
              {into && tail('into', into.note, -1, into.length)}
              {into && said && from === 0 && (
                <text x="4" y={height - 5} className="ct hit from-left" fontSize="16">
                  still ringing
                </text>
              )}
              {notes.map((note, place) => {
                const ends = note.slot + note.length;
                // A sixteenth is no longer than its circle.
                return note.length > 1 && tail(`${place}`, note, note.slot, stops ? Math.min(ends, LICK_SLOTS_PER_BAR) : ends);
              })}
              {inRow.map(({ place, slot: at, play }) => {
                if (play === 'pluck') return null;
                if (play === 'dead') return said && <g key={place}>{say(x(at), 'dead')}</g>;
                const first = x(notes[place - 1]!.slot);
                const across = x(at) - first;
                return (
                  <g key={place}>
                    <rect
                      x={first - size / 2 - 2}
                      y={middle - size / 2 - 2}
                      width={across + size + 4}
                      height={size + 4}
                      rx={size / 2 + 2}
                      fill="var(--lilac)"
                    />
                    {said && say(first + across / 2, play)}
                  </g>
                );
              })}
              {inRow.map(({ place, slot: at, play, label }) => {
                const mode = modeOf(place);
                return (
                  <g key={place} transform={`translate(${x(at)} ${middle}) scale(${size / 58})`}>
                    {lit && (play === 'dead' ? <DeadDot mode="wait" /> : <Dot label={label} mode="wait" />)}
                    <g className={lit ? 'arrive' : undefined} style={{ '--place': place } as CSSProperties}>
                      {play === 'dead' ? <DeadDot mode={mode} /> : blank ? <BlankDot mode={mode} /> : <Dot label={label} mode={mode} />}
                    </g>
                  </g>
                );
              })}
            </svg>
            {onPick &&
              inRow.map(({ place, slot: at }) => (
                <button
                  key={place}
                  aria-label={labels[place]}
                  aria-pressed={place === now}
                  style={{ left: `${(((at - from) * CELL + EDGE) / WIDTH) * 100}%`, width: `${(CELL / WIDTH) * 100}%` }}
                  onClick={() => onPick(place)}
                />
              ))}
          </div>
        );
      })}
    </div>
  );
}

/** A note with its number hidden. */
const BlankDot = ({ mode }: { mode: DotMode }) => (
  <circle
    r={mode === 'wait' ? 20 : 26}
    fill={mode === 'now' ? 'var(--cream)' : mode === 'next' ? 'var(--purple)' : 'var(--ink)'}
    stroke="var(--cream)"
    strokeWidth="3.5"
  />
);

/** For the first time: what each part of a bar means. */
export const SampleBar = () => (
  <svg viewBox="0 0 264 76" role="img" aria-label="A sample: note 6 on 1, held. Note 5 on the a of 1. Note 3 on 2.">
    <rect width="264" height="76" rx="13" fill="var(--moss)" />
    {COUNT.slice(0, 6).map((label, i) => (
      <text key={i} x={i * CELL + CELL / 2} y="20" className={`ct ${[0, 3, 4].includes(i) ? 'hit' : ''}`} fontSize="21">
        {label}
      </text>
    ))}
    <path d="M22 49H81" stroke="var(--cream)" strokeWidth="9" strokeLinecap="round" />
    {(
      [
        [0, '6', 'now'],
        [3, '5', 'next'],
        [4, '3', 'wait'],
      ] as const
    ).map(([i, label, mode]) => (
      <g key={i} transform={`translate(${i * CELL + CELL / 2} 49) scale(.74)`}>
        <Dot label={label} mode={mode} />
      </g>
    ))}
  </svg>
);

/** A lick at a glance: the rhythm of its first bar, two beats to a row. */
export function LickGlyph({ lick }: { lick: Lick }) {
  return (
    <svg className="glyph" viewBox="0 0 60 50" aria-hidden="true">
      <rect width="60" height="50" rx="11" fill="var(--ink)" />
      {COUNT.map((_, slot) => {
        const at = { cx: 7.2 + (slot % ROW) * 6.5, cy: slot < ROW ? 16 : 34 };
        const note = lick.bars[0]!.notes.find((note) => note.slot === slot);
        if (!note) return <circle key={slot} {...at} r="1.1" fill="var(--fret)" />;
        if (note.label !== '1') return <circle key={slot} {...at} r="3.2" fill="var(--cream)" />;
        return (
          <g key={slot}>
            <circle {...at} r="4" fill="var(--orange)" />
            <circle {...at} r="1.8" fill="var(--ink)" />
          </g>
        );
      })}
    </svg>
  );
}
