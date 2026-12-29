import type { Box, BoxId, Curriculum, Finger, KeyId, Shape, ShapeId, StringName } from './types.ts';

/** Content from docs/curriculum/v1.md. Positions are tested against the table in that file. */

const HOME = 'home';
const BASEMENT = 'basement';
const NEXT_DOOR = 'nextDoor';

const note = (label: string, string: number, fret: number, finger: Finger) => ({ label, string, fret, finger });

const shapes: Shape[] = [
  {
    id: HOME,
    name: 'Home',
    notes: [
      note('1', 0, 0, 'middle'),
      note('2', 0, 2, 'pinky'),
      note('3', 1, -1, 'index'),
      note('4', 1, 0, 'middle'),
      note('5', 1, 2, 'pinky'),
      note('6', 2, -1, 'index'),
      note('7', 2, 1, 'ring'),
      note('8', 2, 2, 'pinky'),
    ],
    chordRoots: {},
  },
  {
    id: BASEMENT,
    name: 'Basement',
    notes: [
      note('low 6', 0, -3, 'index'),
      note('7', 0, -1, 'ring'),
      note('1', 0, 0, 'pinky'),
      note('2', 1, -3, 'index'),
      note('3', 1, -1, 'ring'),
      note('4', 1, 0, 'pinky'),
      note('5', 2, -3, 'index'),
      note('high 6', 2, -1, 'ring'),
    ],
    chordRoots: { '6': 'low 6' },
  },
  {
    id: NEXT_DOOR,
    name: 'Next Door',
    notes: [
      note('low 2', -2, 0, 'index'),
      note('3', -2, 2, 'ring'),
      note('4', -2, 3, 'pinky'),
      note('5', -1, 0, 'index'),
      note('6', -1, 2, 'ring'),
      note('7', 0, -1, 'index'),
      note('1', 0, 0, 'index'),
      note('high 2', 0, 2, 'ring'),
    ],
    chordRoots: { '2': 'low 2' },
  },
];

type Extra = Omit<Box, 'shape' | 'key' | 'one'>;

const box = (shape: ShapeId, key: KeyId, string: StringName, fret: number, extra: Extra = {}): Box => ({
  shape,
  key,
  one: { string, fret },
  ...extra,
});

const openStrings = (fingersByFret: Record<number, Finger>, moved?: Box['moved']): Extra => ({
  openStringBox: true,
  fingersByFret,
  ...(moved && { moved }),
});

const boxes: Box[] = [
  box(HOME, 'D', 'A', 5),
  box(HOME, 'Eb', 'A', 6),
  box(HOME, 'F', 'E', 1, openStrings({ 1: 'index', 2: 'middle', 3: 'pinky' })),
  box(HOME, 'G', 'E', 3),
  box(HOME, 'A', 'E', 5),
  box(HOME, 'E', 'E', 0, openStrings({ 1: 'index', 2: 'middle', 4: 'pinky' }, { '3': [0, 4], '6': [1, 4] })),
  box(HOME, 'C', 'A', 3),
  box(HOME, 'B', 'A', 2),
  box(HOME, 'Bb', 'E', 6),
  box(HOME, 'Ab', 'E', 4),
  box(HOME, 'Db', 'A', 4),
  box(HOME, 'Gb', 'E', 2),

  box(BASEMENT, 'D', 'A', 5),
  box(BASEMENT, 'Eb', 'A', 6),
  box(BASEMENT, 'F', 'A', 8),
  box(BASEMENT, 'G', 'E', 3, openStrings({ 2: 'index', 3: 'middle' })),
  box(BASEMENT, 'A', 'E', 5),
  box(BASEMENT, 'E', 'A', 7),
  box(BASEMENT, 'C', 'A', 3, openStrings({ 2: 'index', 3: 'middle' })),
  box(BASEMENT, 'B', 'E', 7),
  box(BASEMENT, 'Bb', 'E', 6),
  box(BASEMENT, 'Ab', 'E', 4),
  box(BASEMENT, 'Db', 'A', 4),
  box(BASEMENT, 'Gb', 'A', 9),

  box(NEXT_DOOR, 'D', 'D', 0, openStrings({ 2: 'index', 3: 'middle', 4: 'ring' }, { '7': [-1, 4] })),
  box(NEXT_DOOR, 'Eb', 'D', 1, openStrings({ 1: 'index', 3: 'ring', 4: 'pinky' })),
  box(NEXT_DOOR, 'F', 'D', 3),
  box(NEXT_DOOR, 'G', 'D', 5),
  box(NEXT_DOOR, 'A', 'D', 7),
  box(NEXT_DOOR, 'E', 'D', 2),
  box(NEXT_DOOR, 'C', 'G', 5),
  box(NEXT_DOOR, 'B', 'G', 4),
  box(NEXT_DOOR, 'Bb', 'G', 3),
  box(NEXT_DOOR, 'Ab', 'D', 6),
  box(NEXT_DOOR, 'Db', 'G', 6),
  box(NEXT_DOOR, 'Gb', 'D', 4),
];

