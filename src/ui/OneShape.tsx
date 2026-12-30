import { useState } from 'react';
import { curriculum } from '../data/curriculum.ts';
import type { BoxId, ExerciseId, KeyId, ShapeId } from '../data/types.ts';
import { boxOf, getBox, keyWithId, shapeWithId, sitsOnTheSix } from '../music/neck.ts';
import { keyFor, todaysPractice } from '../progress/practice.ts';
import { cleanKeys, isMastered, isShowing, setShowing } from '../progress/rules.ts';
import { howFar } from '../progress/today.ts';
import { localDate, type Progress } from '../progress/types.ts';
import { BackSign, Tick } from './art.tsx';
import { Neck } from './Neck.tsx';
import { keep, KeyMarks, OnTheSix } from './parts.tsx';
import type { ProgressStore } from './useProgress.ts';

function bestOf(p: Progress, shape: ShapeId, exercise: ExerciseId, target: number): string {
  const saved = p.shapes[shape]?.exercises[exercise];
  if (!saved) return 'Not played yet';
  if (!saved.bestClean) return 'No clean go yet';
  return saved.bestClean < target ? `${saved.bestClean} of ${target} BPM` : `Best ${saved.bestClean} BPM`;
}

interface OneShapeProps {
  store: ProgressStore;
  shape: ShapeId;
  /** The key on the neck, or null for today's. */
  chosenKey: KeyId | null;
  onKey(key: KeyId): void;
  onBack(): void;
  onSix(box: BoxId): void;
  onPractise(key: KeyId): void;
}

export function OneShape({ store, shape, chosenKey, onKey, onBack, onSix, onPractise }: OneShapeProps) {
  const { progress: p, change } = store;
  // Worked out once, so the neck doesn't jump if the day changes while it is open.
  const [today] = useState(() => keyFor(curriculum, p, todaysPractice(curriculum, p, localDate()), shape));
  const key = chosenKey ?? today;
  const box = boxOf(shape, key);
  const details = shapeWithId(curriculum, shape);
  const mastered = isMastered(curriculum, p, shape);
  const showing = isShowing(curriculum, p, shape);
  const openStrings = getBox(curriculum, box).openStringBox;

  const step = (by: number) => {
    const { keys } = curriculum;
    const at = keys.findIndex(({ id }) => id === key);
    onKey(keys[(at + by + keys.length) % keys.length]!.id);
  };

  return (
    <main className="screen light one-shape">
      <header className="shape-top">
        <button className="btn2 back" onClick={onBack}>
          <BackSign />
          Progress
        </button>
        <b>
          {mastered ? 'Yours' : howFar(curriculum, p, shape)}
          {mastered && <Tick on="light" />}
        </b>
      </header>
      <header className="heading">
        <h1 className="d h1">{details.name}</h1>
        <p className="p">{details.line}</p>
      </header>
      <Neck box={box} show="all" />
      <div className="stepper">
        <button className="btn2 green" aria-label="One key lower" onClick={() => step(-1)}>
          <BackSign />
        </button>
        <div>
          <b className="d" aria-live="polite">
            {keep(`Key of ${keyWithId(curriculum, key).name}`)}
          </b>
          <small>{openStrings ? 'Open strings here' : key === today ? "Today's key" : '\u00a0'}</small>
          {sitsOnTheSix(details) && <OnTheSix onOpen={() => onSix(box)} />}
        </div>
        <button className="btn2 green flip" aria-label="One key higher" onClick={() => step(1)}>
          <BackSign />
        </button>
      </div>
      <section className="tile sand exercises">
        {curriculum.exercises.map(({ id, name, targetTempo }) => (
          <div key={id}>
            <p>
              <b className="d">{name}</b>
              {bestOf(p, shape, id, targetTempo)}
            </p>
            <KeyMarks
              keys={cleanKeys(p, shape, id).map((clean) => clean.key)}
              all={mastered}
            />
          </div>
        ))}
      </section>
      <p className="p">
        {mastered
          ? 'Yours, in every key. It stays that way.'
          : 'Play each one Clean in three keys, on three days. Then the shape is yours in all 12.'}
      </p>
      <div className="showing" role="group" aria-label="Shape">
        <b aria-hidden="true">Shape</b>
        {[false, true].map((on) => (
          <button
            key={String(on)}
            aria-pressed={showing === on}
            onClick={() => change((p) => setShowing(curriculum, p, shape, on))}
          >
            {on ? 'Showing' : 'Hidden'}
          </button>
        ))}
      </div>
      <p className="small">
        {showing ? "Showing doesn't count towards mastered." : 'Best is your fastest Clean go.'}
      </p>
      <footer className="foot">
        <button className="btn orange" onClick={() => onPractise(key)}>
          Practise this one
        </button>
      </footer>
    </main>
  );
}
