import { curriculum } from '../data/curriculum.ts';
import { getShape } from '../music/neck.ts';
import { masteredShapes } from '../progress/summary.ts';
import type { Progress } from '../progress/types.ts';
import { Pluck, Tick } from './art.tsx';
import { KeyRing } from './KeyRing.tsx';
import { Neck } from './Neck.tsx';
import { Glyph } from './parts.tsx';
import { NextTile, SavedButtons } from './Result.tsx';
import type { Session, SessionControls } from './useSession.ts';

/** In place of Saved, for the two biggest moments: a shape mastered, and the last key filled. */
export function Won({ session, controls, progress: p }: { session: Session; controls: SessionControls; progress: Progress }) {
  const { headline, won, wonLine, next, nextGo, lickNext } = session.summary!;
  const { box } = session.go;
  const justWon = getShape(curriculum, box);
  const yours = masteredShapes(curriculum, p);
  const count = `${yours.length} of ${curriculum.shapes.length} shapes are yours`;
  // The name has a line to itself.
  const [name, rest] = headline.startsWith(justWon.name) ? [justWon.name, headline.slice(justWon.name.length)] : [headline];
  return (
    <main className="screen green saved won">
      <header>
        <h1 className="d">
          {name}
          {rest && <br />}
          {rest?.trim()}
        </h1>
        <div>
          <p>{wonLine}</p>
          {won === 'shape' && <Pluck />}
        </div>
      </header>
      {won === 'allKeys' ? (
        <section className="tile sand ring-tile">
          <KeyRing filled={p.filledKeys} draws />
        </section>
      ) : (
        <>
          <Neck box={box} show="arrive" />
          <section className="six-shapes" role="img" aria-label={`${count}.`}>
            {curriculum.shapes.map(({ id }) => (
              <span key={id} className={id === justWon.id ? 'new' : ''}>
                <Glyph shape={id} />
                {yours.includes(id) ? <Tick /> : <u />}
              </span>
            ))}
            <p>{count}.</p>
          </section>
        </>
      )}
      <NextTile next={next} showing />
      <div className="grow" />
      <SavedButtons controls={controls} more={nextGo !== null || lickNext} />
    </main>
  );
}
