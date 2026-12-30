import { describe, expect, it } from 'vitest';
import { curriculum as c } from '../data/curriculum.ts';
import type { BoxId } from '../data/types.ts';
import { NEW_NAMES, tableAfter, v1, v2 } from './docs.testing.ts';
import { buildGo, momentAt, upAndDown } from './go.ts';
import { boxIdOf, getShape, positions } from './neck.ts';
import { seededRandom } from './random.ts';

const ids = c.boxes.map(boxIdOf);
const label = (box: BoxId, place: number) => getShape(c, box).notes[place]!.label;

describe('any start', () => {
  it('goes up, down and back in 15 notes from every start', () => {
    for (let start = 0; start < 8; start++) {
      const places = upAndDown(start, 8);
      expect(places).toHaveLength(15);
      expect(places[0]).toBe(start);
      expect(places[14]).toBe(start);
      expect(places.every((p, i) => i === 0 || Math.abs(p - places[i - 1]!) === 1)).toBe(true);
      // The start is also met on the way past, so the ends are each touched once more at most.
      expect(places.slice(1, -1).filter((p) => p === 7)).toHaveLength(start === 7 ? 0 : 1);
      expect(places.slice(1, -1).filter((p) => p === 0)).toHaveLength(start === 0 ? 0 : 1);
    }
  });

  it('matches the worked example, the Major scale from note 5', () => {
    expect(upAndDown(4, 8).map((p) => label('major:G', p)).join(' ')).toBe('5 6 7 8 7 6 5 4 3 2 1 2 3 4 5');
  });

  it('uses each note as the start once, and is silent on the last &', () => {
    for (let seed = 0; seed < 300; seed++) {
      const go = buildGo(c, { box: ids[seed % 72]!, exercise: 'anyStart', tempo: 70 }, seededRandom(seed));
      expect(go.cues.map((cue) => cue.place).sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
      expect(go.cues.map((cue) => cue.slot)).toEqual([0, 16, 32, 48, 64, 80, 96, 112]);
      expect(go.notes).toHaveLength(120);
      for (const cue of go.cues) {
        expect(momentAt(go, cue.slot).playing?.place).toBe(cue.place);
        expect(momentAt(go, cue.slot + 14).playing?.place).toBe(cue.place);
        expect(momentAt(go, cue.slot + 15).playing).toBeNull();
      }
    }
  });
});

describe('any order', () => {
  it.each([50, 60, 70, 79, 80, 90, 140])('keeps every rule at %i BPM over 2,000 seeds', (tempo) => {
    let longest = 0;
    for (let seed = 0; seed < 2000; seed++) {
      const box = ids[seed % 72]!;
      const go = buildGo(c, { box, exercise: 'anyOrder', tempo }, seededRandom(seed * 7919 + tempo));
      const calls = go.cues.map((cue) => cue.place);
      const jumps = calls.slice(1).map((p, i) => p - calls[i]!);
      expect(calls).toHaveLength(32);
      // The note the shape sits on.
      expect(label(box, calls[0]!)).toBe(getShape(c, box).sitsOn);
      expect(jumps).not.toContain(0);
      if (tempo < 80) expect(Math.max(...jumps.map(Math.abs))).toBeLessThanOrEqual(4);
      longest = Math.max(longest, ...jumps.map(Math.abs));
      for (let p = 0; p < 8; p++) expect(calls.filter((x) => x === p).length).toBeGreaterThanOrEqual(2);
      expect(jumps.filter((j) => Math.abs(j) >= 3).length).toBeGreaterThanOrEqual(8);
      for (let i = 0; i + 2 < jumps.length; i++) {
        const three = jumps.slice(i, i + 3);
        expect(three.every((j) => j === 1) || three.every((j) => j === -1)).toBe(false);
      }
      for (let i = 0; i + 3 < calls.length; i++)
        expect(calls[i] === calls[i + 2] && calls[i + 1] === calls[i + 3]).toBe(false);
    }
    expect(longest).toBe(tempo < 80 ? 4 : 7);
  });

  it('plays each call long, short, gap, every two beats', () => {
    const go = buildGo(c, { box: 'major:G', exercise: 'anyOrder', tempo: 60 }, seededRandom(1));
    go.cues.forEach((cue, i) => {
      expect(cue.slot).toBe(i * 4);
      expect([0, 1, 2, 3].map((s) => momentAt(go, cue.slot + s).playing?.slot)).toEqual([
        cue.slot,
        cue.slot,
        cue.slot + 2,
        undefined,
      ]);
    });
  });

  it('differs from go to go', () => {
    const lists = Array.from({ length: 50 }, (_, seed) =>
      buildGo(c, { box: 'major:G', exercise: 'anyOrder', tempo: 60 }, seededRandom(seed)).cues.map((q) => q.place).join(),
    );
    expect(new Set(lists).size).toBe(50);
  });
});

describe('in a song', () => {
  it('matches the worked example, pattern A in the Major scale, key of G', () => {
    const go = buildGo(c, { box: 'major:G', exercise: 'inASong', tempo: 70, pattern: 'A' }, seededRandom(1));
    const at = positions(c, 'major:G').map((p) => p.string + p.fret);
    const bar = (n: number) => go.notes.slice(n * 8, n * 8 + 8).map((x) => at[x.place]);
    const six = (n: string) => Array<string>(6).fill(n);
    expect([bar(0), bar(1), bar(2), bar(3)]).toEqual([
      [...six('E3'), 'A2', 'A3'],
      [...six('A5'), 'D5', 'D4'],
      [...six('D2'), 'D2', 'A5'],
      [...six('A3'), 'A2', 'E5'],
    ]);
  });

  it.each(c.shapes)('$name has the patterns and walks in the curriculum', ({ name, patterns, chordRoots, notes }) => {
    const row = ({ id, chords, walks }: (typeof patterns)[number]) => [`${id}: ${chords.join(' ')}`, ...walks.map((w) => w.join(', '))];
    const oldName = Object.keys(NEW_NAMES).find((old) => NEW_NAMES[old] === name);
    // The Minor scale's patterns are new. The other two old shapes keep theirs.
    if (oldName && name !== 'Minor scale') {
      const rows = (id: string) => tableAfter(v1, `**Pattern ${id}`);
      for (const pattern of patterns) {
        const theirs = rows(pattern.id).find(([shape]) => shape === oldName)!.slice(1);
        expect(row(pattern).slice(1)).toEqual(theirs.map((cell) => cell.replace(' then ', ', ')));
      }
    } else expect(patterns.map(row)).toEqual(tableAfter(v2.slice(v2.indexOf('### In a song')), `**${name}**`));
    for (const { chords } of patterns)
      for (const chord of chords) expect(notes.some((n) => n.label === (chordRoots[chord] ?? chord))).toBe(true);
  });

  it('uses the right root for doubled numbers', () => {
    const root = (box: BoxId, chord: string) => {
      const pattern = getShape(c, box).patterns.find((p) => p.chords.includes(chord))!.id;
      const go = buildGo(c, { box, exercise: 'inASong', tempo: 70, pattern }, seededRandom(1));
      return label(box, go.cues.find((q) => q.chord === chord)!.place);
    };
    expect(root('major:A', '1')).toBe('1');
    expect(root('minor:A', '6')).toBe('low 6');
    expect(root('majorFromTwo:A', '2')).toBe('low 2');
    expect(root('pentatonic:A', '5')).toBe('high 5');
    expect(root('pentatonic:A', '6')).toBe('high 6');
    expect(root('blues:A', '6')).toBe('low 6');
    expect(root('minorFromThree:A', '3')).toBe('low 3');
  });

  it('plays four bars four times and steps every walk into the next root, in all 72 shapes and keys', () => {
    for (const box of ids) {
      const shape = getShape(c, box);
      const gappy = ['Major pentatonic', 'Blues scale'].includes(shape.name);
      expect(shape.patterns.map((p) => p.id)).toEqual(['A', 'B', 'C']);
      for (const { id, chords } of shape.patterns) {
        const go = buildGo(c, { box, exercise: 'inASong', tempo: 100, pattern: id }, seededRandom(1));
        const pitch = positions(c, box).map((p) => p.pitch);
        expect(go.cues.map((q) => q.chord)).toEqual([...chords, ...chords, ...chords, ...chords]);
        expect(go.notes).toHaveLength(128);
        go.cues.slice(0, -1).forEach((cue, i) => {
          const next = go.cues[i + 1]!;
          const [first, second] = cue.walk!;
          // Neighbours in the shape, ending next door to the new root. Three frets only where the shape skips a number.
          expect([Math.abs(first - second), Math.abs(second - next.place)]).toEqual([1, 1]);
          expect(Math.abs(pitch[second]! - pitch[next.place]!)).toBeLessThanOrEqual(gappy ? 3 : 2);
        });
      }
    }
  });
});

describe('the last bar of in a song', () => {
  it('is the root on all eight eighths, with no walk, in every box and pattern', () => {
    for (const box of ids)
      for (const { id } of getShape(c, box).patterns) {
        const go = buildGo(c, { box, exercise: 'inASong', tempo: 100, pattern: id }, seededRandom(1));
        const last = go.cues[15]!;
        expect(last.walk).toBeUndefined();
        expect(go.cues.slice(0, 15).every((cue) => cue.walk?.length === 2)).toBe(true);
        expect(go.notes.filter((n) => n.slot >= 120)).toEqual(
          Array.from({ length: 8 }, (_, i) => ({ slot: 120 + i, length: 1, place: last.place })),
        );
        expect(momentAt(go, 127).next).toBeNull();
      }
  });
});

it('comes back in on a start note after a pause, or at the bar in the other exercises', () => {
  const every = (exercise: 'anyStart' | 'anyOrder' | 'inASong') =>
    buildGo(c, { box: 'major:G', exercise, tempo: 100 }, seededRandom(1)).restartEvery;
  expect([every('anyStart'), every('anyOrder'), every('inASong')]).toEqual([16, 8, 8]);
});

it('every shape, key and exercise can be built: 216 combinations', () => {
  let built = 0;
  for (const box of ids)
    for (const e of c.exercises) {
      const go = buildGo(c, { box, exercise: e.id, tempo: e.startTempo }, seededRandom(built));
      expect(go.slots).toBe(128);
      expect(momentAt(go, 127).next).toBeNull();
      for (const bar of Object.values(go.drums)) expect(bar).toMatch(/^[x.]{8}$/);
      built++;
    }
  expect(built).toBe(216);
});
