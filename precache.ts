import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';
import { LAUNCH_FOLDER } from './launch-screens.ts';

/** Writes dist/sw.js with a hash of every built file, so an update installs whole or not at all. */
export function precache(): Plugin {
  let outDir = 'dist';
  let root = '.';
  return {
    name: 'lowdown-precache',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => relative(outDir, join(f.parentPath, f.name)).split(sep).join('/'))
        .filter((f) => f !== 'sw.js' && !f.startsWith('.') && !f.startsWith(LAUNCH_FOLDER))
        .sort()
        .map((f) => ({
          // Ask for the folder, not index.html, because some hosts redirect index.html.
          url: f === 'index.html' ? './' : f,
          integrity: `sha256-${createHash('sha256').update(readFileSync(join(outDir, f))).digest('base64')}`,
        }));
      const worker = readFileSync(join(root, 'sw/sw.js'), 'utf8');
      const version = createHash('sha256')
        .update(worker + JSON.stringify(files))
        .digest('hex')
        .slice(0, 12);
      const out = worker
        .replace("'__VERSION__'", () => JSON.stringify(version))
        .replace("'__FILES__'", () => JSON.stringify(JSON.stringify(files)));
      if (out.includes("'__")) throw new Error('sw.js placeholders were not filled');
      writeFileSync(join(outDir, 'sw.js'), out);
    },
  };
}
