// Shared set-up for the browser tests: a static server at /lowdown/, like GitHub Pages, and an iPhone-sized page.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';
import { settled } from '../src/progress/play.testing.ts';
import { toSaved } from '../src/storage/schema.ts';

// Midday wherever this runs, so a run never crosses midnight and turns today's practice into yesterday's.
const ahead = 12 - new Date().getUTCHours();
process.env.TZ = `Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}`;

export const DIST = new URL('../dist/', import.meta.url).pathname;
/** Screen sizes, with what the clock and home bar take from the top and bottom. */
export const IPHONE = { width: 390, height: 844, clock: 47, homeBar: 34 };
export const MINI_IPHONE = { width: 375, height: 812, clock: 50, homeBar: 34 };
export const SMALL_IPHONE = { width: 375, height: 667, clock: 20, homeBar: 0 };
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.webmanifest': 'application/manifest+json',
};

/** Serves a folder at /lowdown/. Change `folder` to deploy a new version, or `up` to cut it off. */
export async function serve(folder = DIST) {
  const site = { folder, up: true, url: '', close: () => server.close() };
  const server = createServer(async (request, response) => {
    if (!site.up) return request.socket.destroy();
    const path = new URL(request.url, 'http://x').pathname;
    // Chromium asks for this when a test opens a file by itself. The app never does.
    if (path === '/favicon.ico') return response.writeHead(204).end();
    if (!path.startsWith('/lowdown/')) return response.writeHead(404).end();
    const file = normalize(path.slice('/lowdown/'.length)) || '.';
    const name = file === '.' || file === './' ? 'index.html' : file;
    try {
      const body = await readFile(join(site.folder, name));
      response.writeHead(200, { 'content-type': TYPES[extname(name)] ?? 'text/plain', 'cache-control': 'max-age=600' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  site.url = `http://127.0.0.1:${server.address().port}/lowdown/`;
  return site;
}

/** Uses CHROMIUM_PATH, then this workspace's Chromium, then the one Playwright installed. */
const LOCAL = '/opt/pw-browsers/chromium';
const executablePath = process.env.CHROMIUM_PATH ?? (existsSync(LOCAL) ? LOCAL : undefined);

export const launch = () =>
  chromium.launch({
    ...(executablePath && { executablePath }),
    args: ['--autoplay-policy=user-gesture-required'],
  });

/**
 * A phone. `installed` opens it as the home screen app. `speed` runs the audio clock faster, so a
 * whole practice takes seconds. Any page error fails the test.
 */
export async function phone(browser, { installed = true, speed = 1, viewport = IPHONE, ...more } = {}) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'en-AU',
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
    ...more,
  });
  await context.addInitScript(
    ({ installed, speed }) => {
      if (installed) Object.defineProperty(navigator, 'standalone', { value: true });
      if (speed !== 1) {
        const Real = AudioContext;
        window.AudioContext = class extends Real {
          get currentTime() {
            return super.currentTime * speed;
          }
          get outputLatency() {
            return 0;
          }
        };
      }
    },
    { installed, speed },
  );
  const errors = [];
  context.on('page', (page) => {
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  });
  context.errors = errors;
  // Chromium has no notch, so tell each page how much of the screen the clock and home bar take.
  const { clock = 0, homeBar = 0 } = viewport;
  const newPage = context.newPage.bind(context);
  context.newPage = async () => {
    const page = await newPage();
    page.cdp = await context.newCDPSession(page);
    // SLOW=6 runs the page six times slower, to find a test that only passes on a fast machine.
    if (process.env.SLOW) await page.cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SLOW) });
    await safeAreas(page, { top: clock, bottom: homeBar });
    return page;
  };
  context.setDefaultTimeout(15_000);
  return context;
}

/**
 * How many pixels clearly differ between two PNGs. The smoothing on a curved edge varies a little
 * from one drawing to the next, so near misses don't count.
 */
export const pixelsApart = (page, one, two) =>
  page.evaluate(
    async (sources) => {
      const [a, b] = await Promise.all(
        sources.map(async (source) => {
          const image = new Image();
          image.src = `data:image/png;base64,${source}`;
          await image.decode();
          const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d');
          canvas.drawImage(image, 0, 0);
          return canvas.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      if (a.length !== b.length) return Infinity;
      let apart = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (Math.max(...[0, 1, 2].map((c) => Math.abs(a[i + c] - b[i + c]))) > 64) apart++;
      }
      return apart;
    },
    [one.toString('base64'), two.toString('base64')],
  );

const safeAreas = (page, { top = 0, right = 0, bottom = 0, left = 0 }) =>
  page.cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left } });

