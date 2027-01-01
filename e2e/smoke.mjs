// Plays the built app in Chromium at iPhone size. Run `npm run build` first.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { curriculum as c } from '../src/data/curriculum.ts';
import { addDays, localDate, noProgress } from '../src/progress/types.ts';
import { goIn, playDay, settled, withMastered } from '../src/progress/play.testing.ts';
import { chooseKey, chooseShape, startPractice } from '../src/progress/practice.ts';
import { licks } from '../src/data/licks.ts';
import { chooseLick } from '../src/progress/licks.ts';
import { explain } from '../src/progress/rules.ts';
import { CURRENT_VERSION, readSaved, toSaved } from '../src/storage/schema.ts';
import { launchImage, launchMedia, launchScreens } from '../launch-screens.ts';
import {
  button,
  DIST,
  IPHONE,
  launch,
  lickReaches,
  MINI_IPHONE,
  phone,
  pixelsApart,
  playLickNow,
  ready,
  saved,
  savedRecord,
  seasoned,
  seed,
  serve,
  settle,
  SMALL_IPHONE,
  text,
  throughHow,
  turn,
} from './harness.mjs';

const recordings = JSON.parse(readFileSync(new URL('../src/audio/kit/index.json', import.meta.url), 'utf8'));
const tests = [];
const test = (name, run) => tests.push({ name, run });
const FAST = 40;

const answer = async (page, name) => {
  await page.locator('.rate').first().waitFor();
  await settle(page);
  await page.locator('.rate', { has: page.locator('b', { hasText: name }) }).click();
};
const pause = async (page) => {
  await button(page, 'Pause').click();
  await heading(page, 'Paused.').waitFor();
  await settle(page);
};
const heading = (page, name) => page.getByRole('heading', { name, exact: true });

/** From Get set to the result screen, at the exercise's target tempo if asked. */
async function playGo(page, { tempo } = {}) {
  // Without a tempo to set there is nothing to catch, and at these speeds Get set may already be over.
  if (tempo) {
    await text(page, 'Get set').waitFor();
    await pause(page);
    while (Number(await page.locator('.tempo b').textContent()) < tempo) await button(page, 'Faster').click();
    await button(page, 'Carry on').click();
  }
  await heading(page, 'How was that?').waitFor();
}

const today = localDate();
const ago = (n) => addDays(today, -n);
/** Nine in the morning, so a slow run never crosses midnight. */
const nine = (date) => new Date(`${date}T09:00:00`);
/** Opens Today on this date, with the clock stopped. */
async function openOn(context, site, date = today) {
  const page = await context.newPage();
  await page.clock.setFixedTime(nine(date));
  await page.goto(site.url);
  await ready(page);
  return page;
}
const start = (page) => page.locator('.start').click();
const openShape = async (page, name) => {
  await button(page, 'Progress').click();
  await page.getByRole('button', { name: new RegExp(`^${name},`) }).click();
};
/** What Today says about each part: when, name and line. */
const parts = (page) =>
  page.locator('.parts li').evaluateAll((rows) =>
    rows.map((row) => [row.querySelector('small'), row.querySelector('div > b'), row.querySelector('p:last-child span')].map((e) => e.textContent).join(' / ').replaceAll('\u00a0', ' ')),
  );
const todaysKey = (page) => page.locator('.today h1').textContent();
/** Every exercise of these shapes at its target tempo and hidden, so one Clean earns a key. */
const atTarget = (...shapes) => (p) => {
  let now = p;
  for (const shape of shapes) {
    const exercises = Object.fromEntries(
      c.exercises.map(({ id, targetTempo }) => [
        id,
        { nextTempo: targetTempo, nearlies: 0, cleanKeys: [], bestClean: null, ...now.shapes[shape]?.exercises[id] },
      ]),
    );
    now = { ...now, shapes: { ...now.shapes, [shape]: { showing: false, pattern: 'A', keys: {}, masteredBefore: false, ...now.shapes[shape], exercises } } };
  }
  return now;
};
/** Plays goes, with the same answer to each, until the last one is saved. Gives back what each was. */
async function playGoes(page, count, result) {
  // Watched from before the tap and read in one look, as Get set is soon over at these speeds.
  const getSet = () =>
    page.waitForFunction(() => {
      const all = ['.bar b', '.bar span', '.get-set h1'].map((e) => document.querySelector(e)?.textContent);
      return all.every(Boolean) && all.join(', ');
    });
  const played = [];
  let watching = getSet();
  for (let i = 0; i < count; i++) {
    played.push((await (await watching).jsonValue()).replace(/\u00a0/g, ' '));
    await playOut(page);
    await answer(page, result);
    await page.locator('.saved').waitFor();
    if (i === count - 1) break;
    watching = getSet();
    await button(page, 'Next go').click();
  }
  return played;
}

/** From anywhere in a go to its result screen. */
const playOut = (page) => heading(page, 'How was that?').waitFor();

test('first open to a saved result, then a reload keeps it', async (site, browser) => {
  const context = await phone(browser, { installed: false, speed: FAST });
  const page = await context.newPage();
  await page.goto(site.url);
  await text(page, 'Put it on your home screen.').waitFor();
  await text(page, 'Ready for flight mode.').waitFor();
  await button(page, 'Use it in Safari for now').click();
  await text(page, "Today's key").waitFor();
  assert.equal(await todaysKey(page), 'G');
  assert.deepEqual(await parts(page), [
    "First / Major scale / Warm up in today's key",
    'Then, new shape / Minor scale / Key of E',
    'Then / In a song / Key of G, then E',
    'Last, new lick / Early Bird / Hear it first',
  ]);
  assert.equal(await page.locator('.nine').count(), 0, 'no marks before the first one');
  await button(page, 'Progress').click();
  await page.getByRole('button', { name: 'Minor scale, Not started', exact: true }).waitFor();
  assert.equal(await page.getByText('On now.').count(), 0);
  await button(page, 'Today').click();
  await start(page);
  // The first ever go. Hidden, it counts like any other.
  await button(page, 'Show me').waitFor();
  await settle(page);
  await button(page, 'Show me').click();
  await settle(page);
  await button(page, 'Hide the shape').click();
  await text(page, 'Shape hidden. This go can count.').waitFor();
  await button(page, "I'm ready").click();
  await page.getByText('1 at E string, fret 3, middle finger.').waitFor();
  await playGo(page);
  assert.equal(await saved(page).then((p) => p.goCount), 0, 'nothing is saved before a tap');
  await answer(page, 'Clean');
  await heading(page, 'Clean.').waitFor();
  await heading(page, 'Any order').waitFor();
  const before = await saved(page);
  assert.equal(before.goCount, 1);
  assert.equal(before.shapes.major.exercises.anyStart.nextTempo, 80);

  // Change result replaces it.
  await button(page, 'Change result').click();
  await answer(page, 'Not yet');
  await heading(page, 'Not yet.').waitFor();
  assert.equal((await saved(page)).goCount, 1);
  assert.equal((await saved(page)).shapes.major.exercises.anyStart.nextTempo, 60);

  await page.reload();
  await button(page, 'Use it in Safari for now').click();
  await button(page, 'Carry on').waitFor();
  assert.match((await parts(page))[0], /^Next \/ Major scale/);
  return context;
});

test('a shape is mastered in three keys on three dates, and fills a key each day', async (site, browser) => {
  const context = await seasoned(browser, site.url, { speed: 60 }, atTarget('major', 'minor')(settled()));
  // Every go Clean: six a day, and the key moves by itself.
  const days = [
    ['2026-03-01', 'G', 'E · Sits on the 6'],
    ['2026-03-02', 'D', 'D · Sits on the 6'],
    ['2026-03-03', 'A', 'A · Sits on the 6'],
  ];
  let page;
  for (const [i, [date, key, minorKey]] of days.entries()) {
    page = await openOn(context, site, date);
    assert.equal(await todaysKey(page), key);
    await start(page);
    const [major, minor] = [`Major scale, Key of ${key}`, `Minor scale, Key of ${minorKey}`];
    const songs = i < 2 ? 6 : 5;
    assert.deepEqual(
      await playGoes(page, songs, 'Clean'),
      [`${major}, Any start`, `${major}, Any order`, `${minor}, Any start`, `${minor}, Any order`, `${major}, In a song`, `${minor}, In a song`].slice(0, songs),
    );
    if (i === 2) break;
    await text(page, `${i + 1} of 3 keys`).waitFor();
    await text(page, 'Next, your lick').waitFor();
    await button(page, 'Done for today').click();
    await text(page, "Practice done. Today's key").waitFor();
    assert.equal(await page.getByText('About 13 minutes').count(), 0);
    // The practice counts without the lick, which is still there to play.
    await button(page, 'Carry on').waitFor();
    const { shapes, filledKeys } = await saved(page);
    assert.equal(filledKeys.length, i + 1);
    assert.equal(shapes.minor.exercises.inASong.cleanKeys.length, i + 1);
    await page.close();
  }
  // The Major scale first, part-way through the practice.
  const yours = page.locator('.won h1');
  assert.equal(await yours.innerText(), 'Major scale\nis yours.');
  await text(page, 'In a song. Key of A. 100 BPM.').waitFor();
  await button(page, 'Next go').click();
  await playGoes(page, 1, 'Clean');
  assert.equal(await yours.innerText(), 'Minor scale\nis yours.');
  await text(page, '2 of 6 shapes are yours.').waitFor();
  await heading(page, 'Early Bird').waitFor();
  // Changing the answer takes it away, and brings it back.
  await button(page, 'Change result').click();
  await answer(page, 'Nearly');
  await heading(page, 'Nearly.').waitFor();
  await button(page, 'Change result').click();
  await answer(page, 'Clean');
  assert.equal(await yours.innerText(), 'Minor scale\nis yours.');
  await button(page, 'Done for today').click();
  await button(page, 'Progress').click();
  await page.getByRole('button', { name: 'Minor scale, Yours, in every key, on now' }).waitFor();
  await page.getByRole('img', { name: '3 of 12 keys filled: G, A, D.' }).waitFor();
  await page.close();

  // The next day starts the next shape, and a miss takes nothing back.
  page = await openOn(context, site, '2026-03-04');
  assert.equal((await parts(page))[1], 'Then, new shape / Major pentatonic / See it first');
  await start(page);
  await playGoes(page, 1, 'Not yet');
  await text(page, 'Still mastered').waitFor();
  assert.equal((await saved(page)).shapes.major.exercises.anyStart.cleanKeys.length, 3);
  return context;
});

test('the last key fills the ring, once', async (site, browser) => {
  let p = atTarget('major')(settled());
  c.keyOrder.slice(0, 11).forEach((key, i) => (p = goIn(p, 'major', key, 'anyOrder', ago(20 - i))));
  const context = await seasoned(browser, site.url, { speed: 60 }, { ...p, practice: null });
  const page = await openOn(context, site);
  assert.equal(await todaysKey(page), 'G flat');
  assert.equal((await parts(page))[0], 'First / Major scale / 11 of 12 keys filled');
  await start(page);
  await playGoes(page, 2, 'Clean');
  await heading(page, 'All 12 keys.').waitFor();
  await page.getByRole('img', { name: /^12 of 12 keys filled: F, G flat, G, / }).waitFor();
  await button(page, 'Done for today').click();
  assert.equal((await parts(page))[0], 'Done / Major scale / All 12 keys filled');
  await button(page, 'Progress').click();
  await text(page, 'The Major scale is yours anywhere on the neck.').waitFor();
  return context;
});

test('changing key and shape, before a practice and part-way through', async (site, browser) => {
  const context = await seasoned(browser, site.url, { speed: 60 }, atTarget('major')(settled()));
  const page = await openOn(context, site);
  await button(page, 'Change key').click();
  assert.equal(await page.locator('.big-keys button').count(), 12);
  await page.getByRole('button', { name: 'D flat', exact: true }).click();
  assert.equal(await todaysKey(page), 'D flat');
  await button(page, 'Change shape').click();
  await text(page, 'The Major scale is in every practice.').waitFor();
  await page.getByRole('button', { name: /^Blues scale, Not started/ }).click();
  assert.deepEqual(await parts(page), [
    "First / Major scale / Warm up in today's key",
    'Then, new shape / Blues scale / See it first',
    'Then / In a song / Both shapes together',
    'Last, new lick / Early Bird / Hear it first',
  ]);
  await start(page);
  await playGoes(page, 2, 'Clean');
  await button(page, 'Done for today').click();
  await button(page, 'Go again').click();
  await text(page, 'Get set').waitFor();
  await pause(page);
  await button(page, 'Finish here').click();
  // Picked by hand, a key keeps its open strings. What is done stays done.
  await button(page, 'Change key').click();
  await page.getByRole('button', { name: 'G', exact: true }).click();
  await button(page, 'Change shape').click();
  await page.getByRole('button', { name: /^Minor scale, Not started/ }).click();
  assert.deepEqual(await parts(page), [
    'Done / Major scale / 1 of 12 keys filled',
    'Next, new shape / Minor scale / Open strings',
    'Then / In a song / Both shapes together',
    'Last, new lick / Early Bird / Hear it first',
  ]);
  await button(page, 'Carry on').click();
  await page.getByText('Low 6 at open E string, no finger.').waitFor();
  const p = await saved(page);
  assert.equal(p.goCount, 2);
  assert.deepEqual(p.filledKeys, ['Db']);
  // Back changes nothing.
  await pause(page);
  await button(page, 'Finish here').click();
  await button(page, 'Change key').click();
  await button(page, 'Today').click();
  assert.equal(await todaysKey(page), 'G');
  return context;
});

