import { useEffect, useRef, useState, type ReactNode } from 'react';
import { curriculum } from '../data/curriculum.ts';
import { makeBackup, readBackup, shareBackup, type Backup } from '../storage/backup.ts';
import type { ProgressStore } from './useProgress.ts';

const dateText = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });

/** Saving and restoring a backup, with the messages and questions that go with it. */
export function useBackup(store: ProgressStore): {
  save(): void;
  choose(): void;
  /** Always render this. It holds the file picker. */
  panel: ReactNode;
  /** A restore is waiting for a yes or no. */
  asking: boolean;
  /** There is a question or a message to make room for. */
  busy: boolean;
} {
  const picker = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const [backup, setBackup] = useState<Backup | null>(null);

  const shown = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Braces matter: newer browsers return a promise here, and React would call it as a clean-up.
    shown.current?.scrollIntoView({ block: 'nearest' });
  }, [message, backup]);

  const save = () => {
    setMessage('');
    shareBackup(makeBackup(store.progress)).then(
      (outcome) => outcome === 'saved' && setMessage('Backup saved.'),
      () => setMessage("That didn't save. Try again."),
    );
  };

  const open = async (file: File) => {
    try {
      setBackup(readBackup(curriculum, await file.text()));
    } catch {
      setMessage("That isn't a lowdown backup. Nothing changed.");
    }
  };

  const replace = async () => {
    try {
      await store.restore(backup!.progress);
      setMessage('Your progress is back.');
    } catch {
      setMessage("That didn't save. Your phone may be full.");
    }
    setBackup(null);
  };

  const panel = (
    <>
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void open(file);
        }}
      />
      {backup ? (
        <div ref={shown} className="tile sand ask" role="alertdialog" aria-label="Restore a backup">
          <p className="p">Replace what's on this phone with the backup from {dateText.format(backup.savedAt)}?</p>
          <div className="pair wide-second">
            <button className="btn2 solid" onClick={() => void replace()}>
              Replace
            </button>
            <button className="btn2 outline" onClick={() => setBackup(null)}>
              Keep what's here
            </button>
          </div>
        </div>
      ) : (
        message && (
          <div ref={shown} className="p note" role="status">
            {message}
          </div>
        )
      )}
    </>
  );

  return {
    save,
    choose: () => {
      setMessage('');
      picker.current?.click();
    },
    panel,
    asking: backup !== null,
    busy: backup !== null || message !== '',
  };
}
