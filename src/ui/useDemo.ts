import { useCallback, useEffect, useState } from 'react';
import type { Go } from '../music/go.ts';

const LEAD_MS = 600;

/**
 * Runs a demo by the screen's own clock, once. It is silent, so there is no beat to follow. Gives the
 * slot to show, or -1 while it waits to start.
 */
export function useDemo(go: Go, on: boolean): { slot: number; again(): void } {
  const [slot, setSlot] = useState(-1);
  const [plays, setPlays] = useState(1);
  useEffect(() => {
    setSlot(-1);
    if (!on || plays === 0) return;
    let frame = 0;
    const began = performance.now() + LEAD_MS;
    const look = () => {
      const now = Math.max(-1, Math.floor((performance.now() - began) / (30_000 / go.tempo)));
      setSlot(Math.min(now, go.slots - 1));
      if (now < go.slots - 1) frame = requestAnimationFrame(look);
    };
    frame = requestAnimationFrame(look);
    // Leaving the app stops it. It goes back to the start and waits for Watch again.
    const onHide = () => document.visibilityState === 'hidden' && setPlays(0);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [go, on, plays]);
  return { slot, again: useCallback(() => setPlays((n) => n + 1), []) };
}
