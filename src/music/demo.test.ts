import { describe, expect, it } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import type { BoxId, ExerciseId } from '../data/types.ts';
import { NEW_NAMES, tableAfter, v1, v2 } from './docs.testing.ts';
import { buildDemo, buildGo, momentAt, type Go } from './go.ts';
import { boxIdOf, getBox, getShape, positions } from './neck.ts';
import { seededRandom } from './random.ts';

const section = v1.slice(v1.indexOf('\n## 7. How this works'));
const demos = v2.slice(v2.indexOf('**Demos.**'));
const boxes = c.boxes.map(boxIdOf);

/** A go written the way the curriculum writes one: a slot is a note, "-" if it rings on, "." if silent. */
const write = (go: Go): string[] => {
  const labels = getShape(c, go.box).notes.map((n) => n.label);
  const slots = Array.from({ length: go.slots }, (_, slot) => {
    const { playing } = momentAt(go, slot);
    return playing ? (playing.slot === slot ? labels[playing.place]! : '-') : '.';
  });
  return Array.from({ length: Math.ceil(go.slots / 8) }, (_, bar) => slots.slice(bar * 8, bar * 8 + 8).join(' '));
};
const newName = (name: string) => NEW_NAMES[name] ?? name.split(',')[0]!;
const byShape = (rows: string[][]) => Object.fromEntries(rows.map(([name, ...bars]) => [newName(name!), bars]));
/** Every bar of the Any start demo. v2.md writes "2, 3, 4", v1.md "2 3 4". */
const anyStart = byShape([...tableAfter(section, '**Any start demo:**'), ...tableAfter(demos, 'Any start, one run')].map((row) => row.map((cell, i) => (i ? cell.replaceAll(',', '') : cell))));
const anyOrder: Record<string, string> = {
  'Major scale': '1, 5, 3, 7',
  'Major from the 2': '1, 5, 3, 7',
  ...Object.fromEntries(tableAfter(demos, 'Any order, four calls') as [string, string][]),
};
const shapeName = (box: BoxId) => getShape(c, box).name;
const nextCalls = (go: Go) => go.cues.map((cue) => momentAt(go, cue.slot).next?.slot ?? null);

describe.each(boxes)('the demo in %s', (box) => {
  it('any start is the table: one full run, then the next start', () => {
    const go = buildDemo(c, box, 'anyStart', 'A');
    expect(write(go)).toEqual(anyStart[shapeName(box)]);
    expect(go.cues.map((cue) => cue.slot)).toEqual([0, 16]);
    expect(nextCalls(go)).toEqual([16, null]);
  });
  it('any order is the table: four calls, twice each', () => {
    const go = buildDemo(c, box, 'anyOrder', 'A');
    const calls = anyOrder[shapeName(box)]!.split(', ');
    // It stops on the last note, so the silence after it is never reached.
    expect(write(go).join(' ')).toBe(calls.map((call) => `${call} - ${call} .`).join(' ').replace(/ \.$/, ''));
    expect(go.cues.map((cue) => cue.slot)).toEqual([0, 4, 8, 12]);
    expect(nextCalls(go)).toEqual([4, 8, 12, null]);
  });
  it.each(['A', 'B', 'C'])('in a song, pattern %s, is the same as the start of a real go', (pattern) => {
    const demo = buildDemo(c, box, 'inASong', pattern);
    const real = buildGo(c, { box, exercise: 'inASong', tempo: 70, pattern }, seededRandom(1));
    expect(demo.notes).toEqual(real.notes.slice(0, 17));
    expect(demo.cues).toEqual([...real.cues.slice(0, 2), { ...real.cues[2], walk: undefined }]);
    expect(demo.slots).toBe(17);
  });
  it('plays the numbers it shows, at the right pitch', () => {
    const steps: Record<string, number> = { 1: 0, 2: 2, 'flat 3': 3, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 8: 12 };
    const { pitchClass } = c.keys.find((k) => k.id === getBox(c, box).key)!;
    for (const { id } of c.exercises)
      for (const { place } of buildDemo(c, box, id, 'B').notes) {
        const { label, pitch } = positions(c, box)[place]!;
        expect((pitch - pitchClass + 24) % 12).toBe((steps[label] ?? steps[label.split(' ')[1]!]!) % 12);
      }
  });
});

describe('the in a song demo', () => {
  it.each(['Home', 'Next Door'])('for %s is still the table for pattern A', (old) => {
    const [, ...bars] = tableAfter(section, '**In a song demo:**').find(([name]) => name === old)!;
    const box = boxes.find((id) => shapeName(id) === NEW_NAMES[old])!;
    expect(write(buildDemo(c, box, 'inASong', 'A'))).toEqual(bars);
  });
  it('for the Minor scale is the example in the curriculum', () => {
    expect(demos).toContain('low 6 six times, 2, 3, then 4 six times, 3, 2, then the 1.');
    const six = (n: string) => Array<string>(6).fill(n).join(' ');
    expect(write(buildDemo(c, 'minor:A', 'inASong', 'A'))).toEqual([`${six('low 6')} 2 3`, `${six('4')} 3 2`, '1']);
  });
});

describe('every demo', () => {
  it.each<ExerciseId>(['anyStart', 'anyOrder', 'inASong'])('%s is about ten seconds at 50 BPM and ends on a note', (exercise) => {
    const go = buildDemo(c, 'major:G', exercise, 'A');
    expect(go.tempo).toBe(50);
    expect((go.slots * 30) / 50).toBeGreaterThanOrEqual(9);
    expect((go.slots * 30) / 50).toBeLessThan(11);
    expect(momentAt(go, go.slots - 1).playing).not.toBeNull();
  });
  it('uses words that match the curriculum', () => {
    const words = section.replace(/^> ?/gm, '');
    expect(words).toContain(c.howThisWorks.app);
    for (const { name, steps } of c.exercises)
      expect(words).toContain(`**${name}**\n\n${steps.map((step, i) => `${i + 1}. ${step}`).join('\n')}`);
  });
});
