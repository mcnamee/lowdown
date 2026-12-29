# How lowdown is built

A static web app: TypeScript, React and Vite. No server. Progress stays on the phone.

## Where things are

| Folder | What it holds |
|---|---|
| `src/data/` | The curriculum as data: keys, shapes, boxes, practice order, tempos, patterns, and the numbers in each rule |
| `src/music/` | Works out neck positions, and builds a go for each exercise |
| `src/progress/` | Tempo, clean days, mastered, today's box, order of goes, wording after a result |
| `src/storage/` | Saving on the phone, versions, backup and restore |
| `src/audio/` | Drum sounds and the beat |
| `src/pwa/` | Offline saving, updates, and requests to the phone |
| `src/ui/` | Screens and styles |
| `sw/sw.js` | The service worker. `precache.ts` fills in its file list at build time |
| `e2e/` | Browser tests, and pictures of every screen |

`music` and `progress` are plain functions with no screen, sound or storage in them.

## Choices

- **Curriculum is data.** To change a key name, the practice order, a tempo or a rule's number, edit `src/data/curriculum.ts` only. Tests compare it with the tables in `docs/curriculum/v1.md`, so the two can't drift apart.
- **One clock.** Every hit is booked about a second ahead on the audio clock, at a time worked out from the start of the go. A timer only does the booking, so a late timer can't make a late beat. The screen reads the same clock on every frame, less the speaker or headphone delay the phone reports.
- **A pause is always safe.** A call, screen lock, app switch or stuck audio clock pauses the go. Only a tap carries on.
- **Paused and the three answers ignore taps for 600ms** (`useSettled.ts`), so a second stab at Pause presses nothing.
- **The app turns itself back.** iPhone turns a web app with the phone, and the app can't stop it. `upright.ts` sees which way it went, and the styles turn everything back at full size, safe areas included. The beat keeps going.
- **Sound starts inside the tap.** iPhone needs this. `useSession.ts` calls the beat before anything else can wait.
- **Progress is one record in IndexedDB,** saved in one step. A result shows as saved only after the phone confirms it.
- **Unreadable data is never thrown away.** The old record is kept to one side if the player starts anyway, and before a restore.
- **Updates wait.** A new version downloads whole or not at all, then takes over at the next launch, before the first screen is drawn. Nothing else reloads the app.
- **No PWA plugin.** The service worker is about 60 lines, and the update rule matters too much to hide.

## Icon and splash

- **Icon:** `public/icons/icon.svg` is the drawing. iPhone uses the 180px PNG.
- **First paint:** the page itself holds the wordmark on green, and its styles, so nothing white shows while the app loads. It goes in the same frame as the first real screen. It adds no delay.
- **Launch images:** iPhone shows one before the page paints, but only if its size matches the screen exactly. `launch-screens.ts` lists the sizes. The images are pictures of the first paint, so the two match. A phone that isn't listed goes to the first paint.
- **Not in the offline download:** every phone needs one image, not all of them. Developers report that iOS keeps its own copy when the app is added to the home screen. Apple doesn't document this.
- **After changing the wordmark, the green or the sizes:** run `npm run build`, `npm run launch-images`, then `npm run build` again. A browser test fails if the images are out of date. An installed app may keep the old icon and launch image until it is removed and added again. Removing it can delete progress, so save a backup first.

## Changing what is saved

Any change to `Progress` in `src/progress/types.ts` needs a new version. The steps are at the top of `src/storage/schema.ts`.

## Commands

| Command | Does |
|---|---|
| `npm install` | First-time set-up |
| `npm run dev` | Runs the app while working on it. No offline saving |
| `npm test` | Unit tests |
| `npm run build` | Type checks and builds to `dist/` |
| `npm run preview` | Serves `dist/` |
| `npm run test:browser` | Plays the built app in Chromium at iPhone size |
| `npm run test:beat` | Three minutes of real goes, checking beat against screen |
| `npm run screens -- <folder>` | Pictures of every screen |
| `npm run icons` | Redraws the PNG icons from `icon.svg` |
| `npm run launch-images` | Redraws the iPhone launch images from the built app |

The browser commands use the Chromium at `CHROMIUM_PATH`, then `/opt/pw-browsers/chromium`, then the one from `npx playwright-core install chromium`.

## How releases work

Anything that lands on `main` is published. `.github/workflows/publish.yml` does it.

1. **A pull request to `main`** runs the checks: types, unit tests, the build, and the browser tests at iPhone size. Nothing is published.
2. **Merging it** runs the same checks again on `main`. If they pass, that exact build goes to GitHub Pages at `/lowdown/`. If anything fails, the live app stays as it was.
3. **One release at a time.** A newer one waits for the one in progress. If several are waiting, only the newest runs.
4. **On the phone,** the app downloads the new version in the background and uses it the next time it is opened. A practice is never interrupted.

To publish by hand, run "Check and publish" from the Actions tab on `main`. On any other branch it only runs the checks.

To undo a release, revert the change on `main`. If a release changed how progress is saved, don't revert that part. The older app can't read newer data.

`npm run test:beat` isn't part of this. It takes four minutes in real time and measures timing, which a shared machine can upset. Run it by hand after changing anything in `src/audio/`.

The repo needs two settings. Pages must use GitHub Actions as its source. `main` needs a rule that changes arrive by pull request with the "check" job passing, or a direct push publishes without review.

`BASE_PATH=/lowdown/` pins the address in the build. Without it, paths are relative and `dist/` works on any static https host.
