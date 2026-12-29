// Draws the PNG icons from public/icons/icon.svg. Run only when the drawing changes.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const dir = new URL('../public/icons/', import.meta.url);
const svg = readFileSync(new URL('icon.svg', dir), 'utf8');
// Pulls the dots inside the middle 80%, which is all a round Android mask keeps.
const maskable = svg.replace('id="dots"', 'transform="translate(90 90) scale(.8) translate(-90 -90)"');

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium' });
for (const [name, size, art] of [
  ['apple-touch-icon', 180, svg],
  ['icon-192', 192, svg],
  ['icon-512', 512, svg],
  ['icon-maskable-512', 512, maskable],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${art}`);
  await page.screenshot({ path: new URL(`${name}.png`, dir).pathname });
  await page.close();
}
await browser.close();
