import { readFileSync } from 'node:fs';

/** For tests: the curriculum documents, so the app's data can be compared with their tables. */
export const v1 = readFileSync(new URL('../../docs/curriculum/v1.md', import.meta.url), 'utf8');
export const v2 = readFileSync(new URL('../../docs/curriculum/v2.md', import.meta.url), 'utf8');

export const licksDoc = readFileSync(new URL('../../docs/curriculum/licks.md', import.meta.url), 'utf8');

/** The names v1.md uses, and the ones the app uses now. */
export const NEW_NAMES: Record<string, string> = {
  Home: 'Major scale',
  Basement: 'Minor scale',
  'Next Door': 'Major from the 2',
};

/** The part of a document between two pieces of text. Both must be there, in that order. */
export function between(doc: string, from: string, to: string): string {
  const start = doc.indexOf(from);
  const end = doc.indexOf(to, start + from.length);
  if (start < 0 || end < 0) throw new Error(`Not in the document: ${start < 0 ? from : to}`);
  return doc.slice(start, end);
}

/** The rows of the first table after `from`, as cells. Leaves out the heading. */
export function tableAfter(doc: string, from: string): string[][] {
  const start = doc.indexOf(from);
  if (start < 0) throw new Error(`Not in the document: ${from}`);
  const lines = doc.slice(start).split('\n');
  const first = lines.findIndex((line) => line.startsWith('|'));
  const rows = lines.slice(first);
  const last = rows.findIndex((line) => !line.startsWith('|'));
  return rows.slice(2, last < 0 ? undefined : last).map((row) =>
    row
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim()),
  );
}