test('a stalled shape: ignore it, stay, or swap', async (site, browser) => {
  let stuck = settled();
  for (let i = 4; i > 0; i--) [stuck] = playDay(stuck, ago(i), () => 'nearly');
  const context = await seasoned(browser, site.url, { speed: 60 }, stuck);
  const asks = (page) => page.getByText('Minor scale: no progress for a few days. Try another shape for a bit?');
  const page = await openOn(context, site);
  await asks(page).waitFor();
  assert.equal(await button(page, 'Change key').count(), 0, 'one thing at a time');
  // Start works without an answer, and that is that for today.
  await start(page);
  await playGoes(page, 1, 'Nearly');
  await button(page, 'Done for today').click();
  await button(page, 'Change key').waitFor();
  assert.equal(await asks(page).count(), 0);
  await page.close();
  // It asks again the next day.
  const next = await openOn(context, site, addDays(today, 1));
  await asks(next).waitFor();
  await button(next, 'Try Major pentatonic').click();
  assert.match((await parts(next))[1], /Major pentatonic \/ See it first/);
  assert.equal(await asks(next).count(), 0);
  const swapped = await saved(next);
  assert.equal(swapped.chosenShape, 'pentatonic');
  assert.deepEqual(swapped.shapes.minor, stuck.shapes.minor, 'the stalled shape keeps what it had');
  await context.close();

  const other = await seasoned(browser, site.url, {}, stuck);
  const staying = await openOn(other, site);
  await button(staying, 'Stay with this one').click();
  await button(staying, 'Change key').waitFor();
  // Choices save in the background, so give this one time to land before cutting the page off.
  for (let i = 0; i < 100 && (await saved(staying)).run; i++) await staying.waitForTimeout(50);
  await staying.reload();
  await button(staying, 'Change key').waitFor();
  assert.match((await parts(staying))[1], /Minor scale/);
  return other;
});

test('a return visit keeps the shape, whatever the result', async (site, browser) => {
  const p = { ...withMastered(settled(), 'major', 'majorFromTwo'), practiceDays: 4, lastPractised: ago(1) };
  const context = await seasoned(browser, site.url, { speed: 60 }, p);
  const page = await openOn(context, site);
  assert.equal((await parts(page))[1], 'Then, back to / Major from the 2 / Keep it fresh.');
  await start(page);
  await playGoes(page, 2, 'Clean');
  await text(page, 'Next, back to').waitFor();
  await button(page, 'Next go').click();
  await playGoes(page, 1, 'Not yet');
  await text(page, 'Still mastered').waitFor();
  await page.getByText('This one stays yours.').waitFor();
  await button(page, 'Next go').click();
  await playGoes(page, 3, 'Nearly');
  await text(page, 'Next, your lick').waitFor();
  await button(page, 'Done for today').click();
  await button(page, 'Progress').click();
  await page.getByRole('button', { name: 'Major from the 2, Yours, in every key, on now' }).waitFor();
  return context;
});

test('Sits on the 6 comes once before the first go, and again from its buttons', async (site, browser) => {
  const explained = explain(noProgress(), 'anyStart', 'anyOrder', 'inASong');
  const go = (key, exercise) => ({ shape: 'major', key, exercise, cleanKey: false });
  const ready = startPractice(c, chooseKey(c, explained, today, 'Eb'), today);
  const p = { ...ready, practice: { ...ready.practice, goes: [go('Eb', 'anyStart'), go('Eb', 'anyOrder'), go('Eb', 'anyOrder')] } };
  const context = await seasoned(browser, site.url, {}, p);
  const page = await openOn(context, site);
  const meaning = page.getByText('Here, "Key of E flat" always means E flat is the 1.');

  // From Today. Reading it is not the first time.
  await button(page, 'Sits on the 6').click();
  await meaning.waitFor();
  assert.equal(await text(page, 'New shape').count(), 0);
  await settle(page);
  await button(page, 'Back to Today').click();
  await openShape(page, 'Blues scale');
  await button(page, 'One key higher').click();
  await button(page, 'Sits on the 6').click();
  await page.getByText('Here, "Key of E" always means E is the 1.').waitFor();
  await settle(page);
  await button(page, 'Done').click();
  await heading(page, 'Blues scale').waitFor();
  await page.getByText('Key of E', { exact: true }).waitFor();
  await button(page, 'Progress').click();
  await button(page, 'Today').click();
  assert.deepEqual((await saved(page)).explained, explained.explained);

  // Before the first go. Nothing starts by itself, a double tap on Start presses nothing, and Back keeps it for next time.
  await start(page);
  await text(page, 'New shape').waitFor();
  await button(page, "I'm ready").click({ timeout: 300 }).catch(() => {});
  await meaning.waitFor();
  await page.waitForTimeout(1500);
  assert.equal(await text(page, 'Get set').count(), 0);
  await button(page, 'Back').click();
  await start(page);
  await text(page, 'New shape').waitFor();
  await settle(page);
  await button(page, "I'm ready").click();
  await page.getByText('Low 6 at A string, fret 3, index finger.').waitFor();
  // Four seconds, as the screen took the place of the long wait.
  await page.locator('.count.big .on').waitFor({ timeout: 6500 });
  assert.ok((await saved(page)).explained.includes('sitsOnTheSix'));
  await pause(page);
  await button(page, 'Finish here').click();
  await button(page, 'Carry on').click();
  await text(page, 'Get set').waitFor();
  await context.close();

  // On a return visit the words still come once, but the shape isn't new.
  const known = chooseKey(c, chooseShape(c, withMastered(explained, 'minor'), today, 'minor'), today, 'Eb');
  const visit = await seasoned(browser, site.url, {}, { ...known, practice: { ...known.practice, goes: p.practice.goes } });
  const back = await openOn(visit, site);
  await start(back);
  await button(back, "I'm ready").waitFor();
  await back.getByText('Here, "Key of E flat" always means E flat is the 1.').waitFor();
  assert.equal(await text(back, 'New shape').count(), 0);
  return visit;
});

test('In a song says which root to play, on every phone', async (site, browser) => {
  const contexts = [];
  const FIVE_SIX = ['5 chord: play the high 5.', '6 chord: play the high 6.'];
  const cases = [
    ['pentatonic', 'A', FIVE_SIX, ['1', '6', '2', '5'], ['1', 'high 6', '2', 'high 5']],
    ['majorFromTwo', 'C', ['2 chord: play the low 2.'], ['2', '4', '1', '5'], ['low 2', '4', '1', '5']],
    ['minorFromThree', 'C', ['3 chord: play the low 3.'], ['6', '4', '2', '3'], ['6', '4', '2', 'low 3']],
    ['blues', 'A', [], ['6', '2', '6', '3'], ['low 6', '2', 'low 6', '3']],
  ];
  const check = async ([viewport, showing]) => {
    for (const [shape, pattern, lines, chords, roots] of cases) {
      let p = chooseShape(c, chooseKey(c, settled(), today, 'Gb'), today, shape);
      const go = (shape, exercise) => ({ shape, key: 'Gb', exercise, cleanKey: false });
      const goes = ['major', shape].flatMap((s) => [go(s, 'anyStart'), go(s, 'anyOrder'), go(s, 'anyOrder')]);
      p = { ...p, practice: { ...p.practice, goes: [...goes, go('major', 'inASong')] } };
      p = { ...p, shapes: { ...p.shapes, [shape]: { showing, pattern, keys: { Gb: 1 }, masteredBefore: false, exercises: {} } } };
      const context = await seasoned(browser, site.url, { viewport, speed: 25 }, p);
      contexts.push(context);
      const page = await openOn(context, site);
      // Watched from before the tap and all read at once, as the fast clock soon moves on.
      const watching = page.waitForFunction(
        () => {
          const s = document.querySelector('.screen');
          if (!s.querySelector('.get-set')) return null;
          return {
            said: [...s.querySelectorAll('.roots span')].map((e) => e.textContent.trim()),
            over: [s.scrollHeight - s.clientHeight, s.scrollWidth - s.clientWidth],
            neck: s.querySelector('.neck').clientHeight,
          };
        },
        null,
        { polling: 'raf' },
      );
      await start(page);
      const { said, over, neck } = await (await watching).jsonValue();
      const where = `${shape}, ${showing ? 'showing' : 'hidden'}, at ${viewport.width} x ${viewport.height}`;
      assert.deepEqual(said, lines, where);
      assert.deepEqual(over, [0, 0], where);
      assert.ok(neck >= (showing ? 140 : 115), `the neck is ${neck} high for ${where}`);
      await playGo(page);
      const steps = await page.locator('.called .step').evaluateAll((all) =>
        all.map((step) => [...step.querySelectorAll('[role=img]')].map((e) => e.getAttribute('aria-label'))),
      );
      assert.deepEqual(steps.map((step) => step.slice(0, 2)), chords.map((chord, i) => [`${chord} chord`, `note ${roots[i]}`]), where);
      assert.ok(steps.every((step) => step.length === 4), 'then the two walk notes');
    }
  };
  await Promise.all([IPHONE, MINI_IPHONE, SMALL_IPHONE].flatMap((phone) => [[phone, true], [phone, false]]).map(check));
  return { errors: contexts.flatMap((context) => context.errors) };
});

/** Writes the saved record from a page that is already open, as another tab would. */
const writeRecord = (page, record) =>
  page.evaluate(
    (record) =>
      new Promise((resolve) => {
        const open = indexedDB.open('lowdown', 1);
        open.onsuccess = () => {
          const tx = open.result.transaction('saved', 'readwrite');
          tx.objectStore('saved').put(record, 'progress');
          tx.oncomplete = () => (open.result.close(), resolve());
        };
      }),
    record,
  );
/** The name of everything in the store. */
const storedNames = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('lowdown', 1);
        open.onsuccess = () => {
          const get = open.result.transaction('saved').objectStore('saved').getAllKeys();
          get.onsuccess = () => (open.result.close(), resolve(get.result));
        };
      }),
  );

// One test for each way an old page can write. Another tab has updated lowdown and saved in a newer format.
const UPDATED = 'lowdown has been updated. Close it, then open it again.';
const TOLD = `${UPDATED} Your saved results are safe.`;
const newerRecord = { version: CURRENT_VERSION + 1, progress: { ...settled(), goCount: 500, licks: { first: 'learnt' } } };
const toldOnToday = async (page) => {
  await text(page, TOLD).waitFor();
  assert.equal(await page.locator('.start').isDisabled(), true);
};
const oldTab = (name, { before, act, told = toldOnToday }) =>
  test(`an old tab never saves over newer results: ${name}`, async (site, browser) => {
    const context = await seasoned(browser, site.url, { speed: 60 });
    const page = await openOn(context, site);
    await before?.(page);
    const other = await openOn(context, site);
    await writeRecord(other, newerRecord);
    await act(page);
    await page.waitForTimeout(500);
    assert.deepEqual(await savedRecord(other), newerRecord);
    assert.deepEqual(await storedNames(other), ['progress'], 'nothing is moved or copied');
    await told(page);
    // Opened again before the new version is here, it still says so, and offers nothing that saves.
    await page.reload();
    await text(page, TOLD).waitFor();
    assert.equal(await page.locator('.start').isDisabled(), true);
    assert.equal(await button(page, 'Change key').count(), 0);
    await button(page, 'Progress').click();
    await text(page, TOLD).waitFor();
    for (const name of ['Try again', 'Restore a backup', 'Restore', 'Save backup']) assert.equal(await button(page, name).count(), 0);
    assert.deepEqual(await savedRecord(other), newerRecord);
    return context;
  });
