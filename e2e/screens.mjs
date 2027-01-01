// Takes 2x pictures of every screen for review: node e2e/screens.mjs <folder>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { curriculum as c } from '../src/data/curriculum.ts';
import { goIn, playDay, playNext, settled, withMastered } from '../src/progress/play.testing.ts';
import { licks } from '../src/data/licks.ts';
import { chooseLick } from '../src/progress/licks.ts';
import { chooseKey, chooseShape, endPractice, nextGo, startPractice } from '../src/progress/practice.ts';
import { setShowing } from '../src/progress/rules.ts';
import { addDays, localDate, noProgress } from '../src/progress/types.ts';
import { CURRENT_VERSION, toSaved } from '../src/storage/schema.ts';
import { button, IPHONE, launch, lickReaches, MINI_IPHONE, phone, picture, playLickNow, seed, serve, settle, SMALL_IPHONE, throughHow, turn } from './harness.mjs';

const folder = process.argv[2] ?? 'screens';
mkdirSync(folder, { recursive: true });
const today = localDate();
const ago = (n) => addDays(today, -n);
const all = (p, ...steps) => steps.reduce((now, step) => step(now), p);
const read = (name) => JSON.parse(readFileSync(new URL(`../src/storage/fixtures/${name}.json`, import.meta.url)));
const EXERCISES = c.exercises.map((e) => e.id);
const SHAPES = c.shapes.map((s) => s.id);

/** Clean keys on days before today, one for each key named. */
const earned = (shape, exercise, ...keys) => (p) =>
  keys.reduce((now, key, i) => goIn(now, shape, key, exercise, ago(20 - i)), p);
/** Between practices, so today is a fresh one. */
const rested = (more = {}) => (p) => ({ ...p, practice: null, run: null, last: null, practiceDays: 21, lastPractised: ago(1), ...more });
const inKey = (key) => (p) => chooseKey(c, p, today, key);
const onShape = (shape) => (p) => chooseShape(c, p, today, shape);
const tempo = (shape, exercise, bpm, more = {}) => (p) => {
  const now = setShowing(c, p, shape, p.shapes[shape]?.showing ?? shape !== 'major');
  const old = now.shapes[shape].exercises[exercise] ?? { nearlies: 0, cleanKeys: [], bestClean: null };
  const exercises = { ...now.shapes[shape].exercises, [exercise]: { ...old, nextTempo: bpm, ...more } };
  return { ...now, shapes: { ...now.shapes, [shape]: { ...now.shapes[shape], exercises } } };
};
const showing = (shape, on) => (p) => setShowing(c, p, shape, on);
/** Today's practice, played up to a go in this shape and key. It earns nothing on the way. */
const upTo = (shape, key, exercise) => (p) => {
  let now = all(p, inKey(key), ...(shape === 'major' ? [] : [onShape(shape)]));
  now = startPractice(c, now, today);
  for (let next = nextGo(c, now, now.practice); next; next = nextGo(c, now, now.practice)) {
    if (next.shape === shape && next.exercise === exercise) return now;
    const go = { shape: next.shape, key, exercise: next.exercise, cleanKey: false };
    now = { ...now, practice: { ...now.practice, goes: [...now.practice.goes, go] } };
  }
  throw new Error(`${shape} ${exercise} never comes up`);
};
const hasBeenPlayedIn = (shape, key) => (p) => ({ ...p, shapes: { ...p.shapes, [shape]: { ...p.shapes[shape], keys: { ...p.shapes[shape].keys, [key]: 1 } } } });
const pattern = (shape, id) => (p) => ({ ...p, shapes: { ...p.shapes, [shape]: { ...p.shapes[shape], pattern: id } } });
const filled = (...keys) => (p) => ({ ...p, filledKeys: keys });

const never = noProgress();
/** Has been through every How this works. */
const fresh = settled();
const months = all(
  withMastered(fresh, 'major'),
  filled('G', 'D', 'A'),
  earned('minor', 'anyStart', 'E', 'D', 'A'),
  earned('minor', 'anyOrder', 'D', 'A'),
  earned('minor', 'inASong', 'A'),
  rested(),
);
const allSix = all(withMastered(fresh, ...SHAPES), filled(...c.keyOrder), rested());
/** One clean In a song short of mastering a shape, with the last go of the practice up next. */
const almost = (shape, key, before = []) =>
  all(
    withMastered(fresh, ...before),
    earned(shape, 'anyStart', 'A', 'D', 'F'),
    earned(shape, 'anyOrder', 'A', 'D', 'F'),
    earned(shape, 'inASong', 'A', 'D'),
    rested(),
    upTo(shape, key, 'inASong'),
    tempo(shape, 'inASong', 100, { cleanKeys: [{ key: 'A', date: ago(9) }, { key: 'D', date: ago(8) }] }),
    showing(shape, false),
  );
