import { useEffect, useRef, type MouseEvent } from 'react';

const SETTLE_MS = 600;

/**
 * Put this on a screen as onClickCapture. It ignores taps until the screen has been up for a
 * moment, so a second stab at Pause can't press whatever has just appeared under the finger.
 */
export function useSettled(): (event: MouseEvent) => void {
  const settled = useRef(false);
  useEffect(() => {
    const timer = setTimeout(() => (settled.current = true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, []);
  return (event) => {
    if (!settled.current) event.stopPropagation();
  };
}