oldTab('a result', {
  before: async (page) => {
    await start(page);
    await heading(page, 'How was that?').waitFor();
  },
  act: (page) => answer(page, 'Clean'),
  told: async (page) => {
    await text(page, `That didn't save. ${UPDATED}`).waitFor();
    assert.equal(await button(page, 'Try again').count(), 0);
    assert.equal(await page.locator('.rate').count(), 0);
  },
});
oldTab('a lick result', {
  before: async (page) => {
    await writeRecord(page, toSaved(withLick('earlyBird', AT_BASS)(songsDone())));
    await page.reload();
    await playLick(page);
    await heading(page, 'How was that?').waitFor();
  },
  act: (page) => answer(page, 'Clean'),
  told: (page) => text(page, `That didn't save. ${UPDATED}`).waitFor(),
});
oldTab('a change of lick', {
  before: (page) => button(page, 'Change lick').click(),
  act: (page) => page.getByRole('button', { name: /^Hallway/ }).click(),
});
// Told before the practice, not after playing it for nothing.
oldTab('Start', { act: start });
oldTab('a choice', {
  before: (page) => button(page, 'Change key').click(),
  act: (page) => page.getByRole('button', { name: /^G flat/ }).click(),
});
oldTab('a restore', {
  before: async (page) => {
    await button(page, 'Progress').click();
    const buffer = Buffer.from(JSON.stringify({ app: 'lowdown', savedAt: new Date().toISOString(), ...toSaved(settled()) }));
    await page.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer });
  },
  act: (page) => button(page, 'Replace').click(),
  told: async (page) => {
    await text(page, TOLD).waitFor();
    assert.equal(await page.getByText('Your phone may be full').count(), 0);
  },
});

test('results that do not load can be tried again from Progress', async (site, browser) => {
  const context = await phone(browser);
  await seed(context, site.url, { version: 1, progress: { broken: true } });
  const page = await openOn(context, site);
  await button(page, 'Progress').click();
  await button(page, 'Try again').click();
  await text(page, "Your results didn't load.").waitFor();
  assert.equal(await page.locator('.shape-row').count(), 0);
  await writeRecord(page, toSaved(settled()));
  await button(page, 'Try again').click();
  await page.locator('.shape-row').first().waitFor();
  assert.equal(await text(page, "Your results didn't load.").count(), 0);
  return context;
});

test('one shape moves along the neck, and Practise this one plays it there', async (site, browser) => {
  const context = await seasoned(browser, site.url, { speed: 60 });
  const page = await openOn(context, site);
  await openShape(page, 'Major from the 2');
  const neck = () => page.locator('.neck svg').getAttribute('aria-label');
  const dots = () => page.locator('.neck .arrive, .neck g[transform]').evaluateAll((all) => all.length);
  await page.getByText('Key of G', { exact: true }).waitFor();
  await text(page, "Today's key").waitFor();
  const before = await neck();
  // Twelve steps up is the whole way round, and back where it began.
  const seen = [];
  for (let i = 0; i < 12; i++) {
    await button(page, 'One key higher').click();
    seen.push((await page.locator('.stepper div > b').textContent()).replaceAll('\u00a0', ' ').replace('Key of ', ''));
    assert.equal(await dots(), 8);
  }
  assert.deepEqual(seen, ['A flat', 'A', 'B flat', 'B', 'C', 'D flat', 'D', 'E flat', 'E', 'F', 'G flat', 'G']);
  assert.equal(await neck(), before);
  for (let i = 0; i < 5; i++) await button(page, 'One key lower').click();
  await text(page, 'Open strings here').waitFor();
  assert.match(await neck(), /open/);
  await button(page, 'Hidden').click();
  await text(page, 'Best is your fastest Clean go.').waitFor();
  await button(page, 'Practise this one').click();
  // Open strings, new to the hand, so the shape shows whatever its setting.
  assert.equal(await pill(page), 'Showing');
  const played = await playGoes(page, 1, 'Nearly');
  assert.deepEqual(played, ['Major from the 2, Key of D, Any start']);
  await button(page, 'Done for today').click();
  assert.equal(await todaysKey(page), 'D');
  assert.deepEqual(await parts(page), [
    'Done / Major from the 2 / 0 of 9 done',
    'Not today / Major scale / 0 of 12 keys filled',
    'Not today / In a song / Both shapes together',
    'Not today / Early Bird / Hear it first',
  ]);
  assert.equal((await saved(page)).chosenShape, 'majorFromTwo');
  return context;
});

/** Exactly what the first release saved on a real phone. Never edit it. */
const FIRST_RELEASE = {
  version: 1,
  progress: {
    goCount: 1,
    practiceDays: 1,
    lastPractised: '2026-03-01',
    boxes: {
      'home:G': {
        showing: false,
        lastGo: 1,
        pattern: 'A',
        exercises: { anyStart: { nextTempo: 100, nearlies: 0, cleanDays: ['2026-03-01'], bestClean: 100 } },
      },
    },
    practice: {
      date: '2026-03-01',
      box: 'home:G',
      goes: [{ exercise: 'anyStart', result: 'clean', countedClean: true }],
      done: true,
    },
    last: {
      go: { box: 'home:G', exercise: 'anyStart', tempo: 100, shapeShown: false, result: 'clean', date: '2026-03-01' },
      before: { practiceDays: 0, lastPractised: null, practice: null, box: null },
    },
  },
};
const ABOUT = "Play your bass along with the drums. lowdown can't hear you. After 16 bars, you say how it went.";
const WONT_COUNT = "The shape is showing for this first go, so it won't count towards mastered.";
const pill = (page) => page.locator('.bar .pill').textContent();
/** Old records the app has put to one side. */
const keptCopies = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('lowdown', 1);
        open.onsuccess = () => {
          const range = IDBKeyRange.bound('version-', 'version-\uffff');
          const get = open.result.transaction('saved').objectStore('saved').getAll(range);
          get.onsuccess = () => (open.result.close(), resolve(get.result));
        };
      }),
  );

test('weeks of results from the third release survive the update, with licks added beside them', async (site, browser) => {
  const record = JSON.parse(readFileSync(new URL('../src/storage/fixtures/version-3.json', import.meta.url)));
  const context = await phone(browser, { speed: 60 });
  await seed(context, site.url, record);
  // A practice was stopped part-way through, on this day.
  const page = await openOn(context, site, record.progress.practice.date);
  await button(page, 'Go again').waitFor();
  assert.equal(await heading(page, "What's changed").count(), 0);
  const now = await savedRecord(page);
  assert.equal(now.version, CURRENT_VERSION);
  const { licks, ...rest } = now.progress;
  assert.deepEqual(rest, record.progress);
  assert.deepEqual(licks, { each: {}, chosen: null, waiting: [], goCount: 0, today: null, last: null });
  assert.deepEqual(await keptCopies(page), [record], 'the old record is kept as it was');
  await start(page);
  await playGoes(page, 1, 'Nearly');
  const after = await saved(page);
  assert.equal(after.goCount, record.progress.goCount + 1);
  assert.deepEqual(after.filledKeys, record.progress.filledKeys);
  assert.deepEqual(await keptCopies(page), [record]);
  return context;
});

const RELEASES = { first: 'version-1', second: 'version-2' };
const OLD_NAMES = /\b(Home|Basement|Next Door|Garage|Five-note)\b/;
for (const [name, file] of Object.entries(RELEASES))
  test(`weeks of results from the ${name} release survive the update`, async (site, browser) => {
    const record = JSON.parse(readFileSync(new URL(`../src/storage/fixtures/${file}.json`, import.meta.url)));
    const wanted = readSaved(record);
    const context = await phone(browser, { speed: 60 });
    await seed(context, site.url, record);
    const date = addDays(record.progress.lastPractised, 1);
    let page = await openOn(context, site, date);
    await heading(page, "What's changed").waitFor();
    await text(page, c.howThisWorks.day).waitFor();
    await text(page, "Everything you've earned came with you.").waitFor();
    assert.deepEqual(await savedRecord(page), JSON.parse(JSON.stringify(toSaved(wanted))));
    assert.deepEqual(await keptCopies(page), [record], 'the old record is kept as it was');
    // Closed before Got it, it comes back.
    await page.close();
    page = await openOn(context, site, date);
    await heading(page, "What's changed").waitFor();
    await settle(page);
    await button(page, 'Got it').click();
    await page.locator('.today').waitFor();
    assert.match((await parts(page))[0], new RegExp(`${wanted.filledKeys.length} of 12 keys filled`));
    const body = () => page.locator('.screen').innerText();
    assert.doesNotMatch(await body(), OLD_NAMES);
    await button(page, 'Progress').click();
    assert.doesNotMatch(await body(), OLD_NAMES);
    const state = name === 'first' ? '7 of 9 done' : 'Yours, in every key';
    await page.getByRole('button', { name: new RegExp(`^Major scale, ${state}`) }).click();
    await text(page, 'Any order').waitFor();
    if (name === 'second') {
      assert.equal(await page.getByRole('img', { name: /^3 of 3 keys/ }).count(), 3);
      // Every solid mark has a key or a tick in it.
      const empty = (marks) => marks.filter((mark) => !mark.textContent && !mark.querySelector('svg')).length;
      assert.equal(await page.locator('.key-marks .on').evaluateAll(empty), 0);
    }
    assert.doesNotMatch(await body(), OLD_NAMES);
    await button(page, 'Progress').click();
    await button(page, 'Today').click();
    await page.reload();
    await page.locator('.today').waitFor();
    assert.equal(await heading(page, "What's changed").count(), 0, 'only once');
    // The first go. How this works is not shown again to anyone who has seen it.
    await start(page);
    if (name === 'first') {
      await text(page, ABOUT).waitFor();
      await throughHow(page);
    }
    await playGoes(page, 1, 'Nearly');
    const after = await saved(page);
    assert.equal(after.goCount, wanted.goCount + 1);
    assert.deepEqual(after.filledKeys, wanted.filledKeys);
    assert.deepEqual(after.shapes.minor, wanted.shapes.minor);
    assert.deepEqual(await keptCopies(page), [record]);
    return context;
  });

