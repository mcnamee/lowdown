import { useEffect, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { Beat, pauseWhenHidden, type BeatPosition, type BeatState } from '../audio/beat.ts';

/** One beat for the whole app, so one tap unlocks sound for every go that follows. */
export const beat = new Beat();
pauseWhenHidden(beat);

export const useBeatState = (): BeatState => useSyncExternalStore(beat.subscribe, beat.getState);

/** The beat's position, drawn in the same frame the audio clock reaches it. */
export function useBeatPosition(): BeatPosition | null {
  const [position, setPosition] = useState(() => beat.position());
  useEffect(() => {
    let frame = 0;
    let shown = beat.position();
    const changed = () => {
      const now = beat.position();
      if (now?.slot === shown?.slot && now?.phase === shown?.phase && now?.from === shown?.from) return false;
      shown = now;
      return true;
    };
    const look = () => {
      if (changed()) flushSync(() => setPosition(shown));
      frame = requestAnimationFrame(look);
    };
    frame = requestAnimationFrame(look);
    // Starting, pausing and carrying on move it too. Waiting for the next frame would flash the old place.
    const stop = beat.subscribe(() => {
      if (changed()) setPosition(shown);
    });
    return () => {
      stop();
      cancelAnimationFrame(frame);
    };
  }, []);
  return position;
}
