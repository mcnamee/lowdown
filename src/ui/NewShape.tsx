import { curriculum } from '../data/curriculum.ts';
import type { BoxId } from '../data/types.ts';
import { getKey, getShape, shapeWithId } from '../music/neck.ts';
import { Top } from './HowThisWorks.tsx';
import { Neck } from './Neck.tsx';
import { Glyph, keep } from './parts.tsx';
import { useSettled } from './useSettled.ts';

interface SitsOnTheSixProps {
  box: BoxId;
  /** Before the first go in one of these shapes. Not from a button, or for a shape that is already the player's. */
  first?: boolean;
  done: string;
  onBack(): void;
  onDone(): void;
}

/** What it means for a shape to sit on the 6. Nothing starts until the button is tapped. */
export function SitsOnTheSix({ box, first = false, done, onBack, onDone }: SitsOnTheSixProps) {
  const settled = useSettled();
  const { name, line } = getShape(curriculum, box);
  const { title, words } = curriculum.sitsOnTheSix;
  const key = getKey(curriculum, box).name;
  return (
    <main className="screen dark new-shape" onClickCapture={settled}>
      <Top title={first ? 'New shape' : ''} onBack={onBack} />
      <header>
        <h1 className="d">{name}</h1>
        <p className="p">{line}</p>
      </header>
      <Neck box={box} show="all" />
      <section className="tile cream-tile">
        <h2 className="d">{title}</h2>
        {words.map((sentence) => (
          <p key={sentence}>{keep(sentence.replaceAll('{key}', key))}</p>
        ))}
      </section>
      <button className="btn orange" onClick={onDone}>
        {done}
      </button>
    </main>
  );
}

/** Once, for a player with results from version one: on the first open after the update, or after restoring them. */
export function WhatsChanged({ restored, onDone }: { restored: boolean; onDone(): void }) {
  const settled = useSettled();
  return (
    <main className="screen light" onClickCapture={settled}>
      <header className="heading">
        <h1 className="d h1">What's changed</h1>
        <p className="p">Shapes now count once, not once per key, and have clearer names.</p>
      </header>
      <section className="tile green list big">
        {curriculum.oldNames.map(({ shape, was }) => (
          <div key={shape} className="shape-row">
            <Glyph shape={shape} />
            <span>
              <small>{was} is now</small>
              <b className="d">{shapeWithId(curriculum, shape).name}</b>
            </span>
          </div>
        ))}
      </section>
      <p className="p">{curriculum.howThisWorks.day}</p>
      <p className="p">{restored ? 'Your progress is back.' : "Everything you've earned came with you."}</p>
      <div className="grow" />
      <button className="btn orange" onClick={onDone}>
        Got it
      </button>
    </main>
  );
}
