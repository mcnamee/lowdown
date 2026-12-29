import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { LAUNCH_FOLDER, launchImage, launchMedia, launchScreens } from '../../launch-screens.ts';

const PUBLIC = new URL('../../public/', import.meta.url);

/** Size and colour type from a PNG's header. Colour type 2 has no transparency. */
function png(file: string) {
  const bytes = readFileSync(new URL(file, PUBLIC));
  expect(bytes.toString('latin1', 1, 4)).toBe('PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), colour: bytes[25] };
}

it.each(launchScreens)('launch image for $phones matches its media query', (screen) => {
  const [, width, height, scale] = /device-width: (\d+)px.*device-height: (\d+)px.*pixel-ratio: (\d)/.exec(
    launchMedia(screen),
  )!.map(Number);
  expect(png(launchImage(screen))).toEqual({ width: width! * scale!, height: height! * scale!, colour: 2 });
});

it('has one launch image for each screen and no strays', () => {
  expect(new Set(launchScreens.map(launchMedia)).size).toBe(launchScreens.length);
  expect(readdirSync(new URL(LAUNCH_FOLDER, PUBLIC)).sort()).toEqual(
    launchScreens.map((s) => launchImage(s).slice(LAUNCH_FOLDER.length)).sort(),
  );
});

it('home screen icons are the size they claim, with no transparency', () => {
  expect(png('icons/apple-touch-icon.png')).toEqual({ width: 180, height: 180, colour: 2 });
  const manifest = JSON.parse(readFileSync(new URL('manifest.webmanifest', PUBLIC), 'utf8'));
  expect(manifest.short_name).toBe('lowdown');
  for (const { src, sizes } of manifest.icons) {
    expect(existsSync(new URL(src, PUBLIC))).toBe(true);
    const { width, height, colour } = png(src);
    expect(`${width}x${height} ${colour}`).toBe(`${sizes} 2`);
  }
});
