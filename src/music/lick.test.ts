import { describe, expect, it } from 'vitest';
import { HIGHEST, LOWEST } from '../audio/kit.ts';
import { curriculum as c } from '../data/curriculum.ts';
import { licks } from '../data/licks.ts';
import type { Lick } from '../data/types.ts';
import { between, licksDoc, tableAfter } from './docs.testing.ts';
import { fingerOver, LICK_SLOTS_PER_BAR, lickLine, lickPositions, type LickPosition } from './lick.ts';

const COUNTS = ['1', '2', '3', '4'].flatMap((n) => [n, `e of ${n}`, `& of ${n}`, `a of ${n}`]);
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
const unquoted = (words: string) => words.replace(/^"|"$/g, '');

/** From the document: pitch of each label, in frets from the 1. */
const pitches = (() => {
  const lines = licksDoc.slice(licksDoc.indexOf('### Pitch of each note')).split('\n').filter((l) => l.startsWith('|'));
  const cells = (i: number) => lines[i]!.split('|').slice(1, -1).map((cell) => cell.trim());
  const frets = cells(2);
  return Object.fromEntries(cells(0).map((label, i) => [label, Number(frets[i])]));
})();

describe('the licks match the document', () => {
  it('has all ten, in learning order', () => {
    const rows = tableAfter(licksDoc, '**Learning order, easiest first**');
    expect(licks.map((l) => [l.name, `${l.bars.length}`, `${l.startTempo}`, `${l.targetTempo}`])).toEqual(
      rows.map((r) => [r[1], r[3], r[4], r[5]]),
    );
  });

  it.each(licks)('$name', (lick) => {
    const number = licks.indexOf(lick) + 1;
    const part = between(licksDoc, `### Lick ${number}: ${lick.name}\n`, number < licks.length ? `### Lick ${number + 1}:` : '## 3.');
    expect(part).toContain(`start ${lick.startTempo}, target ${lick.targetTempo}. **Swing:** ${lick.swing}. **Late:** ${lick.late}.`);
    expect(part).toContain(`"${lick.why}"`);
    expect(part.includes('Sits on the 6.')).toBe(lick.sitsOnTheSix ?? false);
    const named = (heading: string) => unquoted(tableAfter(licksDoc, heading).find((r) => r[0] === lick.name)![1]!);
    expect(lick.feel).toBe(named('### Each lick, on its own screen'));
    expect(lick.tip).toBe(named('### One tip for each lick'));

    expect(
      lick.bars.flatMap(({ notes }, i) =>
        notes.map((n) => [`${i + 1}`, COUNTS[n.slot], `${n.slot}`, `${n.length}`, n.label, signed(n.string), signed(n.fret), n.finger, n.play]),
      ),
    ).toEqual(tableAfter(part, '| Bar | Count |'));
    expect(
      lick.bars.map(({ chords, drums: d }, i) => [
        `${i + 1}`,
        chords.map(({ slot, chord }, at) => `${chord} chord${at ? ` from slot ${slot}` : ''}`).join(', then '),
        ...[d.kick, d.snare, d.ghost, d.closed, d.open].map((row) => `\`${row}\``),
      ]),
    ).toEqual(tableAfter(part, '| Bar | Chord |'));
  });

  it('has each 1 in the right place', () => {
    const rows = tableAfter(licksDoc, '### Where the 1 sits');
    expect(rows).toHaveLength(12);
    for (const [name, ...places] of rows) {
      const key = c.keys.find((k) => k.name === name)!.id;
      expect(licks.map(({ ones }) => `${ones[key]!.string}${ones[key]!.fret}`)).toEqual(places);
    }
  });
});

describe('every lick in all 12 keys', () => {
  const all = licks.flatMap((lick) => c.keys.map((key) => ({ name: `${lick.name}, key of ${key.name}`, lick, key })));

  it('is 120 of them, inside the recordings', () => {
    expect(all).toHaveLength(120);
    const midis = all.flatMap(({ lick, key }) => lickPositions(c, lick, key.id).map((p) => p.pitch + 28));
    expect(Math.min(...midis)).toBeGreaterThanOrEqual(LOWEST);
    expect(Math.max(...midis)).toBeLessThanOrEqual(HIGHEST);
  });

  it.each(all)('$name: right pitch, on the neck, with no open strings', ({ lick, key }) => {
    const positions = lickPositions(c, lick, key.id);
    const one = lick.ones[key.id]!;
    const onePitch = c.strings.find((s) => s.name === one.string)!.pitch + one.fret;
    expect((onePitch - key.pitchClass) % 12).toBe(0);
    for (const p of positions) {
      expect(p.pitch - onePitch, p.label).toBe(pitches[p.label]);
      expect(p.fret).toBeGreaterThanOrEqual(1);
      expect(p.fret).toBeLessThanOrEqual(14);
    }
  });

  it('is refused if it falls off the neck', () => {
    const moved: Lick = { ...licks[0]!, ones: { G: { string: 'A', fret: 3 } } };
    expect(() => lickPositions(c, moved, 'G')).toThrow('off the neck');
  });
});