const stuck = (p, days = 4) => {
  let now = p;
  for (let i = days; i > 0; i--) [now] = playDay(now, ago(i), () => 'nearly');
  return now;
};

const browser = await launch();
const site = await serve();
const sizes = [['', IPHONE], ['mini-', MINI_IPHONE], ['small-', SMALL_IPHONE]];
const only = process.argv[3];

/** The screen as it stands, and where Chromium put everything, for webkit.mjs to lay out again. */
const snapshot = (page, { width, height, clock, homeBar }) =>
  page.evaluate(
    (size) => {
      const root = document.querySelector('#root');
      const boxes = [...root.querySelectorAll('*')].map((e) => {
        const { x, y, width, height } = e.getBoundingClientRect();
        return [x, y, width, height].map(Math.round);
      });
      return { ...size, html: root.innerHTML, scrolled: document.querySelector('.screen').scrollTop, boxes };
    },
    { width, height, clock, homeBar },
  );

async function shoot(name, progress, steps, options = {}) {
  if (only && !only.split('|').some((part) => name.includes(part))) return;
  const take = async ([prefix, viewport]) => {
    const context = await phone(browser, { viewport, ...options });
    await seed(context, site.url, (progress ?? fresh).version ? progress : toSaved(progress ?? fresh));
    const page = await context.newPage();
    if (options.clock) await page.clock.setFixedTime(options.clock);
    await page.goto(site.url);
    // On a slow machine the first screen can take a while, and it ignores taps for its first 600ms.
    await page.locator('.screen').waitFor();
    await page.locator('#splash').waitFor({ state: 'detached' });
    await steps?.(page, viewport);
    await page.waitForTimeout(options.settle ?? 450);
    writeFileSync(join(folder, `${prefix}${name}.png`), await picture(page));
    if (process.env.SNAPSHOTS) writeFileSync(join(folder, `${prefix}${name}.json`), JSON.stringify(await snapshot(page, viewport)));
    const over = await page.evaluate(() => {
      const s = document.querySelector('.screen');
      return [s.scrollHeight - s.clientHeight, s.scrollWidth - s.clientWidth];
    });
    if (over[0] > 1 || over[1] > 1) console.log(`${prefix}${name} is ${over[0]}px too tall, ${over[1]}px too wide`);
    if (context.errors.length && !options.fails) console.log(prefix, name, context.errors);
    await context.close();
  };
  await Promise.all(sizes.map(take));
}

const start = (page) => page.locator('.start').click();
const tab = (page) => button(page, 'Progress').click();
const open = (name) => async (page) => {
  await tab(page);
  await page.getByRole('button', { name: new RegExp(`^${name},`) }).click();
};
const toEnd = (page) => page.evaluate(() => document.querySelector('.screen').scrollTo(0, 1e5));
/** Starts a go and waits for a slot, from 0. */
const playTo = (slot) => async (page) => {
  await start(page);
  await page.locator('.playing').waitFor({ timeout: 30_000 });
  await page.waitForFunction(
    (slot) => {
      const cells = [...document.querySelectorAll('.playing .cells span')];
      const width = parseFloat(document.querySelector('.time-left i').style.width);
      return cells.some((cell) => cell.className === 'on') && Math.round(width * 1.28) >= slot;
    },
    slot,
    { polling: 'raf', timeout: 60_000 },
  );
};
const pickFile = (page, text) =>
  page.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) });
const restoring = (page) =>
  pickFile(page, JSON.stringify({ app: 'lowdown', savedAt: new Date().toISOString(), ...toSaved(months) }));
const quick = { speed: 60 };
const finish = async (page, result) => {
  await start(page);
  await page.getByRole('heading', { name: 'How was that?' }).waitFor({ timeout: 60_000 });
  await settle(page);
  if (result) await page.locator('.rate').nth(['clean', 'nearly', 'notYet'].indexOf(result)).click();
};
const live = { settle: 0 };
/** What a newer version of the app would leave behind. */
const newer = { version: CURRENT_VERSION + 1, progress: {} };

await shoot('01-install', null, (p) => p.getByText('Ready for flight mode.').waitFor(), { installed: false });
await shoot('01-install-not-iphone-safari', null, (p) => p.getByText('Ready for flight mode.').waitFor(), { installed: false, userAgent: 'Mozilla/5.0 (Macintosh) Chrome/140 Safari/537.36' });