/** Turns the phone on its side, as iOS does it: the page turns too, and the insets move to the ends. */
export async function turn(page, phone, way) {
  const { width, height, clock, homeBar } = phone;
  const upright = way === 'upright';
  await page.cdp.send('Emulation.setDeviceMetricsOverride', {
    width: upright ? width : height,
    height: upright ? height : width,
    deviceScaleFactor: 2,
    mobile: true,
    screenOrientation: {
      upright: { type: 'portraitPrimary', angle: 0 },
      left: { type: 'landscapePrimary', angle: 90 },
      right: { type: 'landscapeSecondary', angle: 270 },
    }[way],
  });
  const ends = homeBar ? clock : 0;
  await safeAreas(page, upright ? { top: clock, bottom: homeBar } : { left: ends, right: ends, bottom: homeBar ? 21 : 0 });
  await page.waitForTimeout(150);
}

/** What the glass shows. Playwright's own picture would stand the phone back up first. */
export const picture = async (page) =>
  Buffer.from((await page.cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64');

/** The first real screen is up. On a slow machine it can come well after the page has loaded. */
export const ready = async (page) => {
  await page.locator('.screen').waitFor();
  await page.locator('#splash').waitFor({ state: 'detached' });
};

/** Paused, the three answers and How this works ignore taps for their first 600ms. */
export const settle = (page) => page.waitForTimeout(700);

export const button = (page, name) => page.getByRole('button', { name, exact: true });
export const text = (page, words) => page.getByText(words, { exact: true });
export const saved = async (page) => (await savedRecord(page))?.progress;
/** The record as it is stored, version and all. */
export const savedRecord = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('lowdown', 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const get = open.result.transaction('saved').objectStore('saved').get('progress');
          get.onsuccess = () => {
            open.result.close();
            resolve(get.result);
          };
        };
      }),
  );
/** Puts a saved record, exactly as given, on the phone before the app opens. */
export async function seed(context, url, record) {
  const page = await context.newPage();
  await page.goto(`${url}icons/icon.svg`);
  await page.evaluate(
    (record) =>
      new Promise((resolve) => {
        const open = indexedDB.open('lowdown', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('saved');
        open.onsuccess = () => {
          const tx = open.result.transaction('saved', 'readwrite');
          tx.objectStore('saved').put(record, 'progress');
          tx.oncomplete = () => (open.result.close(), resolve());
        };
      }),
    record,
  );
  await page.close();
}

/** The same phone, for a player who has been through every How this works. `progress` is what else is on it. */
export async function seasoned(browser, url, options, progress = settled()) {
  const context = await phone(browser, options);
  await seed(context, url, toSaved(progress));
  return context;
}

/** Taps Play, Loop or Hear on a lick's still screen, once the recordings are in and it takes taps again. */
export async function playLickNow(page) {
  await page.locator('.lick .settling').waitFor();
  await settle(page);
  await page.locator('.lick .settling').waitFor();
  await page.locator('.lick .wait').waitFor({ state: 'detached' });
  await settle(page);
  await page.locator('.go .orange').click();
  await page.locator('.playing, .lick-result').first().waitFor();
}

/** Waits for a moment in a lick: a sixteenth of a bar, from 0, and which bar of the lick it is in when two are up. */
export const lickReaches = (page, slot, bar = null) =>
  page.waitForFunction(
    ({ slot, bar }) => {
      // Fail at once, with what is there instead.
      if (!document.querySelector('.playing')) throw new Error(`Not playing: ${document.querySelector('.say, .screen')?.innerText}`);
      const maps = [...document.querySelectorAll('.playing .bar-map')];
      return maps.some((map) => {
        const counts = [...map.querySelectorAll('.ct')].filter((ct) => ct.getAttribute('font-size') !== '16');
        return counts.findIndex((ct) => ct.classList.contains('lit')) === slot && (bar === null || map.getAttribute('aria-label').startsWith(`Bar ${bar}.`));
      });
    },
    { slot, bar },
    { polling: 'raf', timeout: 60_000 },
  );

/** From How this works to the first Get set. */
export async function throughHow(page) {
  await settle(page);
  await button(page, 'Show me').click();
  await settle(page);
  await button(page, "I'm ready").click();
}
