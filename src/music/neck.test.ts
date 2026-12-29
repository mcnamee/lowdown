import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import { boxIdOf, boxName, getBox, getKey, positions, whereTheOneSits } from './neck.ts';

const doc = readFileSync(new URL('../../docs/curriculum/v1.md', import.meta.url), 'utf8');
const section = (from: string, to: string) => doc.slice(doc.indexOf(from), doc.indexOf(to));
const cells = (line: string) => line.split('|').slice(1, -1).map((s) => s.trim());

const tableRows = section('## 3. Every position', '## 4.')
  .split('\n')
  .map(cells)
  .filter((r) => r.length === 6 && /^\d+$/.test(r[4]!));

const FROM_THE_ONE: Record<string, number[]> = {
  home: [0, 2, 4, 5, 7, 9, 11, 12],
  basement: [-3, -1, 0, 2, 4, 5, 7, 9],
  nextDoor: [-10, -8, -7, -5, -3, -1, 0, 2],
};

describe('positions', () => {
  it('match every row of the curriculum table, in both directions', () => {
    const ours = c.boxes.flatMap((box) =>
      positions(c, boxIdOf(box)).map((p) =>
        [boxName(c, boxIdOf(box)), p.label, p.string, p.fret, p.finger].join(' | '),
      ),
    );
    const theirs = tableRows.map(([shape, key, ...rest]) => [`${shape} in ${key}`, ...rest].join(' | '));
    expect(theirs).toHaveLength(288);
    expect(ours.sort()).toEqual(theirs.sort());
  });

  it.each(c.boxes.map(boxIdOf))('%s has the right pitches for its key and fits the neck', (id) => {
    const all = positions(c, id);
    const one = all.find((p) => p.label === '1')!;
    expect(one.pitch % 12).toBe(getKey(c, id).pitchClass);
    expect(all.map((p) => p.pitch - one.pitch)).toEqual(FROM_THE_ONE[getBox(c, id).shape]);
    for (const p of all) {
      const open = { E: 0, A: 5, D: 10, G: 15 }[p.string];
      expect(p.pitch).toBe(open + p.fret);
      expect(p.fret).toBeGreaterThanOrEqual(0);
      expect(p.fret).toBeLessThanOrEqual(12);
      expect(p.finger === 'open').toBe(p.fret === 0);
    }
    expect(new Set(all.map((p) => `${p.string}${p.fret}`)).size).toBe(8);
  });

  it('uses one finger per fret, so the finger tabs are always right', () => {
    for (const box of c.boxes) {
      const byFret = new Map<number, string>();
      for (const p of positions(c, boxIdOf(box))) {
        expect(byFret.get(p.fret) ?? p.finger).toBe(p.finger);
        byFret.set(p.fret, p.finger);
      }
    }
  });

  it('refuses a shape that falls off the neck', () => {
    const at = (string: 'E' | 'G', fret: number) => ({
      ...c,
      boxes: [{ shape: 'home', key: 'F', one: { string, fret } }],
    });
    expect(() => positions(at('E', 0), 'home:F')).toThrow('off the neck');
    expect(() => positions(at('G', 5), 'home:F')).toThrow('off the neck');
    expect(() => positions(at('E', 19), 'home:F')).toThrow('off the neck');
  });

  it('says where the 1 sits', () => {
    expect(whereTheOneSits(c, 'home:G')).toBe('1 at E string, fret 3, middle finger');
    expect(whereTheOneSits(c, 'nextDoor:D')).toBe('1 at open D string, no finger');
    expect(whereTheOneSits(c, 'home:E')).toBe('1 at open E string, no finger');
  });
});

describe('the curriculum data', () => {
  it('has all 36 boxes, each once in the practice order, in the documented order', () => {
    const boxes = c.boxes.map(boxIdOf);
    expect(new Set(boxes).size).toBe(36);
    expect([...c.practiceOrder].sort()).toEqual([...boxes].sort());
    const rows = section('### Which box', '### The 10 minutes')
      .split('\n')
      .map(cells)
      .filter((r) => r.length === 3 && /^\d+$/.test(r[0]!));
    expect(c.practiceOrder.map((b) => boxName(c, b))).toEqual(rows.map(([, shape, key]) => `${shape} in ${key}`));
  });

  it('marks exactly the six open-string boxes', () => {
    const marked = c.boxes.filter((b) => b.openStringBox).map(boxIdOf);
    const withOpen = c.boxes.map(boxIdOf).filter((b) => positions(c, b).some((p) => p.finger === 'open'));
    expect(marked.sort()).toEqual(withOpen.sort());
    expect(marked).toHaveLength(6);
  });
});
