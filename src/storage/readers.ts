import type { BoxId, ExerciseId } from '../data/types.ts';
import type { LocalDate, Result } from '../progress/types.ts';

/** Small checks for saved data. Each returns the value if it is right, and throws UnreadableError if not. */

export class UnreadableError extends Error {
  readonly reason: 'invalid' | 'newer';
  constructor(reason: 'invalid' | 'newer', detail: string) {
    super(detail);
    this.name = 'UnreadableError';
    this.reason = reason;
  }
}

export function fail(what: string): never {
  throw new UnreadableError('invalid', `Bad ${what}`);
}

export function object(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(what);
  return value as Record<string, unknown>;
}

export const list = (value: unknown, what: string): unknown[] => (Array.isArray(value) ? value : fail(what));

export const whole = (value: unknown, what: string, min = 0, max = Number.MAX_SAFE_INTEGER): number =>
  Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max ? (value as number) : fail(what);

export const bool = (value: unknown, what: string): boolean => (typeof value === 'boolean' ? value : fail(what));

export const text = (value: unknown, what: string): string => (typeof value === 'string' && value ? value : fail(what));

export const oneOf = <T extends string>(options: readonly T[], value: unknown, what: string): T =>
  options.includes(value as T) ? (value as T) : fail(what);

// Wider than the app's own limits, so changing those never makes old data unreadable.
export const tempo = (value: unknown): number => whole(value, 'tempo', 1, 400);

export function date(value: unknown): LocalDate {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('date');
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value) ? value : fail('date');
}

export const orNull = <T>(value: unknown, read: (value: unknown) => T): T | null => (value === null ? null : read(value));

const EXERCISES: readonly ExerciseId[] = ['anyStart', 'anyOrder', 'inASong'];
const RESULTS: readonly Result[] = ['clean', 'nearly', 'notYet'];
export const exerciseId = (value: unknown) => oneOf(EXERCISES, value, 'exercise');
export const result = (value: unknown) => oneOf(RESULTS, value, 'result');

/** The form alone. What the app can open is checked against the curriculum. */
export const boxId = (value: unknown): BoxId =>
  typeof value === 'string' && /^[A-Za-z]+:[A-Za-z]+$/.test(value) ? (value as BoxId) : fail('box');

/** An object used as a list of things by name. */
export const record = <T>(value: unknown, what: string, read: (value: unknown) => T): Record<string, T> =>
  Object.fromEntries(Object.entries(object(value, what)).map(([id, item]) => [id, read(item)]));