const setListBoxes: [ShapeId, KeyId][] = [
  [HOME, 'G'],
  [HOME, 'A'],
  [HOME, 'D'],
  [BASEMENT, 'A'],
  [HOME, 'Eb'],
  [NEXT_DOOR, 'G'],
  [BASEMENT, 'D'],
  [NEXT_DOOR, 'A'],
  [HOME, 'F'],
  [BASEMENT, 'Eb'],
  [NEXT_DOOR, 'F'],
  [BASEMENT, 'F'],
  [BASEMENT, 'G'],
  [NEXT_DOOR, 'Eb'],
  [NEXT_DOOR, 'D'],
];
/** After the set list keys, one new key at a time in all three shapes. */
const otherKeys: KeyId[] = ['E', 'C', 'B', 'Bb', 'Ab', 'Db', 'Gb'];

export const curriculum: Curriculum = {
  strings: [
    { name: 'E', pitch: 0 },
    { name: 'A', pitch: 5 },
    { name: 'D', pitch: 10 },
    { name: 'G', pitch: 15 },
  ],
  highestFret: 20,
  keys: [
    { id: 'F', name: 'F', pitchClass: 1 },
    { id: 'Gb', name: 'G flat', pitchClass: 2 },
    { id: 'G', name: 'G', pitchClass: 3 },
    { id: 'Ab', name: 'A flat', pitchClass: 4 },
    { id: 'A', name: 'A', pitchClass: 5 },
    { id: 'Bb', name: 'B flat', pitchClass: 6 },
    { id: 'B', name: 'B', pitchClass: 7 },
    { id: 'C', name: 'C', pitchClass: 8 },
    { id: 'Db', name: 'D flat', pitchClass: 9 },
    { id: 'D', name: 'D', pitchClass: 10 },
    { id: 'Eb', name: 'E flat', pitchClass: 11 },
    { id: 'E', name: 'E', pitchClass: 0 },
  ],
  shapes,
  boxes,
  practiceOrder: [
    ...setListBoxes,
    ...otherKeys.flatMap((key) => shapes.map((shape): [ShapeId, KeyId] => [shape.id, key])),
  ].map(([shape, key]): BoxId => `${shape}:${key}`),
  boxesAtOnce: 3,
  returnVisitEvery: 5,
  exercises: [
    {
      id: 'anyStart',
      name: 'Any start',
      instruction: 'Up to the top, down to the bottom, back to the start.',
      steps: [
        'Start on the big number.',
        'Play up to the top of the shape, down to the bottom, then back to your start. Eighths.',
        'The big number stays put while you play. When it changes, start again from the new one.',
      ],
      startTempo: 70,
      targetTempo: 100,
      maxGoes: 2,
      drums: { kick: 'x...x...', snare: '..x...x.', hat: 'xxxxxxxx' },
    },
    {
      id: 'anyOrder',
      name: 'Any order',
      instruction: 'Play each note twice.',
      steps: [
        'Play the big number twice, in quarters.',
        'Then jump to the next number. They come in a jumbled order.',
        '"Next" shows what\'s coming.',
      ],
      startTempo: 60,
      targetTempo: 90,
      maxGoes: 3,
      drums: { kick: 'x...x...', snare: '..x...x.', hat: 'xxxxxxxx' },
    },
    {
      id: 'inASong',
      name: 'In a song',
      instruction: 'Root six times, then walk to the next chord.',
      steps: [
        'The big number is the chord the band is on.',
        'Play its root six times, in eighths. The root is the note with the same number.',
        'Then play the two "Walk" notes. They lead into the next chord.',
      ],
      startTempo: 70,
      targetTempo: 100,
      maxGoes: 2,
      drums: { kick: 'x..xx...', snare: '..x...x.', hat: 'xxxxxxxx' },
    },
  ],
  barsPerGo: 16,
  howThisWorks: {
    app: "Play your bass along with the drums. lowdown can't hear you. After 16 bars, you say how it went.",
    demoTempo: 50,
    demoStart: 3,
    demoNextStart: '1',
    demoCalls: ['1', '5', '3', '7'],
  },
  patterns: [
    {
      id: 'A',
      chords: ['1', '5', '6', '4'],
      walks: {
        [HOME]: [['3', '4'], ['8', '7'], ['6', '5'], ['3', '2']],
        [BASEMENT]: [['3', '4'], ['1', '7'], ['2', '3'], ['3', '2']],
        [NEXT_DOOR]: [['7', '6'], ['1', '7'], ['6', '5'], ['6', '7']],
      },
    },
    {
      id: 'B',
      chords: ['1', '4', '6', '5'],
      walks: {
        [HOME]: [['2', '3'], ['4', '5'], ['7', '6'], ['3', '2']],
        [BASEMENT]: [['2', '3'], ['1', '7'], ['3', '4'], ['3', '2']],
        [NEXT_DOOR]: [['6', '5'], ['4', '5'], ['7', '6'], ['6', '7']],
      },
    },
    {
      id: 'C',
      chords: ['2', '4', '1', '5'],
      walks: {
        [HOME]: [['2', '3'], ['3', '2'], ['3', '4'], ['4', '3']],
        [BASEMENT]: [['2', '3'], ['3', '2'], ['3', '4'], ['4', '3']],
        [NEXT_DOOR]: [['low 2', '3'], ['6', '7'], ['7', '6'], ['4', '3']],
      },
    },
  ],
  tempo: { min: 50, max: 140, step: 10, headStartBelowTarget: 10 },
  cleanDaysToPass: 2,
  anyOrder: {
    firstCall: '1',
    freeJumpTempo: 80,
    maxSlowJump: 4,
    timesEachNote: 2,
    bigJump: 3,
    minBigJumps: 8,
    maxInScaleOrder: 3,
    maxBackAndForth: 3,
  },
};
