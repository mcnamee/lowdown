import type { CSSProperties } from 'react';
import { curriculum } from '../data/curriculum.ts';
import type { KeyId } from '../data/types.ts';
import { keyWithId } from '../music/neck.ts';

interface KeyRingProps {
  filled: readonly KeyId[];
  /** Today's key, with a purple edge and its name in the middle. */
  today?: KeyId;
  /** Draws itself round once. */
  draws?: boolean;
}

/** The 12 keys, F at the top, in the same order as Change key. A picture, not buttons. */
export function KeyRing({ filled, today, draws = false }: KeyRingProps) {
  const { keys } = curriculum;
  const names = keys.filter(({ id }) => filled.includes(id)).map(({ name }) => name);
  const count = `${names.length} of ${keys.length} keys filled`;
  return (
    <svg
      className={`key-ring ${draws ? 'draws' : ''}`}
      viewBox="0 0 342 342"
      role="img"
      aria-label={names.length > 0 ? `${count}: ${names.join(', ')}.` : `${count}.`}
    >
      <circle cx="171" cy="171" r="136" fill="none" stroke="var(--peg)" strokeWidth="7" />
      {keys.map(({ id, name }, i) => {
        const angle = (i / keys.length) * 2 * Math.PI;
        const on = filled.includes(id);
        const colour = on ? 'var(--cream)' : 'var(--green)';
        const [letter, flat] = name.split(' ');
        const at = `translate(${171 + 136 * Math.sin(angle)} ${171 - 136 * Math.cos(angle)})`;
        return (
          <g key={id} transform={at}>
            <g className="ring-key" style={{ '--place': i } as CSSProperties}>
              {id === today && <circle r="33.5" fill="var(--purple)" />}
              <circle
                r={id === today ? 28 : 29}
                fill={on ? 'var(--green)' : 'var(--sand)'}
                stroke="var(--green)"
                strokeWidth={on ? 0 : 3}
              />
              <text y={flat ? 2 : 10} className="dot-text" fontSize={flat ? 22 : 28} fill={colour}>
                {letter}
              </text>
              {flat && (
                <text y="18" className="ring-text" fontSize="16" fill={colour}>
                  {flat}
                </text>
              )}
            </g>
          </g>
        );
      })}
      <text x="171" y="167" className="dot-text" fontSize="56" fill="var(--green)">
        {names.length}
      </text>
      <text x="171" y="195" className="ring-text" fontSize="20" fill="var(--ink)">
        of {keys.length} keys
      </text>
      {today && (
        <text x="171" y="223" className="ring-text" fontSize="17" fill="var(--ink)">
          Today: {keyWithId(curriculum, today).name}
        </text>
      )}
    </svg>
  );
}
