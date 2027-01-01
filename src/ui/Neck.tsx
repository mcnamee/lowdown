import { memo, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { curriculum } from '../data/curriculum.ts';
import type { BoxId } from '../data/types.ts';
import { boxName, getShape, positions, type Position } from '../music/neck.ts';

export type DotMode = 'now' | 'next' | 'wait';

/** One note, drawn around 0, 0. Solid is now, purple is next, hollow is waiting. */
export const Dot = memo(function Dot({ label, mode, word = false }: { label: string; mode: DotMode; word?: boolean }) {
  const parts = label.split(' ');
  const number = parts.at(-1)!;
  const twin = parts.length > 1 ? parts[0]! : null;
  /** "high flat 3" takes three lines. */
  const middle = parts.length > 2 ? parts[1]! : null;
  const one = number === '1';
  const colour = one ? 'var(--orange)' : 'var(--cream)';
  const radius = one ? 29 : 26;
  const solid = mode === 'now';
  const next = mode === 'next';
  const text = solid ? (one ? 'var(--ink)' : 'var(--green)') : next ? 'var(--cream)' : colour;
  const edge = solid ? 'var(--ink)' : colour;
  const write = (y: number, size: number, what: string) => (
    <text x={one && what === number ? -1 : 0} y={y} className="dot-text" fontSize={size} fill={text}>
      {what}
    </text>
  );
  return (
    <>
      <circle
        r={radius}
        fill={solid ? colour : next ? 'var(--purple)' : 'var(--ink)'}
        stroke={edge}
        strokeWidth={solid ? 2.5 : next ? 4 : 3.5}
      />
      {one && (
        <circle r={radius - (word ? 4.5 : 6)} fill="none" stroke={edge} strokeWidth={word ? 2 : 2.5} />
      )}
      {word && (twin ? write(-14, 8.5, 'note') : write(-12.5, 9.5, 'note'))}
      {middle && write(-10.5, 12, twin!)}
      {middle && write(0.5, 12, middle)}
      {twin && !middle && (word ? write(-3.5, 12, twin) : write(-8, 13, twin))}
      {middle
        ? write(20.5, 25, number)
        : twin
        ? write(word ? 20.5 : 17, 32, number)
        : write(word ? (one ? 17 : 18) : one ? 11.5 : 14, word ? (one ? 37 : 41) : one ? 33 : 40, number)}
    </>
  );
});

/** A dead note: a touch, with no pitch. */
export const DeadDot = memo(function DeadDot({ mode }: { mode: DotMode }) {
  const now = mode === 'now';
  const next = mode === 'next';
  return (
    <>
      <circle
        r={17}
        fill={now ? 'var(--cream)' : next ? 'var(--purple)' : 'var(--ink)'}
        stroke={now ? 'var(--ink)' : 'var(--cream)'}
        strokeWidth={next ? 4 : 3}
        strokeDasharray={mode === 'wait' ? '6 5' : undefined}
      />
      <path d="M-6-6L6 6M6-6L-6 6" stroke={now ? 'var(--green)' : 'var(--cream)'} strokeWidth="5" strokeLinecap="round" />
    </>
  );
});

interface BigDotProps {
  label: string;
  mode: DotMode;
  /** Moves it clear of the tile's label. */
  shift?: [number, number];
  /** Extra room above, for a longer label. */
  room?: number;
  /** Tucks it into the bottom right, clear of the label in a short tile. */
  corner?: boolean;
}

/** A note that fills its tile. */
export const BigDot = ({ label, mode, shift = [0, 0], room = 0, corner = false }: BigDotProps) => (
  <svg
    className="fill"
    viewBox={corner ? '-33 -58 66 90' : `${-34 - shift[0]} ${-32 - shift[1] - room} 68 ${64 + room}`}
    preserveAspectRatio={corner ? 'xMaxYMax' : undefined}
    role="img"
    aria-label={`note ${label}`}
  >
    <Dot label={label} mode={mode} word />
  </svg>
);

/** A chord number. Always square and always with the word "chord". */
export const Chord = ({ number }: { number: string }) => (
  <svg className="fill" viewBox="-34 -33 68 66" role="img" aria-label={`${number} chord`}>
    <text x="1" y="15" className="dot-text" fontSize="54" fill="currentColor">
      {number}
    </text>
    <text y="29.5" className="dot-text" fontSize="13.5" fill="currentColor">
      chord
    </text>
  </svg>
);

export const inWords = (p: Position) =>
  p.finger === 'open'
    ? `${p.label}, open ${p.string} string, no finger`
    : `${p.label}, ${p.string} string, fret ${p.fret}, ${p.finger} finger`;

interface NeckProps {
  box: BoxId;
  /**
   * "rest" shows only the note the shape sits on. "all" lights every note, and "arrive" does it one by
   * one from the lowest. "play" lights `now` and `next`.
   */
  show: 'rest' | 'all' | 'arrive' | 'play';
  /** Places in the shape, for "play". */
  now?: number | null;
  next?: number | null;
}

/** One shape on the fretboard, from the position table. */
export function Neck({ box, show, now = null, next = null }: NeckProps) {
  const notes = positions(curriculum, box);
  const { sitsOn } = getShape(curriculum, box);
  return (
    <Fretboard
      name={boxName(curriculum, box)}
      notes={notes}
      fingerAt={(fret) => notes.find((n) => n.fret === fret)?.finger}
      only={sitsOn}
      show={show}
      now={now}
      next={next}
    />
  );
}

interface FretboardProps {
  name: string;
  notes: readonly Position[];
  /** The finger to name over a fret. */
  fingerAt(fret: number): Position['finger'] | undefined;
  /** The one note that shows for "rest". */
  only?: string;
  show: NeckProps['show'];
  /** Places in `notes`. */
  now: number | null;
  next: number | null;
  /** The note now is a dead one. */
  dead?: boolean;
}

/** The fretboard, drawn to fill its space. Low frets left, E string at the bottom. */
export function Fretboard(props: FretboardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="neck" ref={ref}>
      {size && size.w > 0 && size.h > 0 && <Drawing {...props} {...size} />}
    </div>
  );
}