test('a phone too full to convert the old results still opens them, and keeps them', async (site, browser) => {
  const record = JSON.parse(readFileSync(new URL('../src/storage/fixtures/version-2.json', import.meta.url)));
  const context = await phone(browser);
  await seed(context, site.url, record);
  await context.addInitScript(() => {
    const { put } = IDBObjectStore.prototype;
    window.full = true;
    IDBObjectStore.prototype.put = function (...args) {
      if (window.full) throw new DOMException('full', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
  const page = await openOn(context, site);
  await settle(page);
  await button(page, 'Got it').click();
  await button(page, 'Progress').click();
  await page.getByRole('button', { name: /^Minor scale, Yours, in every key/ }).waitFor();
  assert.deepEqual(await savedRecord(page), record);
  await page.evaluate(() => (window.full = false));
  await button(page, 'Today').click();
  await button(page, 'Change key').click();
  await page.getByRole('button', { name: /^C\b/ }).click();
  await page.waitForTimeout(300);
  assert.equal((await savedRecord(page)).version, CURRENT_VERSION);
  assert.deepEqual(await keptCopies(page), [record]);
  return context;
});

test('showing the shape at any point stops a go counting', async (site, browser) => {
  const context = await seasoned(browser, site.url, { speed: 20 });
  const page = await context.newPage();
  await page.goto(site.url);
  await button(page, 'Start').click();
  await pause(page);
  for (let i = 0; i < 3; i++) await button(page, 'Faster').click();
  await button(page, 'Carry on').click();
  await page.locator('.playing').waitFor();
  await pause(page);
  await page.locator('.show-shape').click();
  await page.locator('.neck').waitFor();
  await page.locator('.show-shape', { hasText: 'Hide it again' }).click();
  await button(page, 'Carry on').click();
  await page.locator('.playing .pill', { hasText: 'Showing' }).waitFor();
  assert.equal(await page.locator('.neck').count(), 0);
  await heading(page, 'How was that?').waitFor();
  await answer(page, 'Clean');
  await text(page, 'Next time, hidden.').waitFor();
  assert.deepEqual((await saved(page)).shapes.major.exercises.anyStart, {
    nextTempo: 100,
    nearlies: 0,
    cleanKeys: [],
    bestClean: null,
  });
  return context;
});

test('backup, then restore on a clean phone', async (site, browser) => {
  const context = await seasoned(browser, site.url, { speed: FAST });
  const page = await context.newPage();
  await page.goto(site.url);
  await button(page, 'Start').click();
  await playGo(page);
  await answer(page, 'Clean');
  await button(page, 'Done for today').click();
  await button(page, 'Progress').click();
  const downloading = page.waitForEvent('download');
  await button(page, 'Save backup').click();
  const buffer = readFileSync(await (await downloading).path());
  await text(page, 'Backup saved.').waitFor();
  const original = await saved(page);
  await context.close();

  const other = await phone(browser);
  const clean = await other.newPage();
  await clean.goto(site.url);
  await button(clean, 'Progress').click();
  const picker = clean.locator('input[type=file]');
  await picker.setInputFiles({ name: 'photo.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  const wrong = text(clean, "That isn't a lowdown backup. Nothing changed.");
  await wrong.waitFor();
  // The message and both buttons are clear of the tabs.
  const tabs = await clean.locator('.nav').boundingBox();
  for (const part of [wrong, button(clean, 'Save backup'), button(clean, 'Restore')]) {
    const { y, height } = await part.boundingBox();
    assert.ok(y > 47 && y + height <= tabs.y, `${y} to ${y + height}, with the tabs at ${tabs.y}`);
  }
  const upload = { name: 'b.json', mimeType: 'application/json', buffer };
  await picker.setInputFiles(upload);
  await button(clean, "Keep what's here").click();
  await clean.getByRole('button', { name: 'Major scale, Start here' }).waitFor();
  await picker.setInputFiles(upload);
  await button(clean, 'Replace').click();
  await text(clean, 'Your progress is back.').waitFor();
  assert.deepEqual(await saved(clean), original);
  await clean.reload();
  await button(clean, 'Progress').click();
  await clean.getByRole('button', { name: 'Major scale, 0 of 9 done' }).waitFor();
  return other;
});

test('a full practice with the network off, from a cold open', async (site, browser) => {
  const context = await seasoned(browser, site.url, { speed: FAST });
  const first = await context.newPage();
  await first.goto(site.url);
  await first.evaluate(() => navigator.serviceWorker.ready);
  await first.close();
  site.up = false;
  await context.setOffline(true);
  const page = await context.newPage();
  await page.goto(site.url);
  await button(page, 'Start').click();
  const [major, minor] = ['Major scale, Key of G', 'Minor scale, Key of E · Sits on the 6'];
  assert.deepEqual(await playGoes(page, 8, 'Nearly'), [
    `${major}, Any start`,
    `${major}, Any order`,
    `${major}, Any order`,
    `${minor}, Any start`,
    `${minor}, Any order`,
    `${minor}, Any order`,
    `${major}, In a song`,
    `${minor}, In a song`,
  ]);
  await text(page, 'Next, your lick').waitFor();
  assert.ok(await page.evaluate(() => document.fonts.check('700 40px DynaPuff') && document.fonts.check('18px Outfit')));
  await page.reload();
  await text(page, "Practice done. Today's key").waitFor();
  return context;
});

// A new version is told apart by its base path: whichever one this build doesn't use.
const pinned = readFileSync(join(DIST, 'index.html'), 'utf8').includes('src="/lowdown/');
const newBase = pinned ? './' : '/lowdown/';
const newScript = `script[src^="${newBase}assets/"]`;
let newVersion;
/** Builds the new version once, and gives its folder. */
const buildNewVersion = () =>
  (newVersion ??= (async () => {
    const folder = mkdtempSync(join(tmpdir(), 'lowdown-v2-'));
    await promisify(execFile)('npx', ['vite', 'build', '--outDir', folder, '--emptyOutDir'], {
      env: { ...process.env, BASE_PATH: newBase },
    });
    return folder;
  })());
/** Has the open app download whatever the site now serves. */
const download = (page) =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration.update();
    while (!registration.waiting) await new Promise((r) => setTimeout(r, 50));
  });

test('the recordings for licks are saved for offline, and never hold up the first screen', async (site, browser) => {
  const context = await phone(browser);
  const page = await context.newPage();
  const asked = [];
  // By the page itself. The service worker saves them later, in the background.
  page.on('request', (r) => r.url().endsWith('.mp3') && !r.serviceWorker() && asked.push(r.url()));
  await page.goto(site.url);
  await page.locator('.start').waitFor();
  await page.evaluate(() => navigator.serviceWorker.ready);
  assert.deepEqual(asked, []);
  await context.setOffline(true);
  const found = await page.evaluate(async () => {
    const urls = [];
    for (const name of await caches.keys()) urls.push(...(await (await caches.open(name)).keys()).map((r) => r.url));
    const [url] = urls.filter((u) => u.endsWith('.mp3'));
    const bytes = await (await fetch(url)).arrayBuffer();
    return { size: bytes.byteLength, seconds: (await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(bytes)).duration };
  });
  assert.equal(found.size, recordings.bytes);
  assert.ok(found.seconds > recordings.seconds, `${found.seconds} seconds`);
  return context;
});

test('an update waits for the next open, and never stops a go', async (site, browser) => {
  const folder = await buildNewVersion();
  const isNew = (page) => page.evaluate((script) => Boolean(document.querySelector(script)), newScript);
  const context = await seasoned(browser, site.url);
  const page = await context.newPage();
  await page.goto(site.url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await button(page, 'Start').click();
  await page.locator('.count.big .on').waitFor();
  site.folder = folder;
  await page.evaluate(() => (window.stillHere = true));
  await download(page);
  await page.locator('.playing').waitFor();
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => window.stillHere), true);
  await pause(page);
  await button(page, 'Finish here').click();
  await text(page, 'New version ready. It loads next time you open.').waitFor();
  assert.equal(await isNew(page), false);
  await page.close();
  const next = await context.newPage();
  await next.goto(site.url);
  await next.waitForFunction((script) => document.querySelector(script) && document.querySelector('.today'), newScript);
  assert.equal(await text(next, 'New version ready. It loads next time you open.').count(), 0);
  return context;
});

test('a half-finished deploy never replaces the saved app', async (site, browser) => {
  const context = await phone(browser);
  const page = await context.newPage();
  await page.goto(site.url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  const bad = mkdtempSync(join(tmpdir(), 'lowdown-bad-'));
  execFileSync('cp', ['-r', `${site.folder}.`, bad]);
  // A new worker that expects a file the server does not have yet.
  execFileSync('sed', ['-i', 's/icons\\/icon-192.png/icons\\/not-here.png/', join(bad, 'sw.js')]);
  site.folder = bad;
  const outcome = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration.update().catch(() => {});
    const worker = registration.installing;
    while (worker && worker.state === 'installing') await new Promise((r) => setTimeout(r, 50));
    return { worker: worker?.state, waiting: Boolean(registration.waiting), active: Boolean(registration.active) };
  });
  assert.deepEqual(outcome, { worker: 'redundant', waiting: false, active: true });
  site.up = false;
  await page.reload();
  await button(page, 'Start').waitFor();
  context.errors.length = 0; // The missing file logs an error, as it should.
  return context;
});

test('every link in the page works at /lowdown/, and launch images stay out of the offline download', async (site, browser) => {
  const context = await phone(browser);
  const page = await context.newPage();
  await page.goto(site.url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  const links = await page.evaluate(() =>
    [...document.querySelectorAll('link[href], script[src]')].map((e) => ({ rel: e.rel, media: e.media, url: e.href ?? e.src })),
  );
  const manifest = links.find((l) => l.rel === 'manifest').url;
  for (const { src } of (await (await fetch(manifest)).json()).icons) links.push({ rel: 'icon', url: new URL(src, manifest).href });
  for (const { url } of links) {
    assert.ok(url.startsWith(site.url), url);
    assert.equal((await fetch(url)).status, 200, url);
  }
  assert.deepEqual(
    links.filter((l) => l.rel === 'apple-touch-startup-image').map((l) => [l.media, l.url]),
    launchScreens.map((s) => [launchMedia(s), site.url + launchImage(s)]),
  );
  const kept = await page.evaluate(async () => {
    const [name] = await caches.keys();
    return (await (await caches.open(name)).keys()).map((r) => r.url);
  });
  assert.ok(kept.length > 5);
  assert.deepEqual(kept.filter((url) => url.includes('/launch/')), []);
  return context;
});

test('each iPhone picks one launch image, and the first paint matches it', async (site, browser) => {
  let context;
  for (const screen of launchScreens) {
    const { width, height, scale } = screen;
    context = await phone(browser, { viewport: { width, height }, screen: { width, height }, deviceScaleFactor: scale });
    const page = await context.newPage();
    // Hold the app's code back, as if the phone were slow.
    let release;
    const held = new Promise((resolve) => (release = resolve));
    await page.route('**/assets/*.js', async (route) => (await held, route.continue()));
    await page.goto(site.url, { waitUntil: 'commit' });
    await page.locator('#splash .wordmark').waitFor();
    const chosen = await page.evaluate(() =>
      [...document.querySelectorAll('link[rel=apple-touch-startup-image]')].filter((l) => matchMedia(l.media).matches).map((l) => l.href),
    );
    assert.deepEqual(chosen, [site.url + launchImage(screen)]);
    const image = readFileSync(join(DIST, launchImage(screen)));
    const apart = await pixelsApart(page, image, await page.screenshot());
    assert.ok(apart < 20, `${screen.phones}: ${apart} pixels differ. Run the launch-images script again`);
    release();
    await page.locator('.today').waitFor();
    await page.locator('#splash').waitFor({ state: 'detached' });
    assert.deepEqual(context.errors, []);
    if (screen !== launchScreens.at(-1)) await context.close();
  }
  return context;
});

test('the splash stays until progress has loaded, then goes at once', async (site, browser) => {
  const context = await phone(browser);
  await context.addInitScript(() => {
    const { open } = IDBFactory.prototype;
    window.letGo = null;
    IDBFactory.prototype.open = function (...args) {
      const real = open.apply(this, args);
      if (window.letGo) return real;
      let ready;
      // Hand the answer over only when the test says so.
      window.letGo = () => ready();
      return new Proxy(real, {
        get: (_, key) => real[key],
        set: (_, key, value) => {
          if (key === 'onsuccess') ready = value;
          else real[key] = value;
          return true;
        },
      });
    };
    new MutationObserver(() => {
      window.sawBoth ||= Boolean(document.querySelector('.today')) && !document.querySelector('#splash') && document.querySelector('.start')?.disabled;
    }).observe(document, { childList: true, subtree: true, attributes: true });
  });
  const page = await context.newPage();
  await page.goto(site.url);
  await page.locator('.today').waitFor({ state: 'attached' });
  assert.equal(await page.locator('#splash').count(), 1);
  await page.evaluate(() => window.letGo());
  await page.locator('#splash').waitFor({ state: 'detached', timeout: 1000 });
  assert.equal(await button(page, 'Start').isEnabled(), true);
  assert.ok(!(await page.evaluate(() => window.sawBoth)), 'Start was never seen waiting');
  return context;
});

test('a double tap on Pause, or a late one, presses nothing else', async (site, browser) => {
  const context = await seasoned(browser, site.url, { speed: 10 });
  const page = await context.newPage();
  await page.goto(site.url);
  await button(page, 'Start').click();
  await page.locator('.playing').waitFor();
  // Press every button on Paused and on the answers: at once, then 300ms and 500ms after they appear.
  await page.evaluate(() => {
    window.stabs = 0;
    new MutationObserver(() => {
      const fresh = document.querySelector('.paused:not([data-seen]), .result:not([data-seen])');
      if (!fresh) return;
      fresh.dataset.seen = '1';
      const stab = () => {
        for (const b of fresh.querySelectorAll('button')) b.click(), window.stabs++;
      };
      stab();
      setTimeout(stab, 300);
      setTimeout(stab, 500);
    }).observe(document.body, { childList: true, subtree: true });
  });
  await button(page, 'Pause').click();
  await heading(page, 'Paused.').waitFor();
  await settle(page);
  assert.equal(await page.evaluate(() => window.stabs), 21, 'seven buttons, three times');
  assert.equal(await heading(page, 'Paused.').count(), 1, 'still paused');
  assert.equal(await page.locator('.tempo b').textContent(), '70', 'tempo not touched');
  assert.equal(await page.locator('.neck').count(), 0, 'shape not opened');
  await button(page, 'Carry on').click();
  await heading(page, 'How was that?').waitFor();
  await settle(page);
  assert.equal(await page.evaluate(() => window.stabs), 30, 'three answers, three times');
  assert.equal(await heading(page, 'How was that?').count(), 1);
  assert.equal((await saved(page)).goCount, 0, 'nothing answered by accident');
  await answer(page, 'Nearly');
  await heading(page, 'Nearly.').waitFor();
  assert.equal((await saved(page)).goCount, 1);
  return context;
});

test('Get set says what to play, and holds eight seconds the first time and four after', async (site, browser) => {
  const context = await seasoned(browser, site.url, { speed: 15 });
  // The beat makes one gain node each time it starts. The first hit after it is the count-in.
  await context.addInitScript(() => {
    window.holds = [];
    let began = null;
    const { createGain } = BaseAudioContext.prototype;
    BaseAudioContext.prototype.createGain = function () {
      began = this.currentTime;
      return createGain.call(this);
    };
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (at) {
      // The clock runs fast here, so a slow machine adds a little. Any faster, and it could add seconds. Only four or eight matters.
      if (began !== null) window.holds.push(at - began < 6 ? 4 : 8);
      began = null;
      return start.call(this, at);
    };
  });
  const page = await openOn(context, site);
  const holds = (page) => page.evaluate(() => window.holds.splice(0));
  await start(page);
  await text(page, 'Up to the top, down to the bottom, back to the start.').waitFor();
  for (const [exercise, hold, words] of [
    ['Any start', 8, 'Up to the top, down to the bottom, back to the start.'],
    ['Any order', 4, 'Play each note twice.'],
  ]) {
    await heading(page, exercise).waitFor();
    await text(page, words).waitFor();
    await playGo(page);
    assert.deepEqual(await holds(page), [hold]);
    await answer(page, 'Clean');
    await button(page, 'Next go').click();
  }
  // The same exercise again, then the hand moves to the new shape, then the song.
  await playGo(page);
  assert.deepEqual(await holds(page), [4]);
  await answer(page, 'Nearly');
  await button(page, 'Next go').click();
  await playGo(page);
  assert.deepEqual(await holds(page), [8]);
  return context;
});

test('the first song of a practice waits eight seconds, and so does the next shape', async (site, browser) => {
  const song = c.exercises.at(-1).instruction;
  const goes = [['major', 'anyStart'], ['major', 'anyOrder'], ['major', 'anyOrder'], ['minor', 'anyStart'], ['minor', 'anyOrder'], ['minor', 'anyOrder']];
  const ready = startPractice(c, settled(), today);
  const context = await seasoned(browser, site.url, {}, {
    ...ready,
    practice: { ...ready.practice, goes: goes.map(([shape, exercise]) => ({ shape, exercise, key: 'G', cleanKey: false })) },
  });
  const page = await openOn(context, site);
  await button(page, 'Carry on').click();
  await text(page, song).waitFor();
  await page.waitForTimeout(6500);
  assert.equal(await page.locator('.count.big .on').count(), 0);
  await page.locator('.count.big .on').waitFor({ timeout: 3500 });
  return context;
});

test('changing the shape on Get set starts the same wait again', async (site, browser) => {
  const slow = await seasoned(browser, site.url);
  const calm = await slow.newPage();
  await calm.goto(site.url);
  await button(calm, 'Start').click();
  await calm.waitForTimeout(5000);
  assert.equal(await calm.locator('.count.big .on').count(), 0);
  await button(calm, 'Show the shape').click();
  await calm.waitForTimeout(6500);
  assert.equal(await calm.locator('.count.big .on').count(), 0, 'eight seconds again, not four');
  await calm.locator('.count.big .on').waitFor({ timeout: 3000 });
  await text(calm, 'Up to the top, down to the bottom, back to the start.').waitFor();
  return slow;
});

test('Any start comes back in on its start note after a pause', async (site, browser) => {
  const context = await seasoned(browser, site.url);
  const page = await context.newPage();
  await page.goto(site.url);
  await button(page, 'Start').click();
  await page.locator('.playing').waitFor({ timeout: 20_000 });
  const through = () => page.evaluate(() => Math.round(parseFloat(document.querySelector('.time-left i').style.width) * 1.28));
  // Bar four: the second bar of the second run.
  await page.waitForFunction(() => parseFloat(document.querySelector('.time-left i').style.width) * 1.28 >= 26, null, { timeout: 20_000 });
  const note = () => page.locator('.now [role=img]').first().getAttribute('aria-label');
  const start = await note();
  await pause(page);
  await button(page, 'Carry on').click();
  await page.locator('.playing .cells .on').waitFor();
  assert.equal(await through(), 16);
  assert.equal(await note(), start);
  return context;
});

test('a phone on its side keeps the full upright screen, either way round', async (site, browser) => {
  let context;
  for (const size of [IPHONE, MINI_IPHONE, SMALL_IPHONE]) {
    await context?.close();
    context = await seasoned(browser, site.url, { viewport: size });
    const page = await context.newPage();
    await page.goto(site.url);
    await button(page, 'Start').click();
    await pause(page);
    /** Sizes as laid out, before any turning. */
    const layout = () =>
      page.evaluate(() => {
        const s = document.querySelector('.screen');
        const root = document.querySelector('#root');
        return {
          root: [root.offsetWidth, root.offsetHeight],
          over: [s.scrollHeight - s.clientHeight, s.scrollWidth - s.clientWidth],
          columns: [...document.querySelectorAll('.tempo > *')].map((e) => e.offsetWidth),
        };
      });
    /** Where the middle of something is on the glass, as a share of the phone held upright. */
    const onGlass = async (locator, way) => {
      const { x, y, width, height } = await locator.boundingBox();
      const [cx, cy] = [x + width / 2, y + height / 2];
      const [across, down] =
        way === 'left' ? [size.width - cy, cx] : way === 'right' ? [cy, size.height - cx] : [cx, cy];
      return [across, down];
    };
    const upright = await layout();
    const parts = ['Carry on', 'Slower', 'Faster', 'Start again', 'Finish here'];
    const before = await Promise.all(parts.map((name) => onGlass(button(page, name), 'upright')));
    for (const way of ['left', 'right']) {
      await turn(page, size, way);
      const now = await layout();
      assert.deepEqual(now.root, [size.width, size.height], `${way}: full size`);
      assert.deepEqual(now.over, [0, 0], `${way}: nothing cut off`);
      const after = await Promise.all(parts.map((name) => onGlass(button(page, name), way)));
      // The insets differ a little on its side, so allow for that, but not for upside down.
      after.forEach(([x, y], i) => {
        const [x0, y0] = before[i];
        assert.ok(Math.hypot(x - x0, y - y0) < 40, `${way}: ${parts[i]} moved from ${x0},${y0} to ${x},${y}`);
      });
      const inside = await page.locator('.paused h1').boundingBox();
      if (size.homeBar) assert.ok(way === 'left' ? inside.x >= 47 : inside.x + inside.width <= size.height - 47, 'clear of the notch');
    }
    // Taps land where they look, and the go carries on through a turn.
    await button(page, 'Carry on').click();
    await page.locator('.screen:not(.paused)').waitFor();
    await turn(page, size, 'left');
    assert.equal(await heading(page, 'Paused.').count(), 0, 'a turn does not pause the go');
    await turn(page, size, 'upright');
    assert.deepEqual((await layout()).root, upright.root);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.turned), undefined);
    assert.deepEqual(context.errors, []);
  }
  return context;
});

test('hiding the app pauses the go, and it waits for a tap', async (site, browser) => {
  const context = await seasoned(browser, site.url);
  const page = await context.newPage();
  await page.goto(site.url);
  await button(page, 'Start').click();
  await page.locator('.count.big .on').waitFor();
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.visibilityState;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await heading(page, 'Paused.').waitFor();
  await page.waitForTimeout(1000);
  assert.equal(await heading(page, 'Paused.').count(), 1);
  await button(page, 'Carry on').click();
  await page.locator('.playing').waitFor();
  return context;
});

test('a first release backup restores, and does not bring How this works back', async (site, browser) => {
  const context = await seasoned(browser, site.url);
  const page = await openOn(context, site);
  await button(page, 'Progress').click();
  const file = { app: 'lowdown', savedAt: '2026-03-01T09:00:00.000Z', ...FIRST_RELEASE };
  const buffer = Buffer.from(JSON.stringify(file));
  await page.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer });
  await button(page, 'Replace').click();
  await heading(page, "What's changed").waitFor();
  await text(page, c.howThisWorks.day).waitFor();
  await text(page, 'Your progress is back.').waitFor();
  assert.equal(await page.getByText("Everything you've earned").count(), 0);
  await settle(page);
  await button(page, 'Got it').click();
  // How this works belongs to the player, so an old file doesn't bring it back.
  const p = await saved(page);
  assert.deepEqual(p, { ...readSaved(FIRST_RELEASE), explained: [...settled().explained, 'newNames'] });
  assert.deepEqual(p.shapes.major.exercises.anyStart.cleanKeys, [{ key: 'G', date: '2026-03-01' }]);
  await button(page, 'Today').click();
  await start(page);
  await text(page, 'Get set').waitFor();
  return context;
});