await shoot('02-today', all(months, inKey('Eb')));
await shoot('02-today-first-use', never);
await shoot('02-today-first-day-of-a-shape', all(fresh, inKey('Gb')));
await shoot('02-today-moved-off-open-strings', fresh);
await shoot('02-today-longest-pair-of-keys', all(fresh, inKey('Eb'), (p) => ({ ...p, chosenShape: 'majorFromTwo', practice: { ...p.practice, shape: 'majorFromTwo', pickedKey: false } })));
await shoot('02-today-open-strings', all(fresh, inKey('F'), onShape('minorFromThree')));
await shoot('02-today-new-shape-open-strings', all(fresh, inKey('G')));
await shoot('02-today-return-visit', all(withMastered(fresh, 'major', 'majorFromTwo'), filled('G', 'D', 'A'), rested(), inKey('Bb'), onShape('majorFromTwo')));
await shoot('02-today-part-way', all(months, upTo('minor', 'Eb', 'anyOrder')));
await shoot('02-today-away', all(months, rested({ lastPractised: ago(9) }), inKey('Gb'), onShape('pentatonic')));
await shoot('02-today-done', playDay(all(months, inKey('Eb')), today, () => 'nearly')[0]);
await shoot('02-today-stopped-early', endPractice(playNext(all(months, inKey('Eb')), today, () => 'nearly')));
await shoot('02-today-all-six', all(allSix, inKey('Db'), onShape('minorFromThree')));
await shoot('02-today-new-version', all(months, inKey('Gb')), async (p) => { await p.evaluate(() => { document.querySelector('.today header p').textContent = 'New version ready. It loads next time you open.'; }); });
await shoot('02-today-stalled', all(stuck(months), inKey('Gb')));
await shoot('02-today-stalled-first-day-words', stuck(fresh));
await shoot('02-today-stalled-last-shape', all(stuck(all(withMastered(fresh, ...SHAPES.filter((s) => s !== 'minorFromThree')), showing('minorFromThree', false)), 9), (p) => ({ ...p, practiceDays: 11 }), inKey('Db')));
await shoot('02-today-results-not-loaded', { version: 1, progress: { broken: true } });
await shoot('02-today-old-page', newer);
await shoot('02-today-restore-question', { version: 1, progress: { broken: true } }, restoring);
await shoot('02-today-wrong-file', { version: 1, progress: { broken: true } }, (p) => pickFile(p, 'no'));

await shoot('03-whats-changed', read('version-2'));
await shoot('03-today-after-the-update', read('version-2'), async (p) => { await settle(p); await button(p, 'Got it').click(); });
await shoot('03-progress-after-the-update', read('version-2'), async (p) => { await settle(p); await button(p, 'Got it').click(); await tab(p); });
await shoot('03-one-shape-after-the-update', read('version-2'), async (p) => { await settle(p); await button(p, 'Got it').click(); await open('Minor scale')(p); });

const oldFile = async (p) => { await tab(p); await pickFile(p, JSON.stringify({ app: 'lowdown', savedAt: new Date().toISOString(), ...read('version-2') })); await button(p, 'Replace').click(); };
await shoot('03-whats-changed-after-a-restore', null, oldFile);

await shoot('04-change-key', all(months, inKey('Eb')), (p) => button(p, 'Change key').click());
await shoot('04-change-shape', all(months, inKey('Eb')), (p) => button(p, 'Change shape').click());
await shoot('04-change-shape-some-yours', all(withMastered(months, 'pentatonic'), rested(), onShape('pentatonic')), (p) => button(p, 'Change shape').click());

await shoot('05-progress', all(months, inKey('Eb')), tab);
await shoot('05-progress-scrolled', all(months, inKey('Eb')), async (p) => { await tab(p); await toEnd(p); });
await shoot('05-progress-first-use', never, tab);
await shoot('05-progress-all-six', allSix, tab);
await shoot('05-progress-ring-full', allSix, async (p) => { await tab(p); await toEnd(p); });
await shoot('05-progress-not-loaded', { version: 1, progress: { broken: true } }, tab);
await shoot('05-progress-old-page', newer, tab);
await shoot('05-progress-restore-question', null, async (p) => { await tab(p); await restoring(p); });
await shoot('05-progress-wrong-file', null, async (p) => { await tab(p); await pickFile(p, 'no'); });

for (const { name } of c.shapes) await shoot(`06-one-shape-${name.toLowerCase().replaceAll(' ', '-')}`, all(months, inKey('Gb')), open(name));
await shoot('06-one-shape-scrolled', all(months, inKey('Eb')), async (p) => { await open('Minor scale')(p); await toEnd(p); });
await shoot('06-one-shape-open-strings', all(months, inKey('Eb')), async (p) => { await open('Minor scale')(p); for (let i = 0; i < 4; i++) await button(p, 'One key higher').click(); });
await shoot('06-one-shape-below-target', all(fresh, tempo('pentatonic', 'anyStart', 90, { bestClean: 80 }), tempo('pentatonic', 'anyOrder', 60)), open('Major pentatonic'));

