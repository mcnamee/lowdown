// Lays every screen out again in WebKit, the engine Safari uses, and compares it with Chromium.
// Chromium alone once hid a fault that broke Today on the player's iPhone.
//
//   npm run build
//   SNAPSHOTS=1 npm run screens -- <folder>
//   npm run test:webkit -- <folder>
//
// Needs Linux with `webkit2gtk-driver` and `xvfb`. It checks layout only, not taps or sound.
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { DIST, launch } from './harness.mjs';

const folder = process.argv[2];
const WORKERS = Number(process.env.WORKERS) || 3;
/** A line of text may wrap once more in one engine than the other. That is up to 24px. */
const TOLERANCE = 30;

const styles = readFileSync(join(DIST, 'index.html'), 'utf8').match(/<style[^>]*>[\s\S]*?<\/style>/g).join('\n');
// A phone on its side is turned by script, so those screens can't be laid out from a snapshot.
const names = readdirSync(folder)
  .filter((file) => file.endsWith('.json') && !file.includes('on-its-side'))
  .map((file) => file.slice(0, -5));
if (names.length === 0) throw new Error(`No snapshots in ${folder}`);
const read = (name) => JSON.parse(readFileSync(join(folder, `${name}.json`), 'utf8'));

const pageFor = ({ clock, homeBar, html }) => `<!doctype html><html lang="en-AU"><head><base href="/lowdown/">${styles}<style>
  :root { --safe-top: ${clock}px; --safe-bottom: ${homeBar}px; --safe-left: 0px; --safe-right: 0px; }
  * { animation: none !important; transition: none !important; }
</style></head><body><div id="root">${html}</div></body></html>`;

const server = createServer(async (request, response) => {
  const file = decodeURIComponent(new URL(request.url, 'http://x').pathname).replace('/lowdown/', '');
  const html = (body) => response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(body);
  if (file === 'phone') return html('<!doctype html><body style="margin:0"><iframe id="phone" style="border:0;display:block"></iframe>');
  if (file.startsWith('snapshot/')) return html(pageFor(read(file.slice('snapshot/'.length))));
  try {
    const type = file.endsWith('.woff2') ? 'font/woff2' : 'text/plain';
    const body = await readFile(join(DIST, file));
    response.writeHead(200, { 'content-type': type }).end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/lowdown/phone`;

/** Runs in both engines: opens a screen in a phone-sized frame and measures everything in it. */
const measure = async (name, width, height, scrolled) => {
  const frame = document.querySelector('#phone');
  frame.style.width = `${width}px`;
  frame.style.height = `${height}px`;
  await new Promise((resolve) => {
    frame.onload = resolve;
    frame.src = `/lowdown/snapshot/${encodeURIComponent(name)}`;
  });
  const page = frame.contentDocument;
  const fonts = await Promise.all([page.fonts.load('700 40px DynaPuff'), page.fonts.load('600 18px Outfit')]);
  if (fonts.some((found) => found.length === 0)) throw new Error('The fonts did not load');
  const screen = page.querySelector('.screen');
  screen.scrollTop = scrolled;
  const all = [...page.querySelectorAll('#root *')].filter((e) => !e.parentElement.closest('svg'));
  return {
    over: [screen.scrollHeight - screen.clientHeight, screen.scrollWidth - screen.clientWidth],
    boxes: all.map((e) => {
      const { width, height } = e.getBoundingClientRect();
      return { what: `${e.tagName.toLowerCase()} ${e.getAttribute('class') ?? ''}`.trim(), width, height };
    }),
  };
};
const call = (args) => `(${measure})(${args.map((a) => JSON.stringify(a)).join(', ')})`;

/** WebKit, driven the way every browser can be. */
async function webkit(n) {
  const display = `:${90 + n}`;
  const port = 4600 + n;
  const screen = spawn('Xvfb', [display, '-screen', '0', '1000x1000x24'], { stdio: 'ignore' });
  const env = { ...process.env, DISPLAY: display, GDK_BACKEND: 'x11', LIBGL_ALWAYS_SOFTWARE: '1' };
  for (const name of ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy']) delete env[name];
  const driver = spawn('WebKitWebDriver', [`--port=${port}`], { env, stdio: 'ignore' });
  for (const child of [screen, driver]) child.on('error', (error) => (console.error(error.message), process.exit(1)));
  const send = async (method, path, body) => {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, { method, body: body && JSON.stringify(body) });
    const { value } = await response.json();
    if (value?.error) throw new Error(`${value.error}: ${value.message}`);
    return value;
  };
  for (let tries = 0; ; tries++) {
    await wait(250);
    const ready = await send('GET', '/status').then((status) => status.ready, () => false);
    if (ready) break;
    if (tries > 40) throw new Error('WebKit did not start');
  }
  const { sessionId } = await send('POST', '/session', { capabilities: {} });
  const session = `/session/${sessionId}`;
  await send('POST', `${session}/url`, { url });
  return {
    async run(code) {
      const script = `const done = arguments[0]; ${code}.then((value) => done({ value }), (error) => done({ error: String(error) }));`;
      const { value, error } = await send('POST', `${session}/execute/async`, { script, args: [] });
      if (error) throw new Error(error);
      return value;
    },
    async close() {
      await send('DELETE', session).catch(() => {});
      driver.kill();
      screen.kill();
    },
  };
}

let failed = 0;
const waiting = [...names];
async function work(_, n) {
  const browser = await launch();
  const chromium = await browser.newPage({ viewport: { width: 1000, height: 1000 } });
  await chromium.goto(url);
  const safari = await webkit(n + 1);
  for (let name = waiting.shift(); name; name = waiting.shift()) {
    const { width, height, scrolled } = read(name);
    const code = call([name, width, height, scrolled]);
    const [a, b] = await Promise.all([chromium.evaluate(code), safari.run(code)]);
    const faults = a.boxes.flatMap(({ what, ...is }, i) => {
      const other = b.boxes[i];
      const apart = Math.max(Math.abs(is.width - other.width), Math.abs(is.height - other.height));
      const size = (box) => `${Math.round(box.width)} x ${Math.round(box.height)}`;
      return apart > TOLERANCE ? [`${what} is ${size(other)}, not ${size(is)}`] : [];
    });
    // Screens that scroll on purpose may be a line longer. The rest must fit.
    if (b.over[0] > 1 && a.over[0] <= 1) faults.push(`${b.over[0]}px too tall`);
    if (b.over[1] > 1) faults.push(`${b.over[1]}px too wide`);
    if (faults.length === 0) continue;
    failed++;
    console.log(`FAIL  ${name}\n      ${faults.slice(0, 4).join('\n      ')}`);
  }
  await safari.close();
  await browser.close();
}
await Promise.all(Array.from({ length: WORKERS }, work));
server.close();
console.log(`${names.length - failed} of ${names.length} screens match in WebKit`);
process.exit(failed ? 1 : 0);
