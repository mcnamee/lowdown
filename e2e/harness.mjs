// Shared set-up for the browser tests: a static server at /lowdown/, like GitHub Pages, and an iPhone-sized page.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';

export const DIST = new URL('../dist/', import.meta.url).pathname;
export const IPHONE = { width: 390, height: 844 };
export const SMALL_IPHONE = { width: 375, height: 667 };
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

/** Serves a folder at /lowdown/. Change `folder` to deploy a new version, or `up` to cut it off. */
export async function serve(folder = DIST) {
  const site = { folder, up: true, url: '', close: () => server.close() };
  const server = createServer(async (request, response) => {
    if (!site.up) return request.socket.destroy();
    const path = new URL(request.url, 'http://x').pathname;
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

export const launch = () =>
  chromium.launch({
    executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium',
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
  context.setDefaultTimeout(15_000);
  return context;
}

export const button = (page, name) => page.getByRole('button', { name, exact: true });
export const text = (page, words) => page.getByText(words, { exact: true });
export const saved = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('lowdown', 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const get = open.result.transaction('saved').objectStore('saved').get('progress');
          get.onsuccess = () => {
            open.result.close();
            resolve(get.result?.progress);
          };
        };
      }),
  );
/** Puts progress on the phone before the app opens. */
export async function seed(context, url, progress) {
  const page = await context.newPage();
  await page.goto(`${url}icons/icon.svg`);
  await page.evaluate(
    (progress) =>
      new Promise((resolve) => {
        const open = indexedDB.open('lowdown', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('saved');
        open.onsuccess = () => {
          const tx = open.result.transaction('saved', 'readwrite');
          tx.objectStore('saved').put(progress, 'progress');
          tx.oncomplete = () => (open.result.close(), resolve());
        };
      }),
    progress,
  );
  await page.close();
}
