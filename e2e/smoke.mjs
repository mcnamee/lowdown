// Plays the built app in Chromium at iPhone size. Run `npm run build` first.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { button, launch, phone, saved, serve, text } from './harness.mjs';

const browser = await launch();
const tests = [];
const test = (name, run) => tests.push({ name, run });
const FAST = 40;

const answer = (page, name) => page.locator('.rate', { has: page.locator('b', { hasText: name }) }).click();
const heading = (page, name) => page.getByRole('heading', { name, exact: true });

/** From Get set to the result screen, at the exercise's target tempo if asked. */
async function playGo(page, { tempo } = {}) {
  await text(page, 'Get set').waitFor();
  if (tempo) {
    await button(page, 'Pause').click();
    await heading(page, 'Paused.').waitFor();
    while (Number(await page.locator('.tempo b').textContent()) < tempo) await button(page, 'Faster').click();
    await button(page, 'Carry on').click();
  }
  await heading(page, 'How was that?').waitFor();
}

test('first open to a saved result, then a reload keeps it', async (site) => {
  const context = await phone(browser, { installed: false, speed: FAST });
  const page = await context.newPage();
  await page.goto(site.url);
  await text(page, 'Put it on your home screen.').waitFor();
  await text(page, 'Ready for flight mode.').waitFor();
  await button(page, 'Use it in Safari for now').click();
  await heading(page, "Today's practice").waitFor();
  assert.equal(await page.locator('.box-name').textContent(), 'Home in G');
  assert.deepEqual(await page.locator('.tempos dd').allTextContents(), ['70 BPM', '60 BPM', '70 BPM']);
  assert.equal(await button(page, 'Hidden').getAttribute('aria-pressed'), 'true');
  await button(page, 'Start').click();
  await page.getByText('1 at E string, fret 3, middle finger.').waitFor();
  await playGo(page);
  assert.equal(await saved(page).then((p) => p.goCount), 0, 'nothing is saved before a tap');
  await answer(page, 'Clean');
  await heading(page, 'Clean.').waitFor();
  await text(page, 'Same again, a touch quicker.').waitFor();
  const before = await saved(page);
  assert.equal(before.goCount, 1);
  assert.equal(before.boxes['home:G'].exercises.anyStart.nextTempo, 80);

  // Change result replaces it.
  await button(page, 'Change result').click();
  await answer(page, 'Not yet');
  await heading(page, 'Not yet.').waitFor();
  assert.equal((await saved(page)).goCount, 1);
  assert.equal((await saved(page)).boxes['home:G'].exercises.anyStart.nextTempo, 60);

  await page.reload();
  await button(page, 'Use it in Safari for now').click();
  await text(page, 'Home in G').waitFor();
  await page.waitForFunction(() => document.querySelector('.tempos dd')?.textContent === '60 BPM');
  return context;
});

test('a box goes to mastered across two dates, not one', async (site) => {
  const context = await phone(browser, { speed: FAST });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(2026, 2, 1, 9));
  await page.goto(site.url);
  const openBox = async () => {
    await button(page, 'Grid').click();
    await page.getByRole('button', { name: /^Home in G,/ }).click();
    await button(page, 'Practise this one').click();
  };
  const practise = async () => {
    for (const tempo of [100, 90, 100]) {
      await playGo(page, { tempo });
      await answer(page, 'Clean');
      await page.locator('.saved').waitFor();
      const next = button(page, 'Next go');
      if (await next.count()) await next.click();
    }
  };
  await button(page, 'Start').click();
  await practise();
  await text(page, '1 of 2 days').waitFor();
  await text(page, '3 goes. Home in G.').waitFor();
  // Again on the same date: still one day.
  await button(page, 'Go again').click();
  await practise();
  await text(page, 'Today is already counted. Come back another day.').waitFor();
  await button(page, 'Back to Today').click();
  await heading(page, 'Done for today.').waitFor();

  await page.clock.setFixedTime(new Date(2026, 2, 2, 9));
  await page.reload();
  await text(page, 'Home in A').waitFor();
  await openBox();
  await practise();
  await heading(page, 'Home in G is yours.').waitFor();
  await button(page, 'Back to Today').click();
  await button(page, 'Grid').click();
  await page.getByRole('button', { name: 'Home in G, mastered' }).waitFor();
  await text(page, '1 mastered.').waitFor();

  // A miss on a later visit changes nothing but the tempo.
  await page.clock.setFixedTime(new Date(2026, 2, 3, 9));
  await page.getByRole('button', { name: 'Home in G, mastered' }).click();
  await text(page, 'Mastered. It stays that way.').waitFor();
  await button(page, 'Practise this one').click();
  await playGo(page);
  await answer(page, 'Not yet');
  await text(page, 'Still mastered').waitFor();
  assert.equal((await saved(page)).boxes['home:G'].exercises.anyStart.cleanDays.length, 2);
  return context;
});