await shoot('07-sits-on-the-6-first', all(fresh, (p) => ({ ...p, explained: EXERCISES }), upTo('minor', 'Gb', 'anyStart')), start);
await shoot('07-sits-on-the-6-first-minor-from-the-3', all(fresh, (p) => ({ ...p, explained: EXERCISES }), upTo('minorFromThree', 'Gb', 'anyStart')), start);
await shoot('07-sits-on-the-6-return-visit', all(withMastered(fresh, 'minor'), rested(), (p) => ({ ...p, explained: EXERCISES }), upTo('minor', 'Gb', 'anyStart')), start);
await shoot('07-sits-on-the-6-first-blues', all(fresh, (p) => ({ ...p, explained: EXERCISES }), upTo('blues', 'Gb', 'anyStart')), start);
await shoot('07-sits-on-the-6-from-today', all(months, inKey('Eb')), (p) => button(p, 'Sits on the 6').click());
await shoot('07-sits-on-the-6-from-one-shape', months, async (p) => { await open('Blues scale')(p); await button(p, 'Sits on the 6').click(); });

await shoot('08-get-set-any-start', null, start);
await shoot('08-get-set-any-order-count-in', all(fresh, upTo('major', 'G', 'anyOrder'), tempo('major', 'anyOrder', 90)), async (p) => { await start(p); await p.locator('.count.big span.on', { hasText: '2' }).waitFor(); }, live);
await shoot('08-get-set-major-pentatonic-g-flat', all(fresh, upTo('pentatonic', 'Gb', 'inASong'), tempo('pentatonic', 'inASong', 100)), start);
await shoot('08-get-set-major-pentatonic-hidden', all(fresh, upTo('pentatonic', 'Gb', 'inASong'), tempo('pentatonic', 'inASong', 100), showing('pentatonic', false)), start);
for (const [name, shape] of [['major-from-the-2', 'majorFromTwo'], ['minor-from-the-3', 'minorFromThree']])
  for (const on of [true, false])
    await shoot(`08-get-set-${name}-song-c-${on ? 'showing' : 'hidden'}`, all(fresh, upTo(shape, 'Gb', 'inASong'), tempo(shape, 'inASong', 100), showing(shape, on), pattern(shape, 'C')), start);
await shoot('08-get-set-minor-from-the-3-g-flat', all(fresh, upTo('minorFromThree', 'Gb', 'inASong')), start);
await shoot('08-get-set-sits-on-the-6-hidden', all(fresh, upTo('minor', 'Eb', 'anyStart'), showing('minor', false)), start);
await shoot('08-get-set-minor-from-the-3-hidden', all(fresh, upTo('minorFromThree', 'D', 'anyOrder'), showing('minorFromThree', false), hasBeenPlayedIn('minorFromThree', 'D')), start);
await shoot('08-get-set-open-string', all(fresh, inKey('G'), upTo('blues', 'G', 'anyOrder'), showing('blues', false), hasBeenPlayedIn('blues', 'G')), start);

const game = (shape, key, exercise, bpm, on) => all(fresh, upTo(shape, key, exercise), tempo(shape, exercise, bpm), showing(shape, on), hasBeenPlayedIn(shape, key));
await shoot('09-any-start-hidden', null, playTo(19), live);
await shoot('09-any-start-showing', game('minor', 'A', 'anyStart', 70, true), playTo(5), live);
await shoot('09-any-order-hidden', game('major', 'G', 'anyOrder', 90, false), playTo(1), live);
await shoot('09-any-order-blues', game('blues', 'Bb', 'anyOrder', 60, true), playTo(6), live);
await shoot('09-any-order-blues-hidden', game('blues', 'Bb', 'anyOrder', 60, false), playTo(6), live);
await shoot('09-any-order-pentatonic', game('pentatonic', 'Gb', 'anyOrder', 90, true), playTo(9), live);
await shoot('09-any-order-minor-from-the-3-g-flat', game('minorFromThree', 'Gb', 'anyOrder', 100, true), playTo(6), live);
await shoot('09-any-order-open-strings', game('majorFromTwo', 'D', 'anyOrder', 60, true), playTo(9), live);
await shoot('09-in-a-song-blues', game('blues', 'Gb', 'inASong', 80, true), playTo(14), live);
await shoot('09-in-a-song-pentatonic-hidden', game('pentatonic', 'Gb', 'inASong', 100, false), playTo(14), live);
await shoot('09-in-a-song-last-bar', game('minor', 'Eb', 'inASong', 140, true), playTo(122), live);
await shoot('09-in-a-song-last-bar-hidden', game('minorFromThree', 'Gb', 'inASong', 140, false), playTo(122), live);

