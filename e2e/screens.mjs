// Takes 2x pictures of every screen for review: node e2e/screens.mjs <folder>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { curriculum as c } from '../src/data/curriculum.ts';
import { chooseBox, endPractice } from '../src/progress/practice.ts';
import { applyResult, explain } from '../src/progress/rules.ts';
import { addDays, localDate, noProgress } from '../src/progress/types.ts';
import { button, IPHONE, launch, MINI_IPHONE, phone, picture, seed, serve, settle, SMALL_IPHONE, turn } from './harness.mjs';

const folder = process.argv[2] ?? 'screens';
mkdirSync(folder, { recursive: true });
const today = localDate();
const ago = (n) => addDays(today, -n);
const go = (box, exercise, more = {}) => (p) =>
  applyResult(c, p, { box, exercise, tempo: 100, shapeShown: false, result: 'clean', date: ago(3), ...more });
const all = (p, ...steps) => steps.reduce((now, step) => step(now), p);
const day = (box, date, ids = c.exercises.map((e) => e.id)) => (p) => all(p, ...ids.map((id) => go(box, id, { date })));
const own = (...boxes) => (p) => all(p, ...boxes.flatMap((box) => [day(box, ago(5)), day(box, ago(4))]));
const at = (box, date = today) => (p) => chooseBox(c, p, date, box);
const save = (p) => ({ version: 2, progress: p });

const never = noProgress();
/** Has been through How this works for all three. */
const fresh = explain(never, ...c.exercises.map((e) => e.id));
const months = all(
  fresh,
  own('home:G', 'home:A', 'home:D', 'basement:A'),
  day('home:Eb', ago(5)),
  day('home:Eb', ago(4), ['anyStart', 'anyOrder']),
  day('basement:D', ago(5)),
  day('basement:D', ago(4), ['anyStart']),
  go('nextDoor:G', 'anyStart', { tempo: 70, shapeShown: true }),
);
const almost = all(fresh, day('home:G', ago(4)), day('home:G', ago(1), ['anyStart', 'anyOrder']), (p) => ({ ...p, practice: null }));

const browser = await launch();
const site = await serve();
const sizes = [['', IPHONE], ['mini-', MINI_IPHONE], ['small-', SMALL_IPHONE]];
const only = process.argv[3];

async function shoot(name, progress, steps, options = {}) {
  if (only && !name.includes(only)) return;
  const take = async ([prefix, viewport]) => {
    const context = await phone(browser, { viewport, ...options });
    await seed(context, site.url, (progress ?? fresh).version ? progress : save(progress ?? fresh));
    const page = await context.newPage();
    if (options.clock) await page.clock.setFixedTime(options.clock);
    await page.goto(site.url);
    await steps?.(page, viewport);
    await page.waitForTimeout(options.settle ?? 450);
    writeFileSync(join(folder, `${prefix}${name}.png`), await picture(page));
    const over = await page.evaluate(() => {
      const s = document.querySelector('.screen');
      return [s.scrollHeight - s.clientHeight, s.scrollWidth - s.clientWidth];
    });
    if (over[0] > 1 || over[1] > 1) console.log(`${prefix}${name} is ${over[0]}px too tall, ${over[1]}px too wide`);
    if (context.errors.length) console.log(prefix, name, context.errors);
    await context.close();
  };
  await Promise.all(sizes.map(take));
}

const start = (page) => button(page, 'Start').click();
const tab = (page) => button(page, 'Grid').click();
const cell = async (page, name) => {
  await tab(page);
  await page.getByRole('button', { name: new RegExp(`^${name},`) }).click();
};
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
const quick = { speed: 60 };
const finish = async (page, result) => {
  await start(page);
  await page.getByRole('heading', { name: 'How was that?' }).waitFor({ timeout: 60_000 });
  await settle(page);
  if (result) await page.locator('.rate').nth(['clean', 'nearly', 'notYet'].indexOf(result)).click();
};
/** Has today's practice up to the given exercise, at a tempo. */
const upTo = (box, exercise, tempo, more = {}) => (p) => {
  const ids = c.exercises.map((e) => e.id);
  const before = ids.slice(0, ids.indexOf(exercise));
  let now = all(p, at(box));
  now = all(now, ...before.map((id) => go(box, id, { date: today, tempo: 100, ...more })));
  const saved = now.boxes[box] ?? { showing: false, lastGo: 0, pattern: 'A', exercises: {} };
  const old = saved.exercises[exercise] ?? { nearlies: 0, cleanDays: [], bestClean: null };
  return {
    ...now,
    boxes: { ...now.boxes, [box]: { ...saved, showing: more.showing ?? false, exercises: { ...saved.exercises, [exercise]: { ...old, nextTempo: tempo } } } },
  };
};
const live = { settle: 0 };

