// Draws the iPhone launch images from the built app's own first paint, so the two always match.
// Run `npm run build` first, and build again after.
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { launch } from '../e2e/harness.mjs';
import { launchImage, launchScreens } from '../launch-screens.ts';

const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const folder = new URL('../public/', import.meta.url);
rmSync(new URL('launch/', folder), { recursive: true, force: true });
mkdirSync(new URL('launch/', folder));

const browser = await launch();
for (const screen of launchScreens) {
  const { width, height, scale } = screen;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, javaScriptEnabled: false });
  await page.setContent(html);
  await page.screenshot({ path: new URL(launchImage(screen), folder).pathname });
  await page.close();
}
await browser.close();