const paused = async (p) => { await playTo(4)(p); await button(p, 'Pause').click(); };
await shoot('10-paused', game('minorFromThree', 'Gb', 'anyOrder', 90, false), paused);
await shoot('10-paused-shape-opened', game('minorFromThree', 'Gb', 'anyOrder', 90, false), async (p) => { await paused(p); await settle(p); await p.locator('.show-shape').click(); });
await shoot('10-paused-shape-was-showing', game('minor', 'Eb', 'anyOrder', 90, true), async (p) => { await start(p); await button(p, 'Pause').click(); });
await shoot('10-on-its-side-left', game('minorFromThree', 'Gb', 'anyOrder', 90, false), async (p, size) => { await playTo(4)(p); await turn(p, size, 'left'); }, live);
await shoot('10-on-its-side-right-paused', game('minorFromThree', 'Gb', 'anyOrder', 90, false), async (p, size) => { await paused(p); await turn(p, size, 'right'); });
await shoot('10-carry-on-count-in', game('major', 'G', 'anyOrder', 90, false), async (p) => { await playTo(18)(p); await button(p, 'Pause').click(); await settle(p); await button(p, 'Carry on').click(); await p.locator('.cells .on', { hasText: '3' }).waitFor(); }, live);
await shoot('10-paused-no-sound', null, async (p) => {
  await p.evaluate(() => { AudioContext.prototype.resume = () => new Promise(() => {}); Object.defineProperty(AudioContext.prototype, 'state', { get: () => 'suspended' }); });
  await start(p);
  await p.getByText("Sound didn't start. Tap to try again.").waitFor();
});

await shoot('11-result-any-order', game('blues', 'Gb', 'anyOrder', 90, false), (p) => finish(p), quick);
await shoot('11-result-in-a-song', game('pentatonic', 'Gb', 'inASong', 80, false), (p) => finish(p), quick);
await shoot('11-result-save-failed', null, async (p) => {
  await finish(p);
  await p.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await p.locator('.rate').first().click();
}, quick);
await shoot('11-result-old-page', null, async (p) => {
  await finish(p);
  await p.evaluate((newer) => new Promise((resolve) => {
    const open = indexedDB.open('lowdown', 1);
    open.onsuccess = () => {
      const tx = open.result.transaction('saved', 'readwrite');
      tx.objectStore('saved').put(newer, 'progress');
      tx.oncomplete = () => (open.result.close(), resolve());
    };
  }), newer);
  await p.locator('.rate').first().click();
}, quick);

const said = (name, progress, result) => shoot(`12-saved-${name}`, progress, (p) => finish(p, result), quick);
await said('first-clean-key', game('minor', 'Eb', 'anyStart', 100, false), 'clean');
await said('second-clean-key', all(fresh, earned('minor', 'inASong', 'A'), rested(), upTo('minor', 'Eb', 'inASong'), tempo('minor', 'inASong', 100), showing('minor', false)), 'clean');
await said('exercise-done', all(fresh, earned('pentatonic', 'anyOrder', 'Ab', 'Db'), rested(), upTo('pentatonic', 'Gb', 'anyOrder'), tempo('pentatonic', 'anyOrder', 90), showing('pentatonic', false)), 'clean');
await said('key-already-counted', all(fresh, earned('minor', 'anyStart', 'Eb'), rested(), upTo('minor', 'Eb', 'anyStart'), tempo('minor', 'anyStart', 100), showing('minor', false)), 'clean');
await said('key-filled-new-shape-next', all(months, upTo('major', 'Eb', 'anyOrder')), 'clean');
await said('key-filled-and-clean-key', all(fresh, upTo('major', 'Gb', 'anyOrder'), tempo('major', 'anyOrder', 90)), 'clean');
await said('new-shape-in-another-key', all(fresh, (p) => startPractice(c, p, today), tempo('major', 'anyOrder', 90), (p) => ({ ...p, practice: { ...p.practice, goes: [{ shape: 'major', key: 'G', exercise: 'anyStart', cleanKey: false }] } })), 'clean');
await said('below-target', null, 'clean');
await said('now-hide-it', game('minor', 'A', 'anyStart', 70, true), 'clean');
await said('nearly', null, 'nearly');
await said('not-yet', game('minorFromThree', 'Gb', 'anyOrder', 80, false), 'notYet');
await said('not-yet-other-next', null, 'notYet');
await said('not-yet-practice-over', game('minor', 'Eb', 'inASong', 80, false), 'notYet');
await said('not-yet-at-50-showing', game('minor', 'Eb', 'inASong', 50, true), 'notYet');
await said('next-time-hidden', game('minor', 'Eb', 'inASong', 70, true), 'clean');
await said('not-yet-at-50', game('minorFromThree', 'Gb', 'anyOrder', 50, false), 'notYet');
await said('return-visit', all(withMastered(fresh, 'majorFromTwo'), rested(), upTo('majorFromTwo', 'Gb', 'anyOrder')), 'notYet');
await said('practice-over', game('minor', 'Eb', 'inASong', 100, false), 'nearly');