test('a first practice from scratch, with the network off', async (site, browser) => {
  const context = await phone(browser, { speed: FAST });
  const first = await context.newPage();
  await first.goto(site.url);
  await first.evaluate(() => navigator.serviceWorker.ready);
  await first.close();
  site.up = false;
  await context.setOffline(true);
  await context.addInitScript(() => {
    window.sounds = 0;
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.sounds++;
      return start.apply(this, args);
    };
  });
  const page = await context.newPage();
  await page.goto(site.url);
  await start(page);
  const sounds = () => page.evaluate(() => window.sounds);
  /** Nothing plays or starts by itself on a screen that explains. */
  const waits = async () => {
    const before = await sounds();
    await page.waitForTimeout(1200);
    assert.equal(await sounds(), before);
    assert.equal(await text(page, 'Get set').count(), 0);
  };
  // Shape, exercise, what is explained first, and whether the shape is up.
  const practice = [
    ['Major scale', 'Any start', 'how', 'Showing'],
    ['Major scale', 'Any order', 'how', 'Showing'],
    ['Major scale', 'Any order', null, 'Hidden'],
    ['Minor scale', 'Any start', 'six', 'Showing'],
    ['Minor scale', 'Any order', null, 'Showing'],
    ['Minor scale', 'Any order', null, 'Showing'],
    ['Major scale', 'In a song', 'how', 'Showing'],
    ['Minor scale', 'In a song', null, 'Showing'],
  ];
  for (const [i, [shape, exercise, explains, shown]] of practice.entries()) {
    if (explains === 'how') {
      await heading(page, exercise).waitFor();
      for (const words of [ABOUT, c.howThisWorks.day]) assert.equal(await text(page, words).count(), i === 0 ? 1 : 0);
      await settle(page);
      await button(page, 'Show me').click();
      await text(page, WONT_COUNT).waitFor();
      await waits();
      await button(page, "I'm ready").click();
    }
    if (explains === 'six') {
      await heading(page, 'Sits on the 6').waitFor();
      await page.getByText('Here, "Key of E" always means E is the 1.').waitFor();
      await waits();
      await button(page, "I'm ready").click();
    }
    await text(page, 'Get set').waitFor();
    assert.equal(await page.locator('.bar b').first().textContent(), shape);
    assert.equal(await page.locator('.get-set h1').textContent(), exercise);
    assert.equal(await pill(page), shown);
    await playOut(page);
    await answer(page, 'Nearly');
    if (i === 1) await page.getByText('Same tempo. Go again. Shape hidden.').waitFor();
    if (i < practice.length - 1) await button(page, 'Next go').click();
  }
  await text(page, 'Next, your lick').waitFor();
  const p = await saved(page);
  assert.deepEqual(p.explained, ['anyStart', 'anyOrder', 'sitsOnTheSix', 'inASong']);
  assert.equal(p.shapes.major.showing, false);
  assert.ok(Object.values(p.shapes).every(({ exercises }) => Object.values(exercises).every((e) => e.cleanKeys.length === 0)));
  await page.reload();
  await button(page, 'Carry on').click();
  await heading(page, 'Your lick').waitFor();
  return context;
});

