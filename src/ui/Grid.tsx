import { useState } from 'react';
import { curriculum } from '../data/curriculum.ts';
import type { BoxId } from '../data/types.ts';
import { boxName, getExercise, whereTheOneSits } from '../music/neck.ts';
import { boxesWith } from '../progress/practice.ts';
import { boxStatus, cleanDays, isMastered, isPassed, passedCount } from '../progress/rules.ts';
import type { Progress } from '../progress/types.ts';
import { BackSign, Peg, Ring, Tick } from './art.tsx';
import { Neck } from './Neck.tsx';
import { Days, keep, Nav, type Tab } from './parts.tsx';
import { useBackup } from './useBackup.tsx';
import type { ProgressStore } from './useProgress.ts';

const KEYS_PER_NECK = 6;

function Cell({ p, box, first, onOpen }: { p: Progress; box: BoxId; first: boolean; onOpen(box: BoxId): void }) {
  const status = boxStatus(curriculum, p, box);
  const ring = status === 'workingOn' || first;
  const words = ring
    ? `working on it, ${passedCount(curriculum, p, box)} of ${curriculum.exercises.length} passed`
    : status === 'mastered'
      ? 'mastered'
      : 'not started';
  return (
    <button aria-label={`${boxName(curriculum, box)}, ${words}`} onClick={() => onOpen(box)}>
      {ring ? (
        <Ring passed={curriculum.exercises.map((e) => isPassed(curriculum, p, box, e.id))} />
      ) : status === 'mastered' ? (
        <Tick />
      ) : (
        <Peg />
      )}
    </button>
  );
}

export function Grid({ store, onOpen, onTab }: { store: ProgressStore; onOpen(box: BoxId): void; onTab(tab: Tab): void }) {
  const { progress: p, status } = store;
  const backup = useBackup(store);
  const total = curriculum.boxes.length;
  const mastered = boxesWith(curriculum, p, 'mastered').length;
  const working = boxesWith(curriculum, p, 'workingOn').length;
  const firstBox = mastered + working === 0 ? curriculum.practiceOrder[0]! : null;
  const summary = firstBox
    ? `${total} boxes. Start with ${boxName(curriculum, firstBox)}.`
    : [mastered && `${mastered} mastered.`, working && `${working} on the go.`].filter(Boolean).join(' ');
  const necks = [];
  for (let i = 0; i < curriculum.keys.length; i += KEYS_PER_NECK) necks.push(curriculum.keys.slice(i, i + KEYS_PER_NECK));

  return (
    <main className="screen light grid">
      <header className="heading">
        <h1 className={`d h1 ${mastered === total ? 'long' : ''}`}>{mastered === total ? 'The whole neck. All yours.' : 'Fill the neck'}</h1>
        <p className="p">{status === 'unreadable' ? "Your results didn't load." : keep(summary)}</p>
      </header>
      {necks.map((keys, i) => (
        <section key={i} className={`progress-neck ${i === 0 ? 'nut' : ''}`}>
          <i />
          {keys.map((key) => (
            <b key={key.id} aria-hidden="true">
              {key.name}
            </b>
          ))}
          {curriculum.shapes.map((shape) => (
            <div key={shape.id} className="string">
              <em aria-hidden="true">{shape.name}</em>
              {keys.map((key) => {
                const box: BoxId = `${shape.id}:${key.id}`;
                return <Cell key={box} p={p} box={box} first={box === firstBox} onOpen={onOpen} />;
              })}
            </div>
          ))}
        </section>
      ))}
      <div className="legend" aria-hidden="true" hidden={backup.busy}>
        <span>
          <Peg />
          Not started
        </span>
        <span>
          <Ring passed={[true, false, false]} />
          Working on it
        </span>
        <span>
          <Tick />
          Mastered
        </span>
      </div>
      <div className="grow" />
      {backup.panel}
      {!backup.asking && (
        <div className="pair">
          <button className="btn2 outline" onClick={backup.save} disabled={status !== 'ready'}>
            Save backup
          </button>
          <button className="btn2 outline" onClick={backup.choose}>
            Restore
          </button>
        </div>
      )}
      <Nav on="grid" onTab={onTab} />
    </main>
  );
}

interface OneBoxProps {
  store: ProgressStore;
  box: BoxId;
  onBack(): void;
  onPractise(): void;
}

export function OneBox({ store, box, onBack, onPractise }: OneBoxProps) {
  const { progress: p } = store;
  const [looking, setLooking] = useState(false);
  const name = boxName(curriculum, box);
  const where = `${whereTheOneSits(curriculum, box)}.`;

  if (looking)
    return (
      <main className="screen light look">
        <h1 className="d h1">{keep(name)}</h1>
        <p className="p">{where}</p>
        <Neck box={box} show="all" />
        <button className="btn green" onClick={() => setLooking(false)}>
          Close
        </button>
      </main>
    );

  return (
    <main className="screen light one-box">
      <button className="btn2 back" onClick={onBack}>
        <BackSign />
        Grid
      </button>
      <header className="heading">
        <h1 className="d h1">{keep(name)}</h1>
        <p className="p">{where}</p>
      </header>
      {curriculum.exercises.map(({ id }) => {
        const { name, targetTempo } = getExercise(curriculum, id);
        const saved = p.boxes[box]?.exercises[id];
        const best = saved?.bestClean;
        const passed = isPassed(curriculum, p, box, id);
        const days = cleanDays(p, box, id);
        return (
          <section key={id} className={`tile exercise ${passed ? 'green' : 'sand'}`}>
            <h2 className="d">{name}</h2>
            <Days done={days} of={curriculum.cleanDaysToPass} />
            <p>
              {best
                ? `Best clean ${best}${best < targetTempo ? ` of ${targetTempo}` : ''} BPM`
                : saved
                  ? 'No clean go yet'
                  : 'Not played yet'}
            </p>
            <p>{passed ? 'Passed' : `${days} of ${curriculum.cleanDaysToPass} days`}</p>
          </section>
        );
      })}
      <p className="p">
        {isMastered(curriculum, p, box)
          ? 'Mastered. It stays that way.'
          : 'A clean day is a Clean go at target, shape hidden. Two each and this box is mastered.'}
      </p>
      <button className="btn2 outline" onClick={() => setLooking(true)}>
        Look at the shape
      </button>
      <footer className="foot">
        <button className="btn orange" onClick={onPractise}>
          Practise this one
        </button>
      </footer>
    </main>
  );
}
