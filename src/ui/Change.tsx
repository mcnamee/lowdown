import { curriculum } from '../data/curriculum.ts';
import type { KeyId, ShapeId } from '../data/types.ts';
import { otherShapes, todaysPractice } from '../progress/practice.ts';
import { localDate, type Progress } from '../progress/types.ts';
import { BackSign } from './art.tsx';
import { ShapeRow } from './parts.tsx';

/** Both open over Today. One tap picks, and goes back. */

const BackToToday = ({ onBack }: { onBack(): void }) => (
  <button className="btn2 back" onClick={onBack}>
    <BackSign />
    Today
  </button>
);

export function ChangeKey({ progress, onPick, onBack }: { progress: Progress; onPick(key: KeyId): void; onBack(): void }) {
  const { key } = todaysPractice(curriculum, progress, localDate());
  return (
    <main className="screen light">
      <BackToToday onBack={onBack} />
      <header className="heading">
        <h1 className="d h1">Change key</h1>
        <p className="p">For today. Every part follows.</p>
      </header>
      <section className="big-keys">
        {curriculum.keys.map(({ id, name }) => {
          const [letter, flat] = name.split(' ');
          return (
            <button key={id} aria-pressed={id === key} onClick={() => onPick(id)}>
              <b className="d">
                {letter}
                {flat && <small> {flat}</small>}
              </b>
              <span>{id === key ? 'Today' : progress.filledKeys.includes(id) ? 'Filled' : '\u00a0'}</span>
            </button>
          );
        })}
      </section>
    </main>
  );
}

interface ChangeShapeProps {
  progress: Progress;
  onPick(shape: ShapeId): void;
  onBack(): void;
}

export function ChangeShape({ progress, onPick, onBack }: ChangeShapeProps) {
  const today = todaysPractice(curriculum, progress, localDate());
  return (
    <main className="screen light">
      <BackToToday onBack={onBack} />
      <header className="heading">
        <h1 className="d h1">Change shape</h1>
        <p className="p">Pick any one. The others keep what you've done.</p>
      </header>
      <section className="tile green list big">
        {otherShapes(curriculum).map((shape) => (
          <ShapeRow key={shape} p={progress} shape={shape} onNow={shape === today.shape} onPick={() => onPick(shape)} />
        ))}
      </section>
      <p className="p">The Major scale is in every practice.</p>
    </main>
  );
}