test('Start again and a tempo change keep the first go, and Finish here uses it up', async (site, browser) => {
  const context = await phone(browser);
  const page = await context.newPage();
  await page.goto(site.url);
  await button(page, 'Start').click();
  // Backing out leaves it for next time.
  await settle(page);
  await button(page, 'Show me').click();
  await settle(page);
  await button(page, 'Back').click();
  await settle(page);
  await button(page, 'Back').click();
  await button(page, 'Start').click();
  await throughHow(page);
  await pause(page);
  await button(page, 'Start again').click();
  assert.equal(await pill(page), 'Showing');
  assert.equal((await saved(page)).shapes.major?.showing ?? false, false, 'the shape keeps its setting');
  await pause(page);
  await button(page, 'Faster').click();
  await button(page, 'Carry on').click();
  await page.locator('.bar', { hasText: '80 BPM' }).waitFor();
  assert.equal(await pill(page), 'Showing');
  // Hidden by the player, it stays hidden.
  await page.getByRole('button', { name: /^Hide the shape/ }).click();
  await pause(page);
  await button(page, 'Start again').click();
  assert.equal(await pill(page), 'Hidden');
  // Bringing it back is for this go only.
  await button(page, 'Show the shape').click();
  assert.equal(await pill(page), 'Showing');
  await pause(page);
  await button(page, 'Finish here').click();
  assert.equal((await saved(page)).shapes.major.showing, false);
  await button(page, 'Start').click();
  await text(page, 'Get set').waitFor();
  assert.equal(await pill(page), 'Hidden');
  return context;
});

test('a double tap on Show me never starts the go', async (site, browser) => {
  const context = await phone(browser);
  const page = await context.newPage();
  await page.goto(site.url);
  await button(page, 'Start').click();
  await settle(page);
  const { x, y, width, height } = await button(page, 'Show me').boundingBox();
  const under = await page.evaluate(
    async ([x, y]) => {
      const tap = () => document.elementFromPoint(x, y).closest('button').click();
      const seen = [];
      tap();
      for (const wait of [30, 250, 250]) {
        await new Promise((r) => setTimeout(r, wait));
        seen.push(document.elementFromPoint(x, y).closest('button')?.textContent);
        tap();
      }
      return seen;
    },
    [x + width / 2, y + height / 2],
  );
  assert.deepEqual(under, ["I'm ready", "I'm ready", "I'm ready"], 'the same place on the glass');
  await page.waitForTimeout(500);
  await text(page, WONT_COUNT).waitFor();
  assert.equal(await saved(page), undefined);
  await button(page, "I'm ready").click();
  await text(page, 'Get set').waitFor();
  return context;
});

test('the demo plays every note once, in time, then stops', async (site, browser) => {
  const context = await phone(browser);
  const page = await context.newPage();
  await page.goto(site.url);
  await button(page, 'Start').click();
  await settle(page);
  await page.evaluate(() => {
    window.steps = [];
    const look = () => {
      const cells = [...document.querySelectorAll('.demo .cells span')];
      const lit = cells.findIndex((c) => c.className === 'on');
      const big = document.querySelector('.demo .now [role=img]')?.getAttribute('aria-label');
      const last = window.steps.at(-1);
      if (cells.length && (lit !== last?.lit || big !== last?.big)) window.steps.push({ lit, big, at: performance.now() });
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await button(page, 'Show me').click();
  await page.waitForTimeout(12_000);
  const steps = await page.evaluate(() => window.steps.splice(0));
  const slots = Array.from({ length: 17 }, (_, i) => i);
  assert.deepEqual(steps.map((s) => s.lit), [-1, ...slots.map((i) => i % 8)]);
  assert.deepEqual(steps.map((s) => s.big), ['note 4', ...slots.map((i) => (i < 16 ? 'note 4' : 'note 1'))]);
  steps.slice(1).forEach((s, i) => assert.ok(Math.abs(s.at - steps[1].at - i * 600) < 100, `step ${i} is in time`));
  await text(page, 'End').waitFor();

  await button(page, 'Watch again').click();
  await text(page, 'End').waitFor({ state: 'detached' });
  await page.locator('.demo .cells .on').waitFor();
  assert.equal(await page.locator('.demo .now [role=img]').first().getAttribute('aria-label'), 'note 4');
  // Leaving the app stops it, and it waits at the start.
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.visibilityState;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('.demo .cells .on').count(), 0);
  await button(page, 'Watch again').click();
  await page.locator('.demo .cells .on').waitFor();
  return context;
});

test('with Reduce Motion, the demo is the notes in a row', async (site, browser) => {
  const context = await phone(browser, { reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(site.url);
  const bars = () => page.locator('.in-a-row [role=img][aria-label^="Bar"]').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')));
  const wanted = {
    'Any start': ['Bar 1: 4, 5, 6, 7, 8, 7, 6, 5', 'Bar 2: 4, 3, 2, 1, 2, 3, 4', 'Bar 3: 1'],
    'Any order': ['Bar 1: 1, 1, 5, 5', 'Bar 2: 3, 3, 7, 7'],
    'In a song': ['Bar 1: 1, 1, 1, 1, 1, 1, 3, 4', 'Bar 2: 5, 5, 5, 5, 5, 5, 8, 7', 'Bar 3: 6'],
  };
  await button(page, 'How this works').click();
  await settle(page);
  for (const [name, notes] of Object.entries(wanted)) {
    await button(page, name).click();
    await button(page, 'Show me').click();
    assert.deepEqual(await bars(), notes);
    assert.equal(await button(page, 'Watch again').count(), 0);
    const before = await page.screenshot();
    await page.waitForTimeout(1500);
    assert.ok((await pixelsApart(page, before, await page.screenshot())) < 20, 'nothing moves');
    await button(page, 'Back').click();
    await settle(page);
  }
  // The wait before a go still shows, one step a second.
  await button(page, 'Back').click();
  await button(page, 'Start').click();
  await throughHow(page);
  await page.waitForFunction(() => parseFloat(document.querySelector('.time-left i').style.width) >= 25);
  return context;
});

test('How this works opens again from Today, and changes nothing', async (site, browser) => {
  const record = toSaved(goIn(noProgress(), 'major', 'G', 'anyStart', today));
  const context = await phone(browser);
  await seed(context, site.url, record);
  const page = await openOn(context, site);
  await button(page, 'How this works').click();
  await text(page, ABOUT).waitFor();
  await text(page, c.howThisWorks.day).waitFor();
  // Opens on what Start would play.
  assert.equal(await button(page, 'Any order').getAttribute('aria-pressed'), 'true');
  await settle(page);
  for (const name of ['Any start', 'In a song']) {
    await button(page, name).click();
    await heading(page, name).waitFor();
    await button(page, 'Show me').click();
    await button(page, 'Watch again').waitFor();
    assert.equal(await button(page, 'Hide the shape').count(), 0);
    assert.equal(await page.locator('.demo .now.song').count(), name === 'In a song' ? 1 : 0);
    await settle(page);
    await button(page, 'Back').click();
    await heading(page, name).waitFor();
    await settle(page);
  }
  await button(page, 'Show me').click();
  await settle(page);
  await button(page, 'Back to Today').click();
  await page.locator('.today').waitFor();
  assert.deepEqual(await savedRecord(page), record);
  // Reading isn't the first time. Start still explains it.
  await button(page, 'Carry on').click();
  await text(page, ABOUT).waitFor();
  return context;
});

test('How this works opened from Paused keeps the go exactly as it was', async (site, browser) => {
  const context = await seasoned(browser, site.url);
  const page = await context.newPage();
  await page.goto(site.url);
  await button(page, 'Start').click();
  await page.locator('.playing').waitFor({ timeout: 20_000 });
  await page.waitForFunction(() => parseFloat(document.querySelector('.time-left i').style.width) * 1.28 >= 18, null, { timeout: 20_000 });
  const dots = () => page.locator('.now [role=img]').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')));
  const before = await dots();
  await pause(page);
  await page.locator('.show-shape').click();
  const paused = await page.locator('.paused').innerText();
  const record = await savedRecord(page);
  for (const wayOut of ['Back to Paused', 'Back']) {
    await button(page, 'How this works').click();
    await heading(page, 'Any start').waitFor();
    await settle(page);
    await button(page, 'Any order').click();
    if (wayOut === 'Back to Paused') {
      await button(page, 'Show me').click();
      await page.locator('.demo .cells .on').waitFor();
      // A call or a switch away in the middle of reading.
      await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    }
    await button(page, wayOut).click();
    await heading(page, 'Paused.').waitFor();
    assert.equal(await page.locator('.paused').innerText(), paused);
    await settle(page);
  }
  assert.deepEqual(await savedRecord(page), record);
  await button(page, 'Carry on').click();
  await page.locator('.playing .cells .on').waitFor();
  assert.deepEqual(await dots(), before);
  assert.equal(await page.evaluate(() => Math.round(parseFloat(document.querySelector('.time-left i').style.width) * 1.28)), 16);
  assert.equal(await pill(page), 'Showing');
  return context;
});

test('How this works fits every phone, either way round', async (site, browser) => {
  const contexts = [];
  const check = async (size) => {
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const context = await phone(browser, { viewport: size, reducedMotion });
      contexts.push(context);
      const page = await context.newPage();
      await page.goto(site.url);
      await ready(page);
      const fits = async (what) => {
        for (const way of ['left', 'upright']) {
          await turn(page, size, way);
          const over = await page.evaluate(() => {
            const s = document.querySelector('.screen');
            return [s.scrollHeight - s.clientHeight, s.scrollWidth - s.clientWidth];
          });
          assert.deepEqual(over, [0, 0], `${what} at ${size.width} x ${size.height}, ${way}`);
        }
      };
      await button(page, 'How this works').click();
      await settle(page);
      for (const name of ['Any start', 'Any order', 'In a song']) {
        await button(page, name).click();
        await fits(`${name}, words`);
        await button(page, 'Show me').click();
        await fits(`${name}, demo`);
        await settle(page);
        await button(page, 'Back').click();
        await settle(page);
      }
      await button(page, 'Your lick').click();
      await fits('Your lick');
      await settle(page);
      await button(page, 'Back').click();
      await button(page, 'Start').click();
      await fits('first words');
      await settle(page);
      await button(page, 'Show me').click();
      await fits('first demo');
      const { y, height } = await button(page, "I'm ready").boundingBox();
      assert.ok(y + height <= size.height - size.homeBar, "I'm ready is clear of the home bar");
    }
  };
  await Promise.all([IPHONE, MINI_IPHONE, SMALL_IPHONE].map(check));
  return { errors: contexts.flatMap((context) => context.errors) };
});

test('Today and the new screens fit every phone, with the longest names', async (site, browser) => {
  const contexts = [];
  const six = c.shapes.map((shape) => shape.id);
  const stuck = () => {
    let p = settled();
    for (let i = 4; i > 0; i--) [p] = playDay(p, ago(i), () => 'nearly');
    return p;
  };
  const states = [
    chooseShape(c, chooseKey(c, settled(), today, 'Gb'), today, 'minorFromThree'),
    chooseShape(c, chooseKey(c, settled(), today, 'F'), today, 'minorFromThree'),
    settled(),
    stuck(),
    chooseKey(c, withMastered(settled(), ...six), today, 'Db'),
  ];
  const check = async (viewport) => {
    for (const [i, state] of states.entries()) {
      const context = await seasoned(browser, site.url, { viewport }, state);
      contexts.push(context);
      const page = await openOn(context, site);
      const fits = async (what, mayScroll = false) => {
        const { over, broken } = await page.evaluate(() => {
          const s = document.querySelector('.screen');
          /** Text that is cut off, or runs outside its tile. */
          const broken = [...s.querySelectorAll('p, b, small, span, h1, h2, button')].filter((e) => {
            const tile = (e.closest('.tile, .neck, .bar') ?? s).getBoundingClientRect();
            const { left, right } = e.getBoundingClientRect();
            // The tap area around Sits on the 6 is meant to stick out.
            const cut = !e.matches('.on-the-six, :has(> .on-the-six)') && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1;
            return cut || right > tile.right + 1 || left < tile.left - 1;
          });
          return { over: [s.scrollHeight - s.clientHeight, s.scrollWidth - s.clientWidth], broken: broken.map((e) => e.textContent) };
        });
        const where = `${what}, state ${i}, at ${viewport.width} x ${viewport.height}`;
        assert.deepEqual(mayScroll ? [0, over[1]] : over, [0, 0], where);
        assert.deepEqual(broken, [], where);
      };
      /** A shape's name is always on one line. */
      const oneLine = async (locator) => {
        const lines = await locator.evaluateAll((all) =>
          all.map((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight))),
        );
        assert.ok(lines.length > 0 && lines.every((n) => n === 1), `${lines} lines`);
      };
      await fits('Today');
      await oneLine(page.locator('.parts div > b'));
      const pillButton = page.locator('.on-the-six');
      if (await pillButton.count()) {
        // What a finger can hit is 44 high, and clear of Start and everything else that can be tapped.
        const { x, y, width, height } = await pillButton.boundingBox();
        const hit = (dy) =>
          page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest('.on-the-six')), [x + width / 2, y + height / 2 + dy]);
        assert.deepEqual([await hit(-21), await hit(21)], [true, true]);
        const startAt = await page.locator('.start').boundingBox();
        assert.ok(startAt.y - (y + height / 2 + 22) > 30, 'a finger clear of Start');
        await pillButton.click();
        await fits('Sits on the 6');
        await settle(page);
        await button(page, 'Back to Today').click();
      }
      if (await button(page, 'Change key').count()) {
        await button(page, 'Change key').click();
        await fits('Change key');
        await button(page, 'Today').click();
        await button(page, 'Change shape').click();
        await fits('Change shape');
        await oneLine(page.locator('.shape-row b'));
        await button(page, 'Today').click();
        await button(page, 'Change lick').click();
        await fits('Change lick', true);
        await oneLine(page.locator('.shape-row b'));
        await button(page, 'Today').click();
      }
      await button(page, 'Progress').click();
      await fits('Progress', true);
      await oneLine(page.locator('.shape-row b'));
      const list = await page.locator('.list').first().boundingBox();
      const nav = await page.locator('.nav').boundingBox();
      assert.ok(list.y + list.height < nav.y, 'all six rows are in view');
      for (const { name } of i === 0 ? c.shapes : []) {
        await page.getByRole('button', { name: new RegExp(`^${name},`) }).click();
        await fits(name, true);
        await oneLine(page.locator('.one-shape h1'));
        await button(page, 'Progress').click();
      }
      await button(page, 'Today').click();
      await start(page);
      await text(page, 'Get set').waitFor();
      await fits('Get set');
      await oneLine(page.locator('.bar b').first());
      await pause(page);
      await fits('Paused');
    }
  };
  await Promise.all([IPHONE, MINI_IPHONE, SMALL_IPHONE].map(check));
  return { errors: contexts.flatMap((context) => context.errors) };
});

