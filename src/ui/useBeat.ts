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
    const look = () => {
      const now = beat.position();
      if (now?.slot !== shown?.slot || now?.phase !== shown?.phase || now?.from !== shown?.from) {
        shown = now;
        flushSync(() => setPosition(now));
      }
      frame = requestAnimationFrame(look);
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, []);
  return position;
}