const win = { ...quick, settle: 2200 };
await shoot('13-mastered', almost('minor', 'Eb', ['major']), (p) => finish(p, 'clean'), win);
await shoot('13-mastered-minor-from-the-3-g-flat', almost('minorFromThree', 'Gb'), (p) => finish(p, 'clean'), win);
await shoot('13-mastered-part-way', almost('major', 'Eb'), (p) => finish(p, 'clean'), win);
await shoot('13-mastered-all-six', almost('minor', 'Eb', SHAPES.filter((s) => s !== 'minor')), (p) => finish(p, 'clean'), win);
await shoot('13-mastered-lighting-up', almost('minor', 'Eb', ['major']), (p) => finish(p, 'clean'), { ...quick, settle: 600 });
await shoot('13-mastered-reduce-motion', almost('minor', 'Eb', ['major']), (p) => finish(p, 'clean'), { ...quick, settle: 0, reducedMotion: 'reduce' });
await shoot('13-all-12-keys', all(withMastered(fresh, 'major'), filled(...c.keyOrder.slice(0, 11)), rested(), upTo('major', 'Gb', 'anyOrder')), (p) => finish(p, 'clean'), win);

// How this works. An exercise the player has never been shown.
const show = async (p) => { await settle(p); await button(p, 'Show me').click(); };
const demoAt = (slot) => async (p) => { await start(p); await show(p); await p.waitForTimeout(700 + slot * 600); };
const first = (shape, key, exercise) => all(fresh, upTo(shape, key, exercise), (p) => ({ ...p, explained: p.explained.filter((id) => id !== exercise) }));
const opened = (p) => button(p, 'How this works').click();
const still = { ...live, reducedMotion: 'reduce' };
await shoot('14-how-words-first-ever', never, start);
await shoot('14-how-words-any-order', first('major', 'G', 'anyOrder'), start);
await shoot('14-how-words-in-a-song', first('major', 'G', 'inASong'), start);
await shoot('14-how-words-from-today', months, async (p) => { await opened(p); await settle(p); });
await shoot('14-how-words-from-today-in-a-song', months, async (p) => { await opened(p); await settle(p); await button(p, 'In a song').click(); });
await shoot('14-how-demo-any-start', never, demoAt(4), live);
await shoot('14-how-demo-any-start-end', never, demoAt(17), live);
await shoot('14-how-demo-blues', all(first('blues', 'Gb', 'anyOrder')), demoAt(6), live);
await shoot('14-how-demo-in-a-song', first('minorFromThree', 'Gb', 'inASong'), demoAt(7), live);
await shoot('14-how-demo-pentatonic-from-paused', game('pentatonic', 'A', 'inASong', 80, false), async (p) => { await paused(p); await settle(p); await opened(p); await show(p); await p.waitForTimeout(5300); }, live);
await shoot('14-how-reduce-motion-blues', first('blues', 'Gb', 'anyStart'), async (p) => { await start(p); await show(p); }, still);
await shoot('14-how-reduce-motion-from-today', months, async (p) => { await opened(p); await show(p); }, still);
await shoot('14-how-first-get-set', never, async (p) => { await start(p); await throughHow(p); await p.waitForTimeout(3500); }, live);
// Licks. The first three sections are over, so Carry on opens the lick.
const songDone = (key = 'D') => (p) => playDay(all(p, inKey(key)), today, () => 'nearly')[0];
const LICK = { step: 'hear', bars: [], bassDone: false, loopTempo: 60, nextTempo: 60, nearlies: 0, bestBass: null, bestDrums: null, cleanDays: [], key: 'D', lastGo: 1, run: null };
const onLick = (id, saved) => (p) => {
  const now = chooseLick(c, p, today, id);
  const { startTempo } = licks.find((lick) => lick.id === id);
  if (!saved) return now;
  const each = { ...now.licks.each, [id]: { ...LICK, loopTempo: startTempo, nextTempo: startTempo, ...saved } };
  return { ...now, licks: { ...now.licks, each, goCount: 9 } };
};
const yours = (...ids) => (p) => ({
  ...p,
  licks: { ...p.licks, goCount: 20, each: { ...p.licks.each, ...Object.fromEntries(ids.map((id, i) => [id, { ...LICK, step: 'drums', bars: [0, 1], bassDone: true, nextTempo: 90, bestBass: 90, bestDrums: 100, cleanDays: [ago(9), ago(8)], lastGo: i + 1 }])) } },
});
const lick = (id, saved, key = 'D') => all(fresh, songDone(key), onLick(id, saved));
const atBass = { step: 'bass', bars: [0, 1, 2, 3] };
const atDrums = { ...atBass, step: 'drums', bassDone: true, bestBass: 80 };
const openLick = async (p) => { await start(p); await p.locator('.lick .go').waitFor(); await settle(p); };
const play = async (p) => { await openLick(p); await playLickNow(p); };
const playLick = (slot, bar) => async (p) => { await play(p); await lickReaches(p, slot, bar); };
const countIn = async (p) => { await play(p); await p.locator('.count.big span.on', { hasText: '2' }).waitFor(); };
const rate = (result) => async (p) => {
  await play(p);
  await p.getByRole('heading', { name: 'How was that?' }).waitFor({ timeout: 60_000 });
  await settle(p);
  if (result) await p.locator('.rate').nth(['clean', 'nearly', 'notYet'].indexOf(result)).click();
};
const noKit = (how) => async (p) => { await p.route('**/kit-*.mp3', how); await start(p); };
const never2 = () => {};

