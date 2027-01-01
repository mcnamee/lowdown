import { licks as allLicks } from '../data/licks.ts';
import type { Curriculum } from '../data/types.ts';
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
  checkNames(c, progress);
  return { savedAt: at, progress };
}

/** Every shape, key and lick must be one the app can open. */
function checkNames(c: Curriculum, p: Progress): void {
  const known = (all: readonly { id: string }[], used: (string | null | undefined)[]) =>
    used.every((id) => id == null || all.some((one) => one.id === id));
  const { practice, run, last, licks } = p;
  const shapes = Object.values(p.shapes);
  const goBox = last?.go.box.split(':');
  const shapesUsed = [
    ...Object.keys(p.shapes),
    p.chosenShape,
    ...p.waitingShapes,
    run?.shape,
    last?.before.run?.shape,
    goBox?.[0],
    ...[practice, last?.before.practice].flatMap((one) => [one?.shape, ...(one?.goes ?? []).map((go) => go.shape)]),
  ];
  const keysUsed = [
    ...p.filledKeys,
    ...shapes.flatMap((shape) => Object.keys(shape.keys)),
    ...shapes.flatMap((shape) => Object.values(shape.exercises).flatMap((e) => e.cleanKeys.map((clean) => clean.key))),
    ...[practice, last?.before.practice].flatMap((one) => [one?.key, ...(one?.goes ?? []).map((go) => go.key)]),
    goBox?.[1],
    ...[...Object.values(licks.each), licks.last?.go, licks.last?.before.lick].map((lick) => lick?.key),
  ];
  const licksUsed = [
    ...Object.keys(licks.each),
    ...licks.waiting,
    licks.chosen,
    licks.today?.lick,
    licks.last?.go.lick,
    licks.last?.before.today?.lick,
  ];
  const barsFit = Object.entries(licks.each).every(([id, { step, bars }]) => {
    const count = allLicks.find((lick) => lick.id === id)?.bars.length ?? 0;
    return [step, ...bars].every((bar) => typeof bar !== 'number' || bar < count);
  });
  if (!known(c.shapes, shapesUsed) || !known(c.keys, keysUsed) || !known(allLicks, licksUsed) || !barsFit)
    throw new UnreadableError('invalid', 'Unknown shape, key or lick');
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
