import { useCallback, useEffect, useRef, useState } from 'react';
import { explain } from '../progress/rules.ts';
import { noProgress, type Progress } from '../progress/types.ts';
import { isNewerError, UnreadableError } from '../storage/schema.ts';
import { loadProgress, replaceProgress, setAsideAndStartFresh, updateProgress } from '../storage/store.ts';

export type Change = (progress: Progress) => Progress;

export interface ProgressStore {
  progress: Progress;
  /**
   * "newer" is a record from a newer version of the app: this page is old, and can save nothing until
   * the player closes lowdown and opens it again.
   */
  status: 'loading' | 'ready' | 'unreadable' | 'newer';
  /** A backup was put in place since the app opened. */
  restored: boolean;
  reload(): Promise<void>;
  /** For choices that can be made again. Shows at once and saves in the background. */
  change(change: Change): Progress;
  /** For results. Resolves only when the phone has saved it, and throws if it could not. */
  save(change: Change): Promise<Progress>;
  restore(progress: Progress): Promise<void>;
}

export function useProgress(): ProgressStore {
  const [progress, setProgress] = useState(noProgress);
  const [status, setStatus] = useState<ProgressStore['status']>('loading');
  const [restored, setRestored] = useState(false);
  // The newest progress, for two changes in the same tap.
  const latest = useRef(progress);
  const show = useCallback((next: Progress) => {
    latest.current = next;
    setProgress(next);
    return next;
  }, []);

  /** Passes on a failed write, after noting if it was refused because this page is old. */
  const failed = useCallback((error: unknown): never => {
    if (isNewerError(error)) setStatus('newer');
    throw error;
  }, []);

  const reload = useCallback(async () => {
    try {
      show(await loadProgress());
      setStatus('ready');
    } catch (error) {
      setStatus(isNewerError(error) ? 'newer' : 'unreadable');
    }
  }, [show]);
  useEffect(() => void reload(), [reload]);

  const change = useCallback(
    (change: Change) => {
      updateProgress(change)
        .catch(failed)
        .catch(() => {});
      return show(change(latest.current));
    },
    [show, failed],
  );

  const save = useCallback(
    async (change: Change) => {
      const next = await updateProgress(change)
        .catch(async (error) => {
          if (!(error instanceof UnreadableError) || isNewerError(error)) throw error;
          // The player started anyway. Keep the damaged data to one side, and save from here on.
          await setAsideAndStartFresh();
          return updateProgress(() => change(latest.current));
        })
        .catch(failed);
      setStatus('ready');
      return show(next);
    },
    [show, failed],
  );

  const restore = useCallback(
    async (progress: Progress) => {
      // Reading How this works belongs to the player, not the file, so an old backup can't bring it back.
      show(await replaceProgress(explain(progress, ...latest.current.explained)).catch(failed));
      setStatus('ready');
      setRestored(true);
    },
    [show, failed],
  );

  return { progress, status, restored, reload, change, save, restore };
}
