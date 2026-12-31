// Renders licks to WAV files through the app's own code, in Chromium, to listen to.
//   node e2e/render-licks.mjs <folder> [part of a name] [key, such as Eb] [tempo]
// Each is eight bars at its target tempo, in the key of D unless told otherwise.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { launch } from './harness.mjs';

const [folder, only = '', key = 'D', tempo] = process.argv.slice(2);
if (!folder) throw new Error('Say where to put them');
mkdirSync(folder, { recursive: true });

const RATE = 48_000;
/** Four bytes a sample, so nothing is lost. */
function wav(samples) {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + samples.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(3, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 4, 28);
  head.writeUInt16LE(4, 32);
  head.writeUInt16LE(32, 34);
  head.write('data', 36);
  head.writeUInt32LE(samples.length, 40);
  return Buffer.concat([head, samples]);
}

const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
await server.listen();
const browser = await launch();
try {
  const page = await browser.newPage();
  await page.goto(`${server.resolvedUrls.local[0]}icons/icon.svg`);
  const names = await page.evaluate(async () => (await import('/src/data/licks.ts')).licks.map((l) => l.name));
  for (const [i, name] of names.entries()) {
    if (!name.toLowerCase().includes(only.toLowerCase())) continue;
    const { samples, peak, took } = await page.evaluate(
      async ({ i, key, tempo, RATE }) => {
        const [{ curriculum }, { licks }, { lickLine }, { kitLoader }, { lickOutput, playSound, soundsAt }] = await Promise.all(
          ['data/curriculum', 'data/licks', 'music/lick', 'audio/kit', 'audio/lickSounds'].map((m) => import(`/src/${m}.ts`)),
        );
        const start = performance.now();
        await kitLoader.load();
        const took = performance.now() - start;
        const { kit } = kitLoader.getState();
        const lick = licks[i];
        const speed = tempo ?? lick.targetTempo;
        const slots = 128;
        const sixteenth = 15 / speed;
        const zero = 0.1 + 16 * sixteenth;
        const context = new OfflineAudioContext(1, Math.ceil((zero + slots * sixteenth + 0.6) * RATE), RATE);
        const output = lickOutput(context);
        const line = lickLine(curriculum, lick, key, { bar: null, bass: true });
        for (let slot = -16; slot < slots; slot++)
          for (const sound of soundsAt(line, slot, { from: 0, slots, tempo: speed, zero })) playSound(context, output, kit, sound);
        const data = (await context.startRendering()).getChannelData(0);
        const bytes = new Uint8Array(data.buffer);
        let text = '';
        for (let n = 0; n < bytes.length; n += 8192) text += String.fromCharCode(...bytes.subarray(n, n + 8192));
        return { samples: btoa(text), peak: data.reduce((most, x) => Math.max(most, Math.abs(x)), 0), took };
      },
      { i, key, tempo: tempo ? Number(tempo) : undefined, RATE },
    );
    writeFileSync(join(folder, `${i + 1}-${name.toLowerCase().replaceAll(' ', '-')}.wav`), wav(Buffer.from(samples, 'base64')));
    console.log(`${name}: peak ${peak.toFixed(2)}${took > 1 ? `, recordings ready in ${Math.round(took)} ms` : ''}`);
  }
} finally {
  await browser.close();
  await server.close();
}
