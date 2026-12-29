import type { Curriculum } from '../data/types.ts';
import { boxIdOf } from '../music/neck.ts';
import { localDate, type Progress } from '../progress/types.ts';
import { readSaved, toSaved, UnreadableError } from './schema.ts';

export function makeBackup(progress: Progress, now = new Date()): File {
  const text = JSON.stringify({ app: 'lowdown', savedAt: now.toISOString(), ...toSaved(progress) }, null, 2);
  return new File([text], `lowdown-backup-${localDate(now)}.json`, { type: 'application/json' });
}

export interface Backup {
  savedAt: Date;
  progress: Progress;
}

/** Checks a whole backup file. Throws UnreadableError if anything is wrong. Changes nothing itself. */
export function readBackup(c: Curriculum, text: string): Backup {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    throw new UnreadableError('invalid', 'Not a JSON file');
  }
  const { app, savedAt } = (file ?? {}) as { app?: unknown; savedAt?: unknown };
  const at = new Date(typeof savedAt === 'string' ? savedAt : NaN);
  if (app !== 'lowdown' || Number.isNaN(at.getTime())) throw new UnreadableError('invalid', 'Not a lowdown backup');
  const progress = readSaved(file);
  const known = new Set<string>(c.boxes.map(boxIdOf));
  const used = [...Object.keys(progress.boxes), progress.practice?.box, progress.last?.go.box];
  if (used.some((box) => box !== undefined && !known.has(box))) throw new UnreadableError('invalid', 'Unknown box');
  return { savedAt: at, progress };
}

/** Opens the share sheet, or downloads the file where there isn't one. Call straight from a tap. */
export async function shareBackup(file: File): Promise<'saved' | 'cancelled'> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'saved';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      throw error;
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return 'saved';
}
