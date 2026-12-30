import { curriculum } from '../data/curriculum.ts';
import type { KeyId, ShapeId } from '../data/types.ts';
import { keyWithId, shapeWithId } from '../music/neck.ts';
import { cleanKeys, isMastered } from '../progress/rules.ts';
import { howFar } from '../progress/today.ts';
import type { Progress } from '../progress/types.ts';
import { CleanSign, Tick } from './art.tsx';

const NAMES = curriculum.shapes.map((shape) => shape.name);

/** Stops a line breaking inside "key of G flat", or inside a shape's name. */
export const keep = (words: string): string =>
  NAMES.reduce((all, name) => all.replaceAll(name, name.replaceAll(' ', '\u00a0')), words)
    .replace(/ (?=flat\b)/g, '\u00a0')
    .replace(/\b([Kk])ey of /g, '$1ey\u00a0of\u00a0');

export type Tab = 'today' | 'progress';

/** The two bottom buttons. They stay put when a short screen scrolls. */
export const Nav = ({ on, onTab }: { on: Tab; onTab(tab: Tab): void }) => (
  <nav className="nav foot">
    <button aria-current={on === 'today' ? 'page' : undefined} onClick={() => onTab('today')}>
      Today
    </button>
    <button aria-current={on === 'progress' ? 'page' : undefined} onClick={() => onTab('progress')}>
      Progress
    </button>
  </nav>
);

const STRINGS = [43, 31, 19, 7];

/** A shape at a glance: its dots on four strings, the same everywhere. Without a shape, four chords for In a song. */
export function Glyph({ shape }: { shape: ShapeId | null }) {
  const notes = shape ? shapeWithId(curriculum, shape).notes : [];
  const frets = notes.map((note) => note.fret);
  const low = Math.min(...frets);
  const width = Math.max(...frets) - low;
  const bottom = Math.min(...notes.map((note) => note.string));
  const x = (fret: number) => 30 + (fret - low - width / 2) * Math.min(12, 44 / width);
  return (
    <svg className="glyph" viewBox="0 0 60 50" aria-hidden="true">
      <rect width="60" height="50" rx="11" fill="var(--ink)" />
      {shape ? (
        STRINGS.map((y) => <path key={y} d={`M3 ${y}H57`} stroke="var(--fret)" strokeWidth="1.6" />)
      ) : (
        <>
          {[21, 14, 21, 14].map((y, i) => (
            <rect key={i} x={6 + i * 12.6} y={y} width="10" height="10" rx="2.5" fill="var(--cream)" />
          ))}
          <path d="M7 40H53" stroke="var(--fret)" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
      {notes.map(({ label, string, fret }) => {
        const at = { cx: x(fret), cy: STRINGS[string - bottom]! };
        return label === '1' ? (
          <g key={label}>
            <circle {...at} r="6.2" fill="var(--orange)" />
            <circle {...at} r="3.6" fill="none" stroke="var(--ink)" strokeWidth="1.6" />
          </g>
        ) : (
          <circle key={label} {...at} r="4.6" fill="var(--cream)" />
        );
      })}
    </svg>
  );
}

const upToThree = Array.from({ length: curriculum.cleanKeysToFinish }, (_, i) => i);

/** Nine marks: three for each exercise. A tick once the shape is mastered. */
export function NineMarks({ p, shape, inLine = false }: { p: Progress; shape: ShapeId; inLine?: boolean }) {
  if (isMastered(curriculum, p, shape)) return <Tick />;
  return (
    <span className={`nine ${inLine ? 'in-line' : ''}`} aria-hidden="true">
      {curriculum.exercises.map(({ id }) => (
        <span key={id}>
          {upToThree.map((i) => (
            <i key={i} className={i < cleanKeys(p, shape, id).length ? 'on' : ''} />
          ))}
        </span>
      ))}
    </span>
  );
}

/** One mark for each clean key, with its name in it. `all` fills the rest, for a shape mastered in version one. */
export function KeyMarks({ keys, all = false }: { keys: readonly KeyId[]; all?: boolean }) {
  const names = keys.map((key) => keyWithId(curriculum, key).name);
  const count = `${all ? upToThree.length : keys.length} of ${upToThree.length} keys`;
  return (
    <span className="key-marks" role="img" aria-label={[count, names.join(', ')].filter(Boolean).join(': ')}>
      {upToThree.map((i) => (
        <i key={i} className={all || i < keys.length ? 'on' : ''}>
          {/* Counted before keys were kept, so there is no name to show. */}
          {names[i] ?? (all && <CleanSign />)}
        </i>
      ))}
    </span>
  );
}

/** A shape and how far it has come. The whole row is the button. */
export function ShapeRow({ p, shape, onNow, onPick }: { p: Progress; shape: ShapeId; onNow: boolean; onPick(): void }) {
  const { name } = shapeWithId(curriculum, shape);
  const state = howFar(curriculum, p, shape);
  // The long one doesn't fit in front of "On now".
  const short = onNow && isMastered(curriculum, p, shape) ? 'Yours' : state;
  return (
    <button
      className="shape-row"
      aria-label={`${name}, ${state.replace('.', '')}${onNow ? ', on now' : ''}`}
      onClick={onPick}
    >
      <Glyph shape={shape} />
      <span>
        <b className="d">{name}</b>
        <small>{onNow ? `${short}. On now.` : state}</small>
      </span>
      <NineMarks p={p} shape={shape} />
    </button>
  );
}

/** Opens the Sits on the 6 screen. Never on a screen with a beat. */
export const OnTheSix = ({ onOpen }: { onOpen(): void }) => (
  <button className="on-the-six" onClick={onOpen}>
    Sits on the 6<b aria-hidden="true">?</b>
  </button>
);