await shoot('01-install', null, (p) => p.getByText('Ready for flight mode.').waitFor(), { installed: false });
await shoot('01-install-not-iphone-safari', null, (p) => p.getByText('Ready for flight mode.').waitFor(), { installed: false, userAgent: 'Mozilla/5.0 (Macintosh) Chrome/140 Safari/537.36' });
await shoot('02-today-first-use', never);
await shoot('02-today-a-few-months-in', all(months, at('home:G')));
await shoot('02-today-new-shape', all(fresh, at('nextDoor:Gb')));
await shoot('02-today-open-strings', all(fresh, at('home:E')));
await shoot('02-today-away', all(fresh, go('home:G', 'anyStart', { date: ago(9), tempo: 80 })));
await shoot('02-today-done', all(fresh, day('home:G', today), endPractice));
await shoot('02-today-all-mastered', all(fresh, own(...c.practiceOrder)));
await shoot('02-today-results-not-loaded', { version: 1, progress: { broken: true } });
await shoot('03-get-set-any-start', null, start);
await shoot('03-get-set-any-order-count-in', all(fresh, upTo('home:G', 'anyOrder', 90)), async (p) => {
  await start(p);
  await p.locator('.count.big span.on', { hasText: '2' }).waitFor();
}, live);
await shoot('03-get-set-in-a-song-showing', all(fresh, upTo('home:G', 'inASong', 80, { showing: true })), start);
await shoot('03-get-set-open-string', all(fresh, at('nextDoor:D')), async (p) => { await start(p); await p.getByRole('button', { name: /^Hide the shape/ }).click(); });
await shoot('04-any-start-hidden', null, playTo(19), live);
await shoot('04-any-start-showing', all(fresh, at('basement:A')), playTo(5), live);
await shoot('05-any-order-showing', all(fresh, upTo('home:G', 'anyOrder', 90, { showing: true })), playTo(6), live);
await shoot('06-any-order-hidden', all(fresh, upTo('home:G', 'anyOrder', 90)), playTo(1), live);
await shoot('07-in-a-song-showing', all(fresh, upTo('home:G', 'inASong', 80, { showing: true })), playTo(10), live);
await shoot('08-in-a-song-hidden', all(fresh, upTo('home:G', 'inASong', 80)), playTo(14), live);
await shoot('08-in-a-song-last-bar', all(fresh, upTo('home:G', 'inASong', 140)), playTo(122), live);
await shoot('08-in-a-song-last-bar-showing', all(fresh, upTo('home:G', 'inASong', 140, { showing: true })), playTo(122), live);
await shoot('09-paused', all(fresh, upTo('home:G', 'anyOrder', 90)), async (p) => { await playTo(4)(p); await button(p, 'Pause').click(); });
await shoot('09-paused-shape-opened', all(fresh, upTo('home:G', 'anyOrder', 90)), async (p) => { await playTo(4)(p); await button(p, 'Pause').click(); await settle(p); await p.locator('.show-shape').click(); });
await shoot('09-on-its-side-left', all(fresh, upTo('home:G', 'anyOrder', 90)), async (p, size) => { await playTo(4)(p); await turn(p, size, 'left'); }, live);
await shoot('09-on-its-side-right-paused', all(fresh, upTo('home:G', 'anyOrder', 90)), async (p, size) => { await playTo(4)(p); await button(p, 'Pause').click(); await turn(p, size, 'right'); });
await shoot('09-paused-shape-was-showing', all(fresh, at('home:E')), async (p) => { await start(p); await button(p, 'Pause').click(); });
await shoot('09-carry-on-count-in', all(fresh, upTo('home:G', 'anyOrder', 90)), async (p) => { await playTo(18)(p); await button(p, 'Pause').click(); await settle(p); await button(p, 'Carry on').click(); await p.locator('.cells .on', { hasText: '3' }).waitFor(); }, live);
await shoot('09-paused-no-sound', null, async (p) => {
  await p.evaluate(() => { AudioContext.prototype.resume = () => new Promise(() => {}); Object.defineProperty(AudioContext.prototype, 'state', { get: () => 'suspended' }); });
  await start(p);
  await p.getByText("Sound didn't start. Tap to try again.").waitFor();
});
await shoot('10-result-any-order', all(fresh, upTo('home:G', 'anyOrder', 90)), (p) => finish(p), quick);
await shoot('10-result-any-start', all(fresh, at('basement:A')), (p) => finish(p), quick);
await shoot('10-result-in-a-song', all(fresh, upTo('home:G', 'inASong', 80)), (p) => finish(p), quick);
await shoot('10-result-save-failed', null, async (p) => {
  await finish(p);
  await p.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await p.locator('.rate').first().click();
}, quick);
await shoot('11-saved-first-day', all(fresh, upTo('home:G', 'anyOrder', 90)), (p) => finish(p, 'clean'), quick);
await shoot('11-saved-below-target', null, (p) => finish(p, 'clean'), quick);
await shoot('11-saved-passed', all(almost, at('home:G'), (p) => ({ ...p, boxes: { ...p.boxes, 'home:G': { ...p.boxes['home:G'], exercises: { ...p.boxes['home:G'].exercises, anyStart: { ...p.boxes['home:G'].exercises.anyStart, cleanDays: [ago(4)] } } } } })), (p) => finish(p, 'clean'), quick);
await shoot('11-saved-now-hide-it', all(fresh, at('basement:A')), (p) => finish(p, 'clean'), quick);
await shoot('11-saved-nearly', null, (p) => finish(p, 'nearly'), quick);
await shoot('11-saved-not-yet', null, (p) => finish(p, 'notYet'), quick);
await shoot('11-saved-not-yet-at-50', all(fresh, upTo('home:G', 'anyStart', 50)), (p) => finish(p, 'notYet'), quick);
await shoot('11-saved-nearly-twice-at-50', all(fresh, upTo('home:G', 'anyStart', 50), (p) => ({ ...p, boxes: { ...p.boxes, 'home:G': { ...p.boxes['home:G'], exercises: { anyStart: { nextTempo: 50, nearlies: 1, cleanDays: [], bestClean: null } } } } })), (p) => finish(p, 'nearly'), quick);
await shoot('11-saved-not-yet-at-50-showing', all(fresh, upTo('home:G', 'anyStart', 50, { showing: true })), (p) => finish(p, 'notYet'), quick);
await shoot('11-saved-mastered-next-door-g-flat', all(fresh, day('nextDoor:Gb', ago(4)), day('nextDoor:Gb', ago(1), ['anyStart', 'anyOrder']), at('nextDoor:Gb'), go('nextDoor:Gb', 'anyStart', { date: today }), go('nextDoor:Gb', 'anyOrder', { date: today })), (p) => finish(p, 'clean'), quick);
await shoot('11-saved-mastered', all(almost, at('home:G'), go('home:G', 'anyStart', { date: today }), go('home:G', 'anyOrder', { date: today })), (p) => finish(p, 'clean'), quick);
await shoot('11-saved-return-visit-miss', all(months, at('home:G'), go('home:G', 'anyStart', { date: today })), (p) => finish(p, 'notYet'), quick);
await shoot('11-saved-practice-over', all(fresh, at('home:G'), go('home:G', 'inASong', { date: today, result: 'nearly' })), (p) => finish(p, 'nearly'), quick);
await shoot('12-grid-a-few-months-in', months, tab);
await shoot('12-grid-first-day', null, tab);
await shoot('12-grid-all-mastered', all(fresh, own(...c.practiceOrder)), tab);
await shoot('12-grid-restore-question', null, async (p) => {
  await tab(p);
  const file = JSON.stringify({ app: 'lowdown', savedAt: new Date().toISOString(), ...save(months) });
  await p.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(file) });
});
await shoot('12-grid-wrong-file', null, async (p) => {
  await tab(p);
  await p.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from('no') });
});
await shoot('13-one-box', months, (p) => cell(p, 'Home in E flat'));
await shoot('13-one-box-not-started', months, (p) => cell(p, 'Next Door in G flat'));
await shoot('13-one-box-mastered', months, (p) => cell(p, 'Home in G'));
await shoot('13-one-box-shape', months, async (p) => { await cell(p, 'Home in E flat'); await button(p, 'Look at the shape').click(); });
await shoot('14-low-and-high', all(fresh, upTo('basement:A', 'anyOrder', 60, { showing: true })), playTo(6), live);
await shoot('15-open-strings', all(fresh, upTo('nextDoor:D', 'anyOrder', 60, { showing: true })), playTo(9), live);
await shoot('21-home-in-e', all(fresh, upTo('home:E', 'anyOrder', 60, { showing: true })), playTo(6), live);
// How this works. A box and exercise the player has never been shown.
const show = async (p) => { await settle(p); await button(p, 'Show me').click(); };
const demoAt = (slot) => async (p) => {
  await start(p);
  await show(p);
  await p.waitForTimeout(700 + slot * 600);
};
const only1 = (exercise) => (p) => ({ ...p, explained: p.explained.filter((id) => id !== exercise) });
const first = (box, exercise, more) => all(fresh, upTo(box, exercise, 70, more), only1(exercise));
const opened = async (p) => button(p, 'How this works').click();
const still = { ...live, reducedMotion: 'reduce' };
await shoot('16-how-words-first-ever', never, start);
await shoot('16-how-words-any-order', first('home:G', 'anyOrder'), start);
await shoot('16-how-words-in-a-song', first('home:G', 'inASong'), start);
await shoot('16-how-words-from-today', months, opened);
await shoot('16-how-words-from-today-in-a-song', months, async (p) => { await opened(p); await settle(p); await button(p, 'In a song').click(); });
await shoot('16-how-demo-any-start-waiting', never, async (p) => { await start(p); await show(p); }, live);
await shoot('16-how-demo-any-start', never, demoAt(4), live);
await shoot('16-how-demo-any-start-end', never, demoAt(17), live);
await shoot('16-how-demo-shape-hidden', never, async (p) => { await demoAt(3)(p); await button(p, 'Hide the shape').click(); }, live);
await shoot('16-how-demo-low-and-high', all(never, at('basement:Gb')), demoAt(10), live);
await shoot('16-how-demo-any-order', first('home:G', 'anyOrder'), demoAt(6), live);
await shoot('16-how-demo-any-order-end', first('home:G', 'anyOrder'), demoAt(15), live);
await shoot('16-how-demo-in-a-song', first('home:G', 'inASong'), demoAt(7), live);
await shoot('16-how-demo-in-a-song-end', first('nextDoor:D', 'inASong'), demoAt(17), live);
await shoot('16-how-demo-from-today', months, async (p) => { await opened(p); await show(p); await p.waitForTimeout(2500); }, live);
await shoot('16-how-demo-from-paused', all(fresh, upTo('basement:A', 'inASong', 80)), async (p) => { await playTo(4)(p); await button(p, 'Pause').click(); await settle(p); await opened(p); await show(p); await p.waitForTimeout(5300); }, live);
await shoot('16-how-reduce-motion-any-start', never, async (p) => { await start(p); await show(p); }, still);
await shoot('16-how-reduce-motion-any-order', first('home:G', 'anyOrder'), async (p) => { await start(p); await show(p); }, still);
await shoot('16-how-reduce-motion-in-a-song', first('basement:A', 'inASong'), async (p) => { await start(p); await show(p); }, still);
await shoot('16-how-reduce-motion-from-today', months, async (p) => { await opened(p); await show(p); }, still);
await shoot('16-how-first-get-set', never, async (p) => { await start(p); await show(p); await settle(p); await button(p, "I'm ready").click(); await p.waitForTimeout(3500); }, live);
await shoot('16-how-saved-shape-hidden-again', never, async (p) => { await start(p); await show(p); await settle(p); await button(p, "I'm ready").click(); await p.getByRole('heading', { name: 'How was that?' }).waitFor({ timeout: 60_000 }); await settle(p); await p.locator('.rate').nth(1).click(); }, quick);
await browser.close();
site.close();
