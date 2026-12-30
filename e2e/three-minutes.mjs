// Plays real goes for three minutes of audio in Chromium, and compares three things on every eighth:
// when each hit is booked, what the audio clock says, and what is on the screen.
import assert from 'node:assert/strict';
import { button, launch, seasoned, serve, settle } from './harness.mjs';

const browser = await launch();
const site = await serve();
const context = await seasoned(browser, site.url);
await context.addInitScript(() => {
  window.hits = [];
  window.lit = [];
  const { start } = AudioBufferSourceNode.prototype;
  AudioBufferSourceNode.prototype.start = function (at) {
    window.audio = this.context;
    window.hits.push({ at, early: at - this.context.currentTime });
    return start.call(this, at);
  };
  let last;
  const look = () => {
    const cell = document.querySelector('.playing .cells .on');
    if (cell !== last && cell) window.lit.push(window.audio.currentTime - (window.audio.outputLatency || window.audio.baseLatency));
    last = cell;
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
});
const page = await context.newPage();
await page.goto(site.url);
await button(page, 'Start').click();
let total = 0;
let worstHit = 0;
let worstScreen = 0;
let leastEarly = Infinity;
let late = 0;
let seen = 0;
while (total < 180) {
  await page.getByRole('heading', { name: 'How was that?' }).waitFor({ timeout: 120_000 });
  const { hits, lit } = await page.evaluate(() => ({ hits: window.hits.splice(0), lit: window.lit.splice(0) }));
  const times = [...new Set(hits.map((h) => h.at))];
  const slot = (times.at(-1) - times[4]) / 127;
  const zero = times[4];
  assert.equal(times.length, 132, 'four counts and 128 eighths');
  assert.ok(Math.abs(slot - 30 / Math.round(30 / slot)) < 1e-9, 'a whole tempo');
  worstHit = Math.max(worstHit, ...times.slice(4).map((t, i) => Math.abs(t - zero - i * slot)));
  worstScreen = Math.max(worstScreen, ...lit.map((t, i) => Math.abs(t - zero - i * slot)));
  late += lit.filter((t, i) => Math.abs(t - zero - i * slot) >= 0.05).length;
  seen += lit.length;
  leastEarly = Math.min(leastEarly, ...hits.slice(4).map((h) => h.early));
  assert.equal(lit.length, 128, 'every eighth was lit');
  total += 128 * slot;
  console.log(
    `${Math.round(30 / slot)} BPM, ${Math.round(total)} s so far.`,
    `Worst hit ${(worstHit * 1000).toFixed(4)} ms out, worst screen ${(worstScreen * 1000).toFixed(1)} ms late,`,
    `hits booked at least ${(leastEarly * 1000).toFixed(0)} ms ahead.`,
  );
  await settle(page);
  await page.locator('.rate').nth(1).click();
  await button(page, 'Next go').click();
}
const ms = (seconds) => `${(seconds * 1000).toFixed(1)} ms`;
assert.ok(worstHit < 0.001, `a hit was ${ms(worstHit)} out`);
// Usually up to 40 ms here, so one dropped frame fails it. Run it with nothing else going.
assert.ok(worstScreen < 0.05, `the screen was ${ms(worstScreen)} out, on ${late} of ${seen} eighths`);
await browser.close();
site.close();