describe('every lick can be played', () => {
  it.each(licks)('$name', (lick) => {
    const notes = lick.bars.flatMap(({ notes }, bar) => notes.map((n) => ({ ...n, bar, start: bar * LICK_SLOTS_PER_BAR + n.slot })));
    notes.forEach((n, i) => {
      const before = notes[i - 1];
      if (before) expect(n.start).toBeGreaterThanOrEqual(before.start + before.length);
      if (n.play === 'slide' || n.play === 'hammer') {
        expect(n.start).toBe(before!.start + before!.length);
        expect(n.bar).toBe(before!.bar);
        expect(n.string).toBe(before!.string);
        expect(n.fret).toBeGreaterThan(before!.fret);
        if (n.play === 'slide') expect(n.finger).toBe(before!.finger);
      }
      // The snare's place is left empty.
      for (let slot = n.start; slot < n.start + n.length; slot++) expect(slot % 8).not.toBe(4);
    });
  });
});

describe('what the band is given', () => {
  const early = licks[0]!;
  it('is the whole lick, or one bar from slot 0', () => {
    const whole = lickLine(c, early, 'D', { bar: null, bass: true });
    expect(whole.slots).toBe(32);
    expect(whole.stopsAtEnd).toBe(false);
    expect(whole.plucks).toHaveLength(11);
    const second = lickLine(c, early, 'D', { bar: 1, bass: true });
    expect(second).toMatchObject({ slots: 16, stopsAtEnd: true, drums: { kick: [8, 10], open: [14] } });
    expect(second.plucks.map((p) => p.map((n) => [n.slot, n.play]))).toEqual([[[6, 'pluck'], [7, 'hammer']], [[10, 'pluck']], [[11, 'pluck']], [[14, 'pluck']]]);
  });
  it('has no bass with the bass off, and the same drums', () => {
    const on = lickLine(c, early, 'D', { bar: null, bass: true });
    expect(lickLine(c, early, 'D', { bar: null, bass: false })).toEqual({ ...on, plucks: [] });
  });
  it('has the right notes: low 6 in the key of D is B, 35', () => {
    expect(lickLine(c, early, 'D', { bar: null, bass: true }).plucks[0]![0]!.midi).toBe(35);
  });
});

describe('the finger named over a fret', () => {
  const lickCalled = (id: string) => licks.find((lick) => lick.id === id)!;
  it('a slide keeps its finger over both frets, in every key', () => {
    const kitchen = lickCalled('kitchenLight');
    for (const { id } of c.keys) {
      const positions = lickPositions(c, kitchen, id).filter((note) => note.bar === 0);
      const at = positions.findIndex(({ play }) => play === 'slide');
      const [from, slide] = [positions[at - 1]!, positions[at]!];
      const one = positions.find(({ label }) => label === '1')!;
      const over = (now: LickPosition) => [from.fret, slide.fret].map((fret) => fingerOver(fret, { positions, bar: 0, now, next: positions[positions.indexOf(now) + 1]! }));
      expect(one.fret).toBe(from.fret);
      expect(over(slide)).toEqual(['ring', 'ring']);
      expect(over(one)[0]).toBe('middle');
    }
  });
  it('comes from the bar being looked at, for every bar of every lick', () => {
    for (const lick of licks) {
      const positions = lickPositions(c, lick, 'D');
      lick.bars.forEach((_, bar) => {
        const inBar = positions.filter((note) => note.bar === bar);
        for (const { fret } of inBar) {
          const own = inBar.find((note) => note.fret === fret)!.finger;
          expect([lick.name, bar, fret, fingerOver(fret, { positions, bar, now: null, next: null })]).toEqual([lick.name, bar, fret, own]);
        }
      });
    }
    // Hallway's hand moves, so the same fret changes finger.
    const positions = lickPositions(c, lickCalled('hallway'), 'D');
    const over = (bar: number) => [4, 5].map((fret) => fingerOver(fret, { positions, bar, now: null, next: null }));
    expect([over(0), over(1), over(2)]).toEqual([['index', 'middle'], ['ring', 'pinky'], ['ring', 'pinky']]);
  });
});