// Licks. The nine numbered things a lick has to do are in docs/briefs/licks.md.

/** The first three sections are over, in the key of D. */
function songsDone(date = today, from = settled()) {
  return playDay(chooseKey(c, from, date, 'D'), date, () => 'nearly')[0];
}
const NEW_LICK = { step: 'hear', bars: [], bassDone: false, loopTempo: 60, nextTempo: 60, nearlies: 0, bestBass: null, bestDrums: null, cleanDays: [], key: 'D', lastGo: 1, run: null };
const AT_BASS = { step: 'bass', bars: [0, 1] };
const AT_DRUMS = { ...AT_BASS, step: 'drums', bassDone: true, nextTempo: 90, bestBass: 90 };
/** Up to somewhere on a lick. */
function withLick(id, saved) {
  return (p) => ({ ...p, licks: { ...p.licks, goCount: 9, each: { ...p.licks.each, [id]: { ...NEW_LICK, ...saved } } } });
}
const lickRow = async (page) => (await parts(page))[3];
/** From Today to the moving screen of a lick. */
async function playLick(page) {
  await button(page, 'Carry on').click();
  await playLickNow(page);
}
const lickTitle = (page) => page.locator('.say h1').textContent();
const spoken = (page) => page.evaluate(() => document.querySelector('.playing .neck svg')?.getAttribute('aria-label'));

test('a first lick: heard, learnt a bar at a time, played with the bass, and there after closing', async (site, browser) => {
  const p = songsDone();
  const context = await seasoned(browser, site.url, { speed: 6 }, { ...p, explained: p.explained.filter((t) => t !== 'yourLick') });
  let page = await openOn(context, site);
  assert.equal(await lickRow(page), 'Extra, your lick / Early Bird / Hear it first');
  await button(page, 'Carry on').click();
  await heading(page, 'Your lick').waitFor();
  await settle(page);
  // Reading it is not enough: backing out leaves it for next time.
  await button(page, 'Back').click();
  await button(page, 'Carry on').click();
  await heading(page, 'Your lick').waitFor();
  await settle(page);
  await button(page, 'Show me the lick').click();
  assert.equal(await lickTitle(page), 'Hear it');
  // Nothing starts without a tap.
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('.playing').count(), 0);
  await page.getByText('Start: low 6 at A string, fret 2, index finger.').waitFor();
  await playLickNow(page);
  // Each note lights on the neck and on its count.
  await lickReaches(page, 6, 1);
  assert.equal(await page.locator('.neck').count(), 1);
  assert.equal((await saved(page)).licks.goCount, 0, 'listening saves nothing until Learn it');
  await button(page, 'Stop').click();
  assert.equal(await lickTitle(page), 'That was the lick');
  await settle(page);
  await button(page, 'Learn it').click();
  assert.equal(await lickTitle(page), 'Learn bar 1');
  // Tap a note to see where it goes.
  await page.getByRole('button', { name: '& of 2, note 1, A string, fret 5, pinky finger' }).click();
  await page.locator('.where', { hasText: 'note 1 A string, fret 5, pinky finger.' }).waitFor();
  await settle(page);
  await button(page, 'Faster').click();
  await playLickNow(page);
  // It goes round until the player says so.
  for (const slot of [10, 3, 10, 3]) await lickReaches(page, slot);
  await button(page, 'Got it').click();
  await page.waitForFunction(() => document.querySelector('.say h1')?.textContent === 'Learn bar 2');
  await playLickNow(page);
  await lickReaches(page, 7);
  await button(page, 'Got it').click();
  await page.waitForFunction(() => document.querySelector('.say h1')?.textContent === 'Play it with the bass');
  await text(page, "That's every bar. Now join them up.").waitFor();
  assert.equal((await saved(page)).licks.each.earlyBird.loopTempo, 70);
  await playLickNow(page);
  // Stop saves nothing, and goes back to where it was.
  await lickReaches(page, 6, 1);
  await button(page, 'Stop').click();
  assert.equal(await lickTitle(page), 'Play it with the bass');
  await playLickNow(page);
  await answer(page, 'Clean');
  await text(page, 'Best 60 BPM').waitFor();
  await heading(page, '70 BPM').waitFor();
  await page.close();
  page = await openOn(context, site);
  assert.equal(await lickRow(page), 'Extra, your lick / Early Bird / With the bass, 70 BPM');
  await button(page, 'Carry on').click();
  assert.equal(await lickTitle(page), 'Play it with the bass');
  assert.match(await page.locator('.go .orange').innerText(), /70 BPM/);
  // The rest of the player's results are as they were.
  const { licks: _, explained, ...rest } = await saved(page);
  const { licks: __, explained: ___, ...before } = JSON.parse(JSON.stringify(p));
  assert.deepEqual(rest, { ...before, practice: rest.practice });
  assert.ok(explained.includes('yourLick'));
  return context;
});

test('any step opens in any order, and the row of steps says what is done', async (site, browser) => {
  const context = await seasoned(browser, site.url, {}, withLick('earlyBird', { step: 1, bars: [0] })(songsDone()));
  const page = await openOn(context, site);
  await button(page, 'Carry on').click();
  assert.equal(await lickTitle(page), 'Learn bar 2');
  await settle(page);
  for (const [name, title] of [['Drums only', 'Drums only'], ['Hear it, done', 'Hear it'], ['With the bass', 'Play it with the bass'], ['Learn bar 1, done', 'Learn bar 1']]) {
    await button(page, name).click();
    assert.equal(await lickTitle(page), title);
    await settle(page);
  }
  await button(page, 'Today').click();
  assert.equal(await lickRow(page), 'Extra, your lick / Early Bird / Learn bar 2 of 2');
  return context;
});

const openPart = (page, name) => button(page, `Open ${name}`).click();

test('any part opens from Today, in any order, and again once the day is done', async (site, browser) => {
  const context = await seasoned(browser, site.url, { speed: 60 });
  const page = await openOn(context, site);
  // A tap on the words or the picture counts, not only the arrow.
  await page.locator('.parts li').nth(2).locator('div > b').click({ force: true });
  const song = await playGoes(page, 2, 'Nearly');
  assert.deepEqual(song.map((go) => go.split(', ')[0]), ['Major scale', 'Minor scale']);
  assert.ok(song.every((go) => go.endsWith('In a song')));
  await heading(page, 'Major scale').waitFor();
  await page.reload();
  await ready(page);
  assert.deepEqual((await parts(page)).map((row) => row.split(' / ')[0]), ['Next', 'Then, new shape', 'Done', 'Last, new lick']);

  // The lick, before the other two. It doesn't end the practice.
  await openPart(page, 'Early Bird');
  await page.locator('.lick').waitFor();
  assert.equal(await lickTitle(page), 'Hear it');
  await settle(page);
  await button(page, 'Today').click();
  await button(page, 'Carry on').waitFor();

  // A finished day. One part again, and Go again keeps to that part.
  await writeOver(context, site, () => songsDone());
  await page.reload();
  await ready(page);
  const before = await saved(page);
  await openPart(page, 'Minor scale');
  const again = await playGoes(page, 3, 'Nearly');
  assert.ok(again.every((go) => go.startsWith('Minor scale')));
  await page.getByText('Next, ').first().waitFor();
  const after = await saved(page);
  assert.deepEqual(after.practice.goes.slice(0, before.practice.goes.length), before.practice.goes);
  assert.equal(after.practice.goes.length, before.practice.goes.length + 3);
  assert.equal(after.practiceDays, before.practiceDays);
  await button(page, 'Done for today').click();
  assert.deepEqual((await parts(page)).slice(0, 3).map((row) => row.split(' / ')[0]), ['Done', 'Done', 'Done']);

  // Sits on the 6 is still a button of its own.
  await button(page, 'Sits on the 6').click();
  await button(page, 'Back to Today').first().waitFor();
  return context;
});

test('drums only on two days makes a lick yours, and nothing takes it away', async (site, browser) => {
  const context = await seasoned(browser, site.url, { speed: FAST }, withLick('earlyBird', AT_DRUMS)(songsDone()));
  let page = await openOn(context, site);
  await button(page, 'Carry on').click();
  // The rhythm shows. The numbers, strings and fingers don't.
  assert.equal(await page.locator('.neck').count(), 0);
  assert.equal(await page.locator('.bar-map').first().getAttribute('aria-label').then((label) => /low 6|note 1\b/.test(label)), false);
  await settle(page);
  await page.getByRole('button', { name: /^Show the notes/ }).click();
  await playLickNow(page);
  await answer(page, 'Clean');
  await text(page, 'Now hide them.').waitFor();
  await button(page, 'Next go').click();
  await playLickNow(page);
  await answer(page, 'Clean');
  await text(page, '1 of 2 days').waitFor();
  await text(page, 'Done for today.').waitFor();
  await button(page, 'Back to Today').click();
  assert.equal(await lickRow(page), 'Done / Early Bird / Drums only, 1 of 2 days');
  await button(page, 'Go again').waitFor();
  await page.close();

  const tomorrow = addDays(today, 1);
  await writeOver(context, site, (p) => songsDone(tomorrow, p));
  page = await openOn(context, site, tomorrow);
  await playLick(page);
  await answer(page, 'Clean');
  assert.equal(await page.locator('.won h1').innerText(), 'Early Bird\nis yours.');
  await text(page, '1 of 10 licks is yours.').waitFor();
  await heading(page, 'Side Door').waitFor();
  // Changing the answer takes it away, and brings it back.
  await button(page, 'Change result').click();
  await answer(page, 'Nearly');
  await heading(page, 'Nearly.').waitFor();
  await button(page, 'Change result').click();
  await answer(page, 'Clean');
  await page.locator('.won').waitFor();
  await button(page, 'Back to Today').click();
  await button(page, 'Progress').click();
  await page.getByRole('button', { name: 'Early Bird. Yours', exact: true }).click();
  await heading(page, 'Early Bird').waitFor();
  // Another key, for this visit only.
  await button(page, 'One key higher').click();
  await text(page, 'Key of E flat').waitFor();
  await button(page, 'Play it').click();
  await page.getByText('Key of E flat · Sits on the 6').waitFor();
  await playLickNow(page);
  await answer(page, 'Not yet');
  await text(page, 'Still yours').waitFor();
  await button(page, 'Back to Progress').click();
  await heading(page, 'Early Bird').waitFor();
  await text(page, 'Key of E flat').waitFor();
  const { licks: after } = await saved(page);
  assert.deepEqual(after.each.earlyBird.cleanDays, [today, tomorrow]);
  await button(page, 'Progress').click();
  await button(page, 'Today').click();
  assert.equal(await todaysKey(page), 'D');
  return context;
});