test('showing the shape at any point stops a go counting', async (site) => {
  const context = await phone(browser, { speed: 20 });
  const page = await context.newPage();
  await page.goto(site.url);
  await button(page, 'Start').click();
  await button(page, 'Pause').click();
  for (let i = 0; i < 3; i++) await button(page, 'Faster').click();
  await button(page, 'Carry on').click();
  await page.locator('.playing').waitFor();
  await button(page, 'Pause').click();
  await page.locator('.show-shape').click();
  await page.locator('.neck').waitFor();
  await page.locator('.show-shape', { hasText: 'Hide it again' }).click();
  await button(page, 'Carry on').click();
  await page.locator('.playing .pill', { hasText: 'Showing' }).waitFor();
  assert.equal(await page.locator('.neck').count(), 0);
  await heading(page, 'How was that?').waitFor();
  await answer(page, 'Clean');
  await text(page, 'Now hide it.').waitFor();
  assert.deepEqual((await saved(page)).boxes['home:G'].exercises.anyStart, {
    nextTempo: 100,
    nearlies: 0,
    cleanDays: [],
    bestClean: null,
  });
  return context;
});

test('backup, then restore on a clean phone', async (site) => {
  const context = await phone(browser, { speed: FAST });
  const page = await context.newPage();
  await page.goto(site.url);
  await button(page, 'Start').click();
  await playGo(page);
  await answer(page, 'Clean');
  await button(page, 'Done for today').click();
  await button(page, 'Grid').click();
  const downloading = page.waitForEvent('download');
  await button(page, 'Save backup').click();
  const buffer = readFileSync(await (await downloading).path());
  await text(page, 'Backup saved.').waitFor();
  const original = await saved(page);
  await context.close();

  const other = await phone(browser);
  const clean = await other.newPage();
  await clean.goto(site.url);
  await button(clean, 'Grid').click();
  const picker = clean.locator('input[type=file]');
  await picker.setInputFiles({ name: 'photo.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await text(clean, "That isn't a lowdown backup. Nothing changed.").waitFor();
  const upload = { name: 'b.json', mimeType: 'application/json', buffer };
  await picker.setInputFiles(upload);
  await button(clean, "Keep what's here").click();
  await text(clean, '36 boxes. Start with Home in G.').waitFor();
  await picker.setInputFiles(upload);
  await button(clean, 'Replace').click();
  await text(clean, 'Your progress is back.').waitFor();
  assert.deepEqual(await saved(clean), original);
  await clean.reload();
  await button(clean, 'Grid').click();
  await text(clean, '1 on the go.').waitFor();
  return other;
});

test('a full practice with the network off, from a cold open', async (site) => {
  const context = await phone(browser, { speed: FAST });
  const first = await context.newPage();
  await first.goto(site.url);
  await first.evaluate(() => navigator.serviceWorker.ready);
  await first.close();
  site.up = false;
  await context.setOffline(true);
  const page = await context.newPage();
  await page.goto(site.url);
  await button(page, 'Start').click();
  const played = [];
  for (let go = 1; go <= 7; go++) {
    played.push(await page.locator('.get-set h1').textContent());
    await playGo(page);
    await answer(page, 'Nearly');
    if (go < 7) await button(page, 'Next go').click();
  }
  await text(page, '7 goes. Home in G.').waitFor();
  assert.deepEqual(played.join(), 'Any start,Any start,Any order,Any order,Any order,In a song,In a song');
  assert.ok(await page.evaluate(() => document.fonts.check('700 40px DynaPuff') && document.fonts.check('18px Outfit')));
  await page.reload();
  await heading(page, 'Done for today.').waitFor();
  return context;
});

test('an update waits for the next open, and never stops a go', async (site) => {
  const folder = mkdtempSync(join(tmpdir(), 'lowdown-v2-'));
  execFileSync('npx', ['vite', 'build', '--outDir', folder, '--emptyOutDir'], {
    env: { ...process.env, BASE_PATH: '/lowdown/' },
    stdio: 'ignore',
  });
  const isNew = (page) => page.evaluate(() => Boolean(document.querySelector('script[src^="/lowdown/"]')));
  const context = await phone(browser);
  const page = await context.newPage();
  await page.goto(site.url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await button(page, 'Start').click();
  await page.locator('.count.big .on').waitFor();
  site.folder = folder;
  await page.evaluate(async () => {
    window.stillHere = true;
    const registration = await navigator.serviceWorker.getRegistration();
    await registration.update();
    while (!registration.waiting) await new Promise((r) => setTimeout(r, 50));
  });
  await page.locator('.playing').waitFor();
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => window.stillHere), true);
  await button(page, 'Pause').click();
  await button(page, 'Finish here').click();
  await text(page, 'New version ready. It loads next time you open.').waitFor();
  assert.equal(await isNew(page), false);
  await page.close();
  const next = await context.newPage();
  await next.goto(site.url);
  await next.waitForFunction(() => document.querySelector('script[src^="/lowdown/"]') && document.querySelector('.today'));
  assert.equal(await text(next, 'New version ready. It loads next time you open.').count(), 0);
  return context;
});

test('a half-finished deploy never replaces the saved app', async (site) => {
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

test('hiding the app pauses the go, and it waits for a tap', async (site) => {
  const context = await phone(browser);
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

const only = process.argv[2];
let failed = 0;
for (const { name, run } of tests.filter((t) => !only || t.name.includes(only))) {
  const site = await serve();
  try {
    const context = await run(site);
    assert.deepEqual(context.errors, [], 'no errors in the page');
    console.log(`pass  ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n${error.stack}`);
  }
  for (const context of browser.contexts()) await context.close();
  site.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