function Drawing({ name, notes, fingerAt, only, show, now, next, dead = false, w, h }: FretboardProps & { w: number; h: number }) {
  const frets = notes.map((n) => n.fret);
  const low = Math.min(...frets);
  const high = Math.max(...frets, low + 3);
  const count = high - low + 1;
  const open = low === 0;
  const left = 26;
  const foot = 26;
  const top = show === 'rest' ? 6 : Math.min(42, h * 0.15);
  const column = (w - left - 9) / count;
  const row = (h - foot - top) / 4;
  const x = (fret: number) => left + (fret - low + 0.5) * column;
  const y = (string: number) => top + row * (3.5 - string);
  const scale = Math.min(row / 60, column / 66);
  const visible = notes.map((n, place) => ({ ...n, place })).filter((n) => show !== 'rest' || n.label === only);
  // The note playing now is drawn last, on top.
  visible.sort((a, b) => Number(a.place === now) - Number(b.place === now));
  const shown = show === 'rest' ? visible : notes;

  const tabWidth = Math.min(78, column - 6);
  const tabHeight = top - 7;
  const corner = tabHeight * 0.48;
  const tabText = Math.min(19, tabHeight * 0.62, column * 0.26);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${name}. ${shown.map(inWords).join('. ')}.`}>
      {Array.from({ length: count + 1 }, (_, i) => i)
        .slice(open ? 1 : 0)
        .map((i) => {
          const nut = open && i === 1;
          return (
            <path
              key={i}
              d={`M${left + i * column} ${top}V${h - foot}`}
              stroke={nut ? 'var(--sand)' : 'var(--fret)'}
              strokeWidth={nut ? 9 : 3}
            />
          );
        })}
      {curriculum.strings.map(({ name }, s) => (
        <g key={name}>
          <path d={`M${left} ${y(s)}H${w}`} stroke="var(--sand)" strokeWidth={[6, 4.6, 3.4, 2.4][s]} />
          <text x="12" y={y(s) + 6} className="neck-text">
            {name}
          </text>
        </g>
      ))}
      {Array.from({ length: count }, (_, i) => low + i).map((fret) => {
        const finger = fingerAt(fret);
        const lit = show === 'all' || show === 'arrive' || (now !== null && notes[now]?.fret === fret);
        const l = x(fret) - tabWidth / 2;
        const r = x(fret) + tabWidth / 2;
        const b = 3 + tabHeight;
        return (
          <g key={fret}>
            {show !== 'rest' && finger && finger !== 'open' && (
              <>
                <path
                  d={`M${l} 3H${r}V${b - corner}Q${r} ${b} ${r - corner} ${b}H${l + corner}Q${l} ${b} ${l} ${b - corner}Z`}
                  fill={lit ? 'var(--lilac)' : 'var(--ink)'}
                  stroke="var(--lilac)"
                  strokeWidth="2"
                />
                <text
                  x={x(fret)}
                  y={3 + tabHeight / 2 + tabText * 0.32}
                  className="neck-text finger"
                  style={{ fontSize: tabText, color: lit ? 'var(--ink)' : 'var(--lilac)' }}
                >
                  {finger}
                </text>
              </>
            )}
            <text x={x(fret)} y={h - 8} className="neck-text">
              {fret === 0 ? 'open' : count > 5 ? fret : `fret ${fret}`}
            </text>
          </g>
        );
      })}
      {visible.map(({ place, label, fret, stringIndex }) => {
        const current = place === now;
        const mode = show !== 'play' || current ? 'now' : place === next ? 'next' : 'wait';
        return (
          <g
            key={`${stringIndex}-${fret}`}
            transform={`translate(${x(fret)} ${y(stringIndex)}) scale(${scale * (current ? 1.24 : 1)})`}
          >
            {show === 'arrive' && <Dot label={label} mode="wait" />}
            <g className={show === 'arrive' ? 'arrive' : undefined} style={{ '--place': place } as CSSProperties}>
              {current && dead ? <DeadDot mode="now" /> : <Dot label={label} mode={mode} />}
            </g>
          </g>
        );
      })}
    </svg>
  );
}