/** Changes what is saved, with no page of the app open. */
async function writeOver(context, site, change) {
  // The app itself, as the saved copy of it answers for every address by now.
  const page = await context.newPage();
  await page.goto(site.url);
  await page.locator('.today').waitFor();
  await writeRecord(page, toSaved(JSON.parse(JSON.stringify(change(await saved(page))))));
  await page.close();
}

test('changing the lick, from Today and past the end of the screen', async (site, browser) => {
  const context = await seasoned(browser, site.url, {}, withLick('earlyBird', AT_BASS)(settled()));
  const page = await openOn(context, site);
  await button(page, 'Change lick').click();
  assert.equal(await page.locator('.shape-row').count(), 10);
  await page.getByRole('button', { name: /^Hallway\. Gospel\. The hardest/ }).click();
  assert.equal(await lickRow(page), 'Last, new lick / Hallway / Hear it first');
  await button(page, 'Change lick').click();
  // It opens where the lick on now can be seen, with Back still in reach.
  const seen = await page.locator('[data-now]').boundingBox();
  assert.ok(seen.y > 100 && seen.y + seen.height <= IPHONE.height, `Hallway is at ${seen.y}`);
  await page.getByRole('button', { name: /^Early Bird\. Pushed funk\. Bass, 60 BPM/ }).click();
  assert.equal(await lickRow(page), 'Last, your lick / Early Bird / With the bass, 60 BPM');
  return context;
});

/** The fingers named above the neck, from the lowest fret. */
const fingers = (page) =>
  page.locator('.neck svg').evaluate((svg) => [...svg.querySelectorAll('text')].map((e) => e.textContent).filter((word) => /^(index|middle|ring|pinky)$/.test(word)));

test('each bar of a lick names its own fingers, and the neck keeps its size through the count-in', async (site, browser) => {
  const context = await seasoned(browser, site.url, {}, chooseLick(c, songsDone(), today, 'hallway'));
  const page = await openOn(context, site);
  await button(page, 'Progress').click();
  await button(page, 'See all ten licks').click();
  await page.getByRole('button', { name: /^Hallway/ }).click();
  const named = [];
  for (const bar of ['Bar 1', 'Bar 2', 'Bar 3', 'Bar 4']) {
    await button(page, bar).click();
    named.push((await fingers(page)).join(' '));
  }
  // The neck is frets 2 to 7, and the hand is on 4 to 7, then 2 to 5, then 2 to 7.
  assert.match(named[0], /index middle ring pinky$/);
  assert.match(named[1], /^index ring pinky/);
  assert.equal(named[2], named[1]);
  await button(page, 'Progress').click();
  await button(page, 'Progress').first().click();
  await button(page, 'Today').click();
  await button(page, 'Carry on').click();
  await text(page, 'Just listen. All four bars, twice through.').waitFor();
  await settle(page);
  await button(page, 'Learn bar 4').click();
  await page.getByText('Move up two frets in the gap. Move back two frets to go round again.').waitFor();
  await settle(page);
  await button(page, 'With the bass').click();
  await playLickNow(page);
  const neck = () => page.locator('.neck').boundingBox();
  const waiting = await neck();
  await page.locator('.count.big .on').first().waitFor();
  assert.deepEqual(await neck(), waiting);
  await lickReaches(page, 2, 1);
  assert.deepEqual(await neck(), waiting);
  return context;
});

/** Choices show at once and save in the background, so a test must wait before it reads them back or reloads. */
async function savedSays(page, test) {
  for (let i = 0; i < 150; i++) {
    if (test(await saved(page))) return;
    await page.waitForTimeout(100);
  }
  assert.fail('The choice was never saved');
}

test('a stalled lick: stay, or swap', async (site, browser) => {
  const stuck = withLick('earlyBird', { ...AT_BASS, run: { day: ago(1), quietDays: 5, moved: false } })(settled());
  const context = await seasoned(browser, site.url, {}, stuck);
  let page = await openOn(context, site);
  const asks = () => page.getByText('Early Bird: no progress for a few days. Try another lick for a bit?');
  await asks().waitFor();
  await button(page, 'Try Side Door').click();
  await button(page, 'Change lick').waitFor();
  assert.equal(await lickRow(page), 'Last, new lick / Side Door / Hear it first');
  await savedSays(page, (p) => p.licks.waiting.join() === 'earlyBird');
  await page.close();
  await writeOver(context, site, () => stuck);
  page = await openOn(context, site);
  await asks().waitFor();
  await button(page, 'Stay with this one').click();
  await button(page, 'Change lick').waitFor();
  await savedSays(page, (p) => p.licks.each.earlyBird.run === null);
  await page.reload();
  await ready(page);
  await button(page, 'Change lick').waitFor();
  assert.equal(await lickRow(page), 'Last, your lick / Early Bird / With the bass, 60 BPM');
  return context;
});

test('three minutes of playing offers Done for today, and Keep going carries on', async (site, browser) => {
  const context = await seasoned(browser, site.url, { speed: FAST }, withLick('earlyBird', AT_BASS)(songsDone()));
  const page = await openOn(context, site);
  await playLick(page);
  let goes = 1;
  for (; goes < 9; goes++) {
    await answer(page, 'Nearly');
    await page.locator('.saved').waitFor();
    if (await text(page, "That's three minutes.").count()) break;
    await button(page, 'Next go').click();
    await playLickNow(page);
  }
  // Eight bars and a count-in, slower each second time: 36, 36, 43, 43 seconds.
  assert.equal(goes, 4);
  assert.equal(await page.locator('.foot > .btn').textContent(), 'Done for today');
  await button(page, 'Keep going').click();
  await playLickNow(page);
  await answer(page, 'Nearly');
  await button(page, 'Next go').waitFor();
  await button(page, 'Done for today').click();
  assert.match(await lickRow(page), /^Done \/ Early Bird \/ With the bass/);
  return context;
});

test('a call during a lick stops it, and it waits for a tap', async (site, browser) => {
  const context = await seasoned(browser, site.url, { speed: 2 }, withLick('earlyBird', AT_BASS)(songsDone()));
  const page = await openOn(context, site);
  await playLick(page);
  await lickReaches(page, 3, 1);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.locator('.playing').waitFor({ state: 'detached' });
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(1000);
  assert.equal(await page.locator('.playing').count(), 0);
  assert.equal(await lickTitle(page), 'Play it with the bass');
  await playLickNow(page);
  await lickReaches(page, 6, 1);
  return context;
});

test('licks play in flight mode, from a cold open, recordings and all', async (site, browser) => {
  const context = await seasoned(browser, site.url, { speed: 4 }, songsDone());
  const first = await context.newPage();
  await first.goto(site.url);
  await first.evaluate(() => navigator.serviceWorker.ready);
  await first.close();
  site.up = false;
  await context.setOffline(true);
  const page = await context.newPage();
  // Counts the sounds that come from the recordings: they are the only buffer longer than ten seconds.
  await page.addInitScript(() => {
    window.recorded = 0;
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.duration > 10) window.recorded++;
      return start.apply(this, args);
    };
  });
  await page.goto(site.url);
  await button(page, 'Carry on').click();
  assert.equal(await lickTitle(page), 'Hear it');
  await page.locator('.go .orange').waitFor();
  assert.equal(await page.getByText("The sound didn't load.").count(), 0);
  await playLickNow(page);
  await lickReaches(page, 7, 2);
  assert.ok((await page.evaluate(() => window.recorded)) > 20);
  await button(page, 'Stop').click();
  await settle(page);
  await button(page, 'Learn it').click();
  await settle(page);
  await button(page, 'With the bass').click();
  await playLickNow(page);
  await answer(page, 'Clean');
  await text(page, 'Best 60 BPM').waitFor();
  assert.equal((await saved(page)).licks.each.earlyBird.bestBass, 60);
  return context;
});

test('recordings that do not load say so, and can be tried again', async (site, browser) => {
  const context = await seasoned(browser, site.url, { serviceWorkers: 'block' }, songsDone());
  const page = await openOn(context, site);
  let broken = true;
  await page.route('**/kit-*.mp3', async (route) => {
    if (broken) return route.abort();
    await new Promise((r) => setTimeout(r, 900));
    return route.continue();
  });
  await button(page, 'Carry on').click();
  await page.getByText("The sound didn't load. Check you're online, then try again.").waitFor();
  broken = false;
  await settle(page);
  await button(page, 'Try again').click();
  await page.locator('.wait', { hasText: 'Loading the sound' }).waitFor();
  await playLickNow(page);
  await page.locator('.playing').waitFor();
  context.errors.length = 0; // The one that was refused.
  return context;
});

test('every lick fits every phone, still and moving, in its longest key', async (site, browser) => {
  const contexts = [];
  const check = async (size) => {
    const context = await seasoned(browser, site.url, { viewport: size, reducedMotion: 'reduce', serviceWorkers: 'block' });
    contexts.push(context);
    const page = await context.newPage();
    for (const { id, name, bars } of licks) {
      const p = chooseLick(c, withLick(id, { ...AT_DRUMS, bars: bars.map((_, i) => i), key: 'G' })(playDay(chooseKey(c, settled(), today, 'Gb'), today, () => 'nearly')[0]), today, id);
      await page.goto(`${site.url}icons/icon.svg`);
      await writeRecord(page, toSaved(p));
      await page.goto(site.url);
      await ready(page);
      const fits = async (what) => {
        const { over, broken } = await page.evaluate(() => {
          const s = document.querySelector('.screen');
          return {
            over: [s.scrollHeight - s.clientHeight, s.scrollWidth - s.clientWidth],
            broken: [...s.querySelectorAll('svg:not(svg svg), button')].filter((e) => {
              const { width, height, left, right } = e.getBoundingClientRect();
              return width < 10 || height < 10 || left < 0 || right > innerWidth;
            }).map((e) => e.outerHTML.slice(0, 90)),
          };
        });
        assert.deepEqual(over, [0, 0], `${name}, ${what} at ${size.width} x ${size.height}`);
        assert.deepEqual(broken, [], `${name}, ${what}`);
      };
      await fits('Today');
      await button(page, 'Carry on').click();
      await page.locator('.go').waitFor();
      await settle(page);
      await fits('drums');
      await page.getByRole('button', { name: /^Show the notes/ }).click();
      await fits('drums, notes showing');
      await button(page, 'Hear it, done').click();
      await fits('hear');
      await page.locator('.lick-steps button', { hasText: 'Bass' }).click();
      await fits('bass');
      for (let bar = 0; bar < bars.length; bar++) {
        await button(page, `Learn bar ${bar + 1}, done`).click();
        const notes = page.locator('.bar-map button');
        for (let i = 0; i < (await notes.count()); i++) {
          await notes.nth(i).click();
          await fits(`bar ${bar + 1}, note ${i + 1}`);
          assert.ok((await page.locator('.neck').boundingBox()).height >= 100, `${name}, bar ${bar + 1}: the neck can be read`);
        }
      }
      for (const step of [`Learn bar ${bars.length}, done`, 'With the bass, done', 'Drums only']) {
        if (!(await page.locator('.lick-steps [aria-current]').getAttribute('aria-label')).startsWith(step)) await button(page, step).click();
        await playLickNow(page);
        await page.locator('.playing').waitFor();
        await fits(`${step}, moving`);
        await settle(page);
        await button(page, 'Stop').click();
      }
    }
  };
  await Promise.all([IPHONE, MINI_IPHONE, SMALL_IPHONE].map(check));
  return { errors: contexts.flatMap((context) => context.errors) };
});

// Part of a name, or a few with | between them.
const only = process.argv[2];
const waiting = tests.filter((t) => !only || only.split('|').some((part) => t.name.includes(part)));
let failed = 0;

/** Takes flows from the list until it is empty. Each worker has its own browser, and each flow its own site. */
async function work() {
  const browser = await launch();
  for (let next = waiting.shift(); next; next = waiting.shift()) {
    const { name, run } = next;
    const site = await serve();
    const began = Date.now();
    const took = () => `${Math.round((Date.now() - began) / 1000)}s`;
    try {
      const context = await run(site, browser);
      assert.deepEqual(context.errors, [], 'no errors in the page');
      console.log(`pass  ${name} (${took()})`);
    } catch (error) {
      failed++;
      console.log(`FAIL  ${name} (${took()})\n${error.stack}`);
    }
    for (const context of browser.contexts()) await context.close();
    site.close();
  }
  await browser.close();
}

// Most of each flow is waiting on the beat, so a few can share a processor.
const workers = Number(process.env.WORKERS) || Math.min(4, Math.max(2, availableParallelism()));
await Promise.all(Array.from({ length: workers }, work));
process.exit(failed ? 1 : 0);
