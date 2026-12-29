/** The drawn parts of the look: wordmark, icon, pluck and small signs. Paths are from docs/design/v1-mockup.html. */

function pluckPath(): string {
  const width = 240;
  const steps = 60;
  const top: string[] = [];
  const bottom: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = (10 + u * (width - 20)).toFixed(1);
    const y = 26 - Math.sin(u * Math.PI * 5) * 17 * (1 - u) ** 1.1;
    const thick = 7 * Math.min(1, 0.35 + u * 12) * (1 - u * 0.8);
    top.push(`${x} ${(y - thick).toFixed(1)}`);
    bottom.unshift(`${x} ${(y + thick).toFixed(1)}`);
  }
  return `M${[...top, ...bottom].join('L')}Z`;
}
const PLUCK = pluckPath();

/** A plucked string that settles. At most one on a screen. */
export const Pluck = () => (
  <svg className="pluck" viewBox="0 0 240 52" aria-hidden="true">
    <path fill="currentColor" stroke="currentColor" strokeWidth="7" strokeLinejoin="round" d={PLUCK} />
  </svg>
);

export function Wordmark({ on }: { on: 'green' | 'cream' }) {
  const ink = on === 'green' ? 'var(--cream)' : 'var(--green)';
  const hole = on === 'green' ? 'var(--green)' : 'var(--cream)';
  const stroke = (d: string, width: number) => (
    <path d={d} fill="none" stroke={ink} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
  );
  return (
    <svg className="wordmark" viewBox="0 0 544 176" role="img" aria-label="lowdown">
      {stroke('M24 26Q19 62 25 104', 35)}
      <path d="M50 78C49 50 66 38 88 40S124 58 122 84 106 122 84 121 51 106 50 78z" fill={ink} />
      {stroke('M141 58Q143 88 153 104Q165 92 170 66Q176 94 188 103Q199 88 201 56', 27)}
      <g transform="translate(9 0)">
        <path d="M210 112C209 86 224 74 246 75S282 92 281 118 264 155 243 155 211 140 210 112z" fill={ink} />
        {stroke('M267 38Q271 84 266 138', 32)}
        <path d="M290 114C291 86 308 74 329 77S364 98 361 122 344 159 322 157 289 142 290 114z" fill={ink} />
        {stroke('M378 93Q380 124 389 140Q400 128 405 103Q411 130 421 138', 26)}
        {stroke('M421 138Q432 122 434 92', 26)}
        <g transform="translate(9 0)">{stroke('M462 98Q466 122 461 142M463 116Q474 92 490 97Q506 102 502 142', 28)}</g>
        <ellipse cx="243" cy="116" rx="10" ry="12" fill={hole} transform="rotate(-10 243 116)" />
        <ellipse cx="326" cy="118" rx="11" ry="12" fill={hole} transform="rotate(14 326 118)" />
      </g>
      <ellipse cx="86" cy="81" rx="12" ry="14" fill="var(--orange)" transform="rotate(12 86 81)" />
      <svg x="20" y="130" width="172" height="38" viewBox="0 0 240 52">
        <path fill="var(--pluck)" stroke="var(--pluck)" strokeWidth="7" strokeLinejoin="round" d={PLUCK} />
      </svg>
    </svg>
  );
}

export const AppIcon = () => <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" className="app-icon" />;

const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const PlaySign = () => (
  <svg width="30" height="34" viewBox="0 0 30 34" aria-hidden="true">
    <path d="M4 5v24q0 4 4 2l18-11q4-3 0-6L8 3Q4 1 4 5z" fill="var(--ink)" />
  </svg>
);
export const PauseSign = () => (
  <svg width="28" height="32" viewBox="0 0 28 32" aria-hidden="true">
    <path d="M6 4v24M22 4v24" stroke="var(--green)" strokeWidth="9" strokeLinecap="round" />
  </svg>
);
export const BackSign = () => (
  <svg width="14" height="22" viewBox="0 0 14 22" aria-hidden="true">
    <path d="M11 3L3 11l8 8" stroke="var(--green)" strokeWidth="4.5" {...line} />
  </svg>
);
export const ShareSign = () => (
  <svg viewBox="0 0 44 44" aria-hidden="true">
    <rect width="44" height="44" rx="14" fill="var(--purple)" />
    <path d="M17 19h-3v15h16V19h-3M22 27V9m-6 6 6-6 6 6" stroke="var(--cream)" strokeWidth="3" {...line} />
  </svg>
);
export const AddSign = () => (
  <svg viewBox="0 0 44 44" aria-hidden="true">
    <rect width="44" height="44" rx="14" fill="var(--green)" />
    <path d="M22 13v18M13 22h18" stroke="var(--cream)" strokeWidth="4" strokeLinecap="round" />
  </svg>
);
export const CleanSign = () => (
  <svg viewBox="0 0 58 58" aria-hidden="true">
    <path d="M9 31l13 13L49 15" stroke="var(--cream)" strokeWidth="12" {...line} />
  </svg>
);
export const NearlySign = () => (
  <svg viewBox="0 0 58 58" aria-hidden="true">
    <path d="M7 33q11-20 22-5t22-5" stroke="var(--cream)" strokeWidth="12" {...line} />
  </svg>
);
export const NotYetSign = () => (
  <svg viewBox="0 0 58 58" aria-hidden="true">
    <circle cx="29" cy="29" r="20" fill="none" stroke="var(--ink)" strokeWidth="11" />
  </svg>
);

/** The tick for a mastered box, the same everywhere. `on` is the tile behind it. */
export const Tick = ({ on = 'dark' }: { on?: 'dark' | 'light' }) => (
  <svg className="tick" viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="20" r="19" fill={on === 'dark' ? 'var(--cream)' : 'var(--green)'} />
    <path
      d="M11.5 20.5l6 6.5L29 14"
      stroke={on === 'dark' ? 'var(--green)' : 'var(--cream)'}
      strokeWidth="5.5"
      {...line}
    />
  </svg>
);
export const Peg = () => (
  <svg viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="20" r="6" fill="var(--ink)" stroke="var(--peg)" strokeWidth="2.5" />
  </svg>
);
const RING = ['M23.6 4.4A16 16 0 0 1 35.3 24.7', 'M31.7 30.9A16 16 0 0 1 8.3 30.9', 'M4.7 24.7A16 16 0 0 1 16.4 4.4'];
/** One part for each exercise, filled when passed. */
export const Ring = ({ passed }: { passed: readonly boolean[] }) => (
  <svg viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="20" r="20" fill="var(--ink)" />
    {RING.map((d, i) => (
      <path
        key={d}
        d={d}
        fill="none"
        stroke={passed[i] ? 'var(--cream)' : 'var(--fret)'}
        strokeWidth={passed[i] ? 8 : 3.5}
      />
    ))}
    <circle cx="20" cy="20" r="5" fill="var(--cream)" />
  </svg>
);