await shoot('20-today-lick-next', all(months, songDone(), onLick('earlyBird', { step: 1, bars: [0] })));
await shoot('20-today-lick-done', all(months, songDone(), onLick('earlyBird', { ...atDrums, cleanDays: [today] }), (p) => ({ ...p, licks: { ...p.licks, today: { ...p.licks.today, played: true, done: true } } })));
await shoot('20-today-lick-fresh-visit', all(months, inKey('Gb'), yours('earlyBird'), onLick('earlyBird')));
await shoot('20-today-lick-stalled', all(months, inKey('D'), onLick('earlyBird', { ...atBass, nextTempo: 80, run: { day: ago(1), quietDays: 5, moved: false } })));
await shoot('20-today-lick-stalled-away', all(months, rested({ lastPractised: ago(9) }), inKey('Gb'), onLick('sundayShoes', { ...atBass, nextTempo: 80, run: { day: ago(1), quietDays: 5, moved: false } })));
await shoot('21-your-lick-first', all(fresh, songDone(), (p) => ({ ...p, explained: p.explained.filter((t) => t !== 'yourLick') })), start);
await shoot('21-your-lick-from-today', months, async (p) => { await opened(p); await settle(p); await button(p, 'Your lick').click(); });
await shoot('22-hear', lick('earlyBird'), openLick);
await shoot('22-hear-kitchen', lick('kitchenLight', undefined, 'Eb'), openLick);
await shoot('22-hear-hallway', lick('hallway'), openLick);
await shoot('22-hear-loading', lick('earlyBird'), async (p) => { await noKit(never2)(p); await p.locator('.wait').waitFor(); }, { serviceWorkers: 'block' });
await shoot('22-hear-failed', lick('earlyBird'), async (p) => { await noKit((r) => r.abort())(p); await button(p, 'Try again').waitFor(); }, { serviceWorkers: 'block', fails: true });
await shoot('22-loop-failed', lick('kitchenLight', { step: 0 }), async (p) => { await noKit((r) => r.abort())(p); await button(p, 'Try again').waitFor(); }, { serviceWorkers: 'block', fails: true });
await shoot('22-heard', lick('earlyBird'), async (p) => { await playLick(2, 1)(p); await button(p, 'Stop').click(); });
await shoot('22-hearing', lick('earlyBird'), playLick(1, 2), live);
await shoot('22-hearing-kitchen', lick('kitchenLight'), playLick(6, 1), live);
await shoot('22-hearing-count-in', lick('earlyBird'), countIn, live);
await shoot('23-learn-1', lick('earlyBird', { step: 0 }), openLick);
await shoot('23-learn-1-last-note', lick('earlyBird', { step: 0 }), async (p) => { await openLick(p); await p.locator('.bar-map button').last().click(); });
await shoot('23-learn-2', lick('earlyBird', { step: 1, bars: [0] }), openLick);
await shoot('23-learn-kitchen', lick('kitchenLight', { step: 0 }), async (p) => { await openLick(p); await p.locator('.bar-map button').nth(1).click(); });
await shoot('23-learn-kitchen-slide', lick('kitchenLight', { step: 0 }), async (p) => { await openLick(p); await p.locator('.bar-map button').nth(2).click(); });
await shoot('23-learn-hallway-4', lick('hallway', { step: 3, bars: [0, 1, 2] }, 'Gb'), async (p) => { await openLick(p); await p.locator('.bar-map button').last().click(); });
await shoot('23-learn-hallway-4-first', lick('hallway', { step: 3, bars: [0, 1, 2] }, 'Gb'), openLick);
await shoot('23-learn-oil', lick('oilStain', { step: 0 }), async (p) => { await openLick(p); await p.locator('.bar-map button').nth(5).click(); });
await shoot('23-loop-count-in', lick('earlyBird', { step: 0 }), countIn, live);
await shoot('23-loop', lick('earlyBird', { step: 1 }), playLick(1), live);
await shoot('23-loop-kitchen', lick('kitchenLight', { step: 0 }), playLick(7), live);
await shoot('23-loop-hallway', lick('hallway', { step: 0 }, 'E'), playLick(10), live);
await shoot('24-bass', lick('oilStain', atBass), openLick);
await shoot('24-bass-hallway', lick('hallway', atBass), openLick);
await shoot('24-bass-after-the-last-bar', lick('earlyBird', { step: 1, bars: [0] }), async (p) => { await playLick(6)(p); await button(p, 'Got it').click(); });
await shoot('24-with-the-bass', lick('downInEgypt', atBass), playLick(6, 1), live);
await shoot('24-with-the-bass-hallway', lick('hallway', atBass), playLick(10, 2), live);
await shoot('24-with-the-bass-no-sound', lick('earlyBird', atBass), async (p) => {
  await openLick(p);
  await p.evaluate(() => { AudioContext.prototype.resume = () => new Promise(() => {}); Object.defineProperty(AudioContext.prototype, 'state', { get: () => 'suspended' }); });
  await p.locator('.go .orange').click();
  await p.getByText("Sound didn't start.").waitFor();
});
await shoot('25-drums', lick('oilStain', atDrums), openLick);
await shoot('25-drums-hallway', lick('hallway', atDrums), openLick);
await shoot('25-drums-new-key', lick('oilStain', { ...atDrums, key: 'G' }, 'Gb'), openLick);
await shoot('25-drums-notes', lick('oilStain', atDrums), async (p) => { await openLick(p); await p.getByText('Show the notes').click(); });
await shoot('25-drums-only', lick('earlyBird', { ...atDrums, nextTempo: 90 }), playLick(1, 2), live);
await shoot('25-drums-only-count-in', lick('earlyBird', { ...atDrums, nextTempo: 90 }), countIn, live);
await shoot('25-drums-only-hallway', lick('hallway', { ...atDrums, nextTempo: 90 }), playLick(10, 2), live);
const after = (name, progress, result) => shoot(`26-${name}`, progress, rate(result), { ...quick, settle: 900 });
await after('result', lick('oilStain', atDrums));
await after('bass-clean', lick('oilStain', atBass), 'clean');
await after('bass-up-to-speed', lick('oilStain', { ...atBass, nextTempo: 80 }), 'clean');
await after('bass-not-yet', lick('oilStain', { ...atBass, nextTempo: 80 }), 'notYet');
await after('drums-first-day', lick('oilStain', { ...atDrums, nextTempo: 80 }), 'clean');
await after('drums-nearly', lick('takeYourTime', { ...atDrums, nextTempo: 70 }), 'nearly');
await after('drums-not-yet', lick('oilStain', { ...atDrums, nextTempo: 80 }), 'notYet');
await after('visit-not-yet', all(fresh, songDone(), yours('earlyBird'), onLick('earlyBird')), 'notYet');
await after('finished', lick('earlyBird', { ...atDrums, nextTempo: 90, cleanDays: [ago(1)] }), 'clean');
await after('finished-last', all(fresh, yours(...licks.map((l) => l.id).filter((id) => id !== 'hallway')), songDone(), onLick('hallway', { ...atDrums, nextTempo: 90, cleanDays: [ago(1)] })), 'clean');
const someYours = all(months, inKey('D'), yours('earlyBird', 'sideDoor'), onLick('oilStain', { ...atBass, nextTempo: 60 }), onLick('downInEgypt', { step: 1, bars: [0] }));
const toLicks = async (p) => { await tab(p); await p.getByRole('heading', { name: 'Your licks' }).evaluate((e) => e.scrollIntoView({ block: 'center' })); };
await shoot('27-progress-licks', someYours, toLicks);
await shoot('27-progress-licks-none', months, toLicks);
await shoot('27-progress-licks-all', all(months, yours(...licks.map((l) => l.id))), toLicks);
await shoot('27-all-licks', someYours, async (p) => { await tab(p); await button(p, 'See all ten licks').click(); });
await shoot('27-change-lick', someYours, (p) => button(p, 'Change lick').click());
await shoot('27-change-lick-far-down', all(months, onLick('hallway', { step: 2 })), (p) => button(p, 'Change lick').click());
const openOne = (name) => async (p) => { await toLicks(p); await p.getByRole('button', { name: new RegExp(`^${name}\\.`) }).click(); };
await shoot('27-one-lick', someYours, openOne('Early Bird'));
await shoot('27-one-lick-under-way', someYours, openOne('Down in Egypt'));
await shoot('27-one-lick-hallway', someYours, async (p) => { await tab(p); await button(p, 'See all ten licks').click(); await p.getByRole('button', { name: /^Hallway/ }).click(); });
await shoot('27-one-lick-hallway-bar-2', someYours, async (p) => { await tab(p); await button(p, 'See all ten licks').click(); await p.getByRole('button', { name: /^Hallway/ }).click(); await button(p, 'Bar 2').click(); });
await browser.close();
site.close();
