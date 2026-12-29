// Plays the built app in Chromium at iPhone size. Run `npm run build` first.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launchImage, launchMedia, launchScreens } from '../launch-screens.ts';
import { button, DIST, IPHONE, launch, MINI_IPHONE, phone, pixelsApart, saved, serve, settle, SMALL_IPHONE, text, turn } from './harness.mjs';

const browser = await launch();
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
  await text(page, 'Get set').waitFor();
  if (tempo) {
    await pause(page);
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
  // The new version is told apart by its base path: whichever one this build doesn't use.
  const pinned = readFileSync(join(DIST, 'index.html'), 'utf8').includes('src="/lowdown/');
  const newBase = pinned ? './' : '/lowdown/';
  const folder = mkdtempSync(join(tmpdir(), 'lowdown-v2-'));
  execFileSync('npx', ['vite', 'build', '--outDir', folder, '--emptyOutDir'], {
    env: { ...process.env, BASE_PATH: newBase },
    stdio: 'ignore',
  });
  const newScript = `script[src^="${newBase}assets/"]`;
  const isNew = (page) => page.evaluate((script) => Boolean(document.querySelector(script)), newScript);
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

test('every link in the page works at /lowdown/, and launch images stay out of the offline download', async (site) => {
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

test('each iPhone picks one launch image, and the first paint matches it', async (site) => {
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

test('the splash stays until progress has loaded, then goes at once', async (site) => {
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

test('a double tap on Pause, or a late one, presses nothing else', async (site) => {
  const context = await phone(browser, { speed: 10 });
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
  assert.equal(await page.evaluate(() => window.stabs), 18, 'six buttons, three times');
  assert.equal(await heading(page, 'Paused.').count(), 1, 'still paused');
  assert.equal(await page.locator('.tempo b').textContent(), '70', 'tempo not touched');
  assert.equal(await page.locator('.neck').count(), 0, 'shape not opened');
  await button(page, 'Carry on').click();
  await heading(page, 'How was that?').waitFor();
  await settle(page);
  assert.equal(await page.evaluate(() => window.stabs), 27, 'three answers, three times');
  assert.equal(await heading(page, 'How was that?').count(), 1);
  assert.equal((await saved(page)).goCount, 0, 'nothing answered by accident');
  await answer(page, 'Nearly');
  await heading(page, 'Nearly.').waitFor();
  assert.equal((await saved(page)).goCount, 1);
  return context;
});

test('Get set says what to play, and holds eight seconds the first time and four after', async (site) => {
  const context = await phone(browser, { speed: FAST });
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
      // The clock runs fast here, so a slow machine adds a little. Only four or eight matters.
      if (began !== null) window.holds.push(at - began < 6 ? 4 : 8);
      began = null;
      return start.call(this, at);
    };
  });
  const page = await context.newPage();
  await page.goto(site.url);
  const holds = () => page.evaluate(() => window.holds.splice(0));
  await button(page, 'Start').click();
  await text(page, 'Up to the top, down to the bottom, back to the start.').waitFor();
  await playGo(page);
  assert.deepEqual(await holds(), [8]);
  await answer(page, 'Nearly');
  await button(page, 'Next go').click();
  await playGo(page);
  assert.deepEqual(await holds(), [4]);
  await answer(page, 'Nearly');
  await button(page, 'Next go').click();
  await text(page, 'Play each note twice.').waitFor();
  await playGo(page);
  assert.deepEqual(await holds(), [8]);
  for (let i = 0; i < 2; i++) {
    await answer(page, 'Nearly');
    await button(page, 'Next go').click();
    await playGo(page);
  }
  assert.deepEqual(await holds(), [4, 4]);
  await answer(page, 'Nearly');
  await button(page, 'Next go').click();
  await text(page, 'Root six times, then walk to the next chord.').waitFor();
  await playGo(page);
  assert.deepEqual(await holds(), [8]);
  await context.close();

  // At real speed, there is time to change the shape. It starts the same wait again.
  const slow = await phone(browser);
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

test('Any start comes back in on its start note after a pause', async (site) => {
  const context = await phone(browser);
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

test('a phone on its side keeps the full upright screen, either way round', async (site) => {
  let context;
  for (const size of [IPHONE, MINI_IPHONE, SMALL_IPHONE]) {
    await context?.close();
    context = await phone(browser, { viewport: size });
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
  const began = Date.now();
  const took = () => `${Math.round((Date.now() - began) / 1000)}s`;
  try {
    const context = await run(site);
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
process.exit(failed ? 1 : 0);
