import { describe, expect, it } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import { between, NEW_NAMES, tableAfter, v1, v2 } from './docs.testing.ts';
import { boxIdOf, boxName, boxOf, getBox, getKey, getShape, positions, rootLines, sitsOnTheSix, whereItSits } from './neck.ts';

const shapeCalled = (name: string) => c.shapes.find((s) => s.name === name)!;
const keyCalled = (name: string) => c.keys.find((k) => k.name === name)!;

/** Pitches counted from the 1, lowest note to highest. The first three are from v1.md, the rest from v2.md. */
const FROM_THE_ONE: Record<string, number[]> = {
  'Major scale': [0, 2, 4, 5, 7, 9, 11, 12],
  'Minor scale': [-3, -1, 0, 2, 4, 5, 7, 9],
  'Major from the 2': [-10, -8, -7, -5, -3, -1, 0, 2],
  ...Object.fromEntries(
    tableAfter(v2, '**To check by script:**').map(([name, answers]) => [name!, answers!.split(',').map(Number)]),
  ),
};
/** What each number is worth, whatever word goes with it. */
const WORTH: Record<string, number> = { 1: 0, 2: 2, 'flat 3': 3, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 8: 0 };

describe('positions', () => {
  it('has all six shapes in all 12 keys, each once', () => {
    expect(new Set(c.boxes.map(boxIdOf)).size).toBe(72);
    expect(c.boxes).toHaveLength(72);
    for (const shape of c.shapes) for (const key of c.keys) expect(getBox(c, boxOf(shape.id, key.id))).toBeDefined();
  });

  it('match every row of the first table, for the three shapes it covers', () => {
    const rows = between(v1, '## 3. Every position', '## 4.')
      .split('\n')
      .map((line) => line.split('|').slice(1, -1).map((s) => s.trim()))
      .filter((r) => r.length === 6 && /^\d+$/.test(r[4]!));
    const theirs = rows.map(([shape, key, ...rest]) => [NEW_NAMES[shape!], key, ...rest].join(' | '));
    const ours = c.boxes
      .filter((box) => Object.values(NEW_NAMES).includes(getShape(c, boxIdOf(box)).name))
      .flatMap((box) =>
        positions(c, boxIdOf(box)).map((p) =>
          [getShape(c, boxIdOf(box)).name, getKey(c, boxIdOf(box)).name, p.label, p.string, p.fret, p.finger].join(' | '),
        ),
      );
    expect(theirs).toHaveLength(288);
    expect(ours.sort()).toEqual(theirs.sort());
  });

  const added = ['Major pentatonic', 'Blues scale', 'Minor from the 3'];

  it.each(added)('match every cell of the table for %s', (name) => {
    const doc = v2.slice(v2.indexOf('### Every position'));
    const labels = between(doc, `**${name}**`, '\n|---').split('\n').at(-1)!.split('|').slice(2, -1).map((s) => s.trim());
    const rows = tableAfter(doc, `**${name}**`);
    const shape = shapeCalled(name);
    expect(shape.notes.map((n) => n.label)).toEqual(labels);
    expect(rows).toHaveLength(12);
    for (const [key, ...cells] of rows) {
      const ours = positions(c, boxOf(shape.id, keyCalled(key!).id)).map((p) => p.string + p.fret);
      expect(ours, `${name}, key of ${key}`).toEqual(cells);
    }
  });

  it.each(added)('uses the coordinates and fingers of the table for %s', (name) => {
    const rows = tableAfter(v2, `### ${name}\n`);
    expect(shapeCalled(name).notes.map((n) => [n.label, n.string, n.fret, n.finger])).toEqual(
      rows.map(([label, string, fret, finger]) => [label, Number(string), Number(fret), finger]),
    );
  });

  it.each(c.boxes.map(boxIdOf))('%s has the right pitches for its key, and a hand can reach it', (id) => {
    const all = positions(c, id);
    const one = all.find((p) => p.label === '1')!;
    expect(one.pitch % 12).toBe(getKey(c, id).pitchClass);
    expect(all.map((p) => p.pitch - one.pitch)).toEqual(FROM_THE_ONE[getShape(c, id).name]);
    for (const p of all) {
      const open = { E: 0, A: 5, D: 10, G: 15 }[p.string];
      expect(p.pitch).toBe(open + p.fret);
      expect(p.fret).toBeGreaterThanOrEqual(0);
      expect(p.fret).toBeLessThanOrEqual(14);
      expect(p.finger === 'open').toBe(p.fret === 0);
      // Every number means the same thing in every shape.
      const worth = WORTH[p.label] ?? WORTH[p.label.split(' ')[1]!];
      expect((p.pitch - one.pitch + 24) % 12).toBe(worth);
    }
    expect(all.map((p) => p.pitch)).toEqual(all.map((p) => p.pitch).sort((a, b) => a - b));
    expect(new Set(all.map((p) => `${p.string}${p.fret}`)).size).toBe(8);
    // The hand stays still, except for the 6 to 1 shift in Major from the 2, which is as it was in version one.
    const frets = all.filter((p) => p.fret > 0).map((p) => p.fret);
    expect(Math.max(...frets) - Math.min(...frets)).toBeLessThanOrEqual(getShape(c, id).name === 'Major from the 2' ? 4 : 3);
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

  it('uses the documented fingers where a new shape has open strings', () => {
    const fingers = (shape: string, key: string) =>
      Object.fromEntries(
        positions(c, boxOf(shapeCalled(shape).id, key))
          .filter((p) => p.fret > 0)
          .map((p) => [p.fret, p.finger]),
      );
    expect(fingers('Major pentatonic', 'Bb')).toEqual({ 1: 'index', 3: 'pinky' });
    expect(fingers('Blues scale', 'G')).toEqual({ 1: 'index', 2: 'middle', 3: 'pinky' });
    expect(fingers('Minor from the 3', 'C')).toEqual({ 1: 'index', 2: 'middle', 3: 'pinky' });
  });

  it('refuses a shape that falls off the neck', () => {
    const at = (string: 'E' | 'G', fret: number) => ({
      ...c,
      boxes: [{ shape: 'major', key: 'F', one: { string, fret } }],
    });
    expect(() => positions(at('E', 0), 'major:F')).toThrow('off the neck');
    expect(() => positions(at('G', 5), 'major:F')).toThrow('off the neck');
    expect(() => positions(at('E', 19), 'major:F')).toThrow('off the neck');
  });
});

describe('the note a shape sits on', () => {
  it('is the one in the curriculum', () => {
    const rows = tableAfter(v2, '**Shape names**');
    expect(rows.map(([name]) => name)).toEqual(c.shapes.map((s) => s.name));
    for (const [name, , lowest, sitsOn] of rows) {
      const shape = shapeCalled(name!);
      expect(shape.notes[0]!.label).toBe(lowest);
      expect(shape.sitsOn.split(' ').at(-1)).toBe(sitsOn);
      expect(sitsOnTheSix(shape)).toBe(sitsOn === '6');
    }
  });
  it.each([
    ['major:G', '1 at E string, fret 3, middle finger'],
    ['major:E', '1 at open E string, no finger'],
    ['majorFromTwo:D', '1 at open D string, no finger'],
    ['pentatonic:D', '1 at A string, fret 5, middle finger'],
    ['minor:D', 'Low 6 at A string, fret 2, index finger'],
    ['minor:G', 'Low 6 at open E string, no finger'],
    ['minor:C', 'Low 6 at open A string, no finger'],
    ['blues:D', 'Low 6 at E string, fret 7, index finger'],
    ['blues:G', 'Low 6 at open E string, no finger'],
    ['minorFromThree:D', '6 at A string, fret 2, index finger'],
    ['minorFromThree:C', '6 at open A string, no finger'],
  ] as const)('%s says "%s."', (box, words) => {
    expect(whereItSits(c, box)).toBe(words);
    if (!box.startsWith('major')) expect(v2).toContain(`"${words}."`);
  });
});

describe('the curriculum data', () => {
  it('names a shape and key the way a sentence needs', () => {
    expect(boxName(c, 'minor:Eb')).toBe('Minor scale, key of E flat');
  });

  it('marks exactly the open-string keys', () => {
    const marked = c.boxes.filter((b) => b.openStringBox).map(boxIdOf);
    const withOpen = c.boxes.map(boxIdOf).filter((b) => positions(c, b).some((p) => p.finger === 'open'));
    const listed = tableAfter(v2, '**Open-string keys**').flatMap(([shape, keys]) =>
      keys!.split(', ').map((key) => boxOf(shapeCalled(shape!).id, keyCalled(key).id)),
    );
    expect(marked.sort()).toEqual(withOpen.sort());
    expect(marked).toEqual(listed.sort());
  });

  it('says which root to play whenever a shape has two', () => {
    const table = tableAfter(v2, '**Which root to play**').map(([shape, pattern, line]) => [`${shape} ${pattern}`, line]);
    const said: string[][] = [];
    for (const { id, name, patterns, chordRoots, notes, sitsOn } of c.shapes)
      for (const { id: pattern, chords } of patterns) {
        const lines = rootLines(c, boxOf(id, 'D'), pattern);
        for (const chord of new Set(chords)) {
          // "high 5" is a 5. "flat 3" is not a 3.
          const choices = notes.filter(({ label }) => label.replace(/^(low|high) /, '') === chord);
          const root = chordRoots[chord] ?? chord;
          const line = `${chord} chord: play the ${root}.`;
          // Get set already points to the note the shape sits on.
          expect(lines.includes(line), `${name} ${pattern}, ${chord} chord`).toBe(choices.length > 1 && root !== sitsOn);
        }
        if (lines.length) said.push([`${name} ${pattern}`, `"${lines.join(' ')}"`]);
      }
    expect(said).toEqual(table);
  });

  it('has the documented order of keys, and moves a new shape off open strings', () => {
    const listed = /in this order: ([^.]+)\./.exec(v2.slice(v2.indexOf("### Today's key")))![1]!.split(', ');
    expect(c.keyOrder.map((id) => c.keys.find((k) => k.id === id)!.name)).toEqual(listed);
    expect([...c.keyOrder].sort()).toEqual(c.keys.map((k) => k.id).sort());
    for (const { shape, key } of c.boxes.filter((b) => b.openStringBox)) {
      const moved = c.keyOrder[(c.keyOrder.indexOf(key) + c.openStringShift) % 12]!;
      expect(getBox(c, boxOf(shape, moved)).openStringBox).toBeUndefined();
    }
  });

  it('uses the words of the curriculum', () => {
    for (const [name, line] of tableAfter(v2, '### The shapes, one line each')) expect(`"${shapeCalled(name!).line}"`).toBe(line);
    const [app, title, first, second] = [c.howThisWorks.day, `**${c.sitsOnTheSix.title}**`, ...c.sitsOnTheSix.words];
    for (const words of [app, title, first, second!.replaceAll('{key}', 'G')]) expect(v2).toContain(`> ${words}\n`);
  });
});
