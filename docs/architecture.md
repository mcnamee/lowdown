# How lowdown is built

A static web app: TypeScript, React and Vite. No server. Progress stays on the phone.

## Where things are

| Folder | What it holds |
|---|---|
| `src/data/` | The curriculum as data: shapes, keys, where each one sits, key order, tempos, song patterns, and the numbers in each rule |
| `src/music/` | Works out neck positions, and builds a go for each exercise |
| `src/progress/` | Tempo, clean keys, mastered, the key ring, today's practice, stalls, and the words on Today and after a result. The rules for licks are in `licks.ts`, and their words in `lickWords.ts` |
| `src/storage/` | Saving on the phone, versions, backup and restore. `fixtures/` holds results written by the first three releases |
| `src/audio/` | Drum sounds and the beat. The bass and drums for licks, with their recordings in `kit/` |
| `src/pwa/` | Offline saving, updates, and requests to the phone |
| `src/ui/` | Screens and styles |
| `sw/sw.js` | The service worker. `precache.ts` fills in its file list at build time |
| `e2e/` | Browser tests, and pictures of every screen |

`music` and `progress` are plain functions with no screen, sound or storage in them. Files ending in `.testing.ts` are helpers for tests, and are not in the app.

The code calls one shape in one key a **box**, such as `minor:Eb`. The player never sees that word. Progress belongs to shapes, not boxes.

## Choices

- **Curriculum is data.** To change a key name, the key order, a tempo or a rule's number, edit `src/data/curriculum.ts` only. Tests compare it with the tables in `docs/curriculum/v2.md`, and `v1.md` for what it left alone, so they can't drift apart. All 72 shape and key pairs are checked by pitch.
- **Today's practice is worked out, not stored ahead.** `practice.ts` saves the day's key, its shape and the goes played, and works out the next go from those. Changing the key or shape part-way only changes what is left.
- **A go keeps the practice it started in.** A date change half-way, from midnight or the phone's settings, can't move it to another day's practice.
- **One clock.** Every hit is booked about a second ahead on the audio clock, at a time worked out from the start of the go. A timer only does the booking, so a late timer can't make a late beat. The screen reads the same clock on every frame, less the speaker or headphone delay the phone reports.
- **A pause is always safe.** A call, screen lock, app switch or stuck audio clock pauses the go. Only a tap carries on.
- **Paused, the three answers and the screens that explain things ignore taps for 600ms** (`useSettled.ts`), so a double tap presses nothing on the next screen.
- **The How this works demo is a short go** (`buildDemo` in `go.ts`), built by the same code as a real one and drawn with the same parts. It is silent, so it runs on the screen's clock, not the beat.
- **The app turns itself back.** iPhone turns a web app with the phone, and the app can't stop it. `upright.ts` sees which way it went, and the styles turn everything back at full size, safe areas included. The beat keeps going.
- **Sound starts inside the tap.** iPhone needs this. `useSession.ts` calls the beat before anything else can wait. For a go that explains something first, that tap is I'm ready.
- **Progress is one record in IndexedDB,** saved in one step. A result shows as saved only after the phone confirms it.
- **Unreadable data is never thrown away.** The old record is kept to one side if the player starts anyway, and before a restore.
- **Updates wait.** A new version downloads whole or not at all, then takes over at the next launch, before the first screen is drawn. Nothing else reloads the app.
- **No PWA plugin.** The service worker is about 60 lines, and the update rule matters too much to hide.

## Licks: the sound

- **The content is data,** in `src/data/licks.ts`. Tests compare every row with `docs/curriculum/licks.md`, and check every note in all 12 keys.
- **The same beat plays them.** A lick go counts in sixteenths, not eighths. `position()` follows the swing, so the count and lights do too. `slots: Infinity` loops until it is stopped.
- **`soundsAt` in `lickSounds.ts` decides what sounds and when,** with no audio in it, so timing is tested without a phone. `playSound` books one of those on the audio clock.
- **Real recordings,** all in one MP3 of about 0.9 MB. `scripts/kit.py` makes it, and says where they came from. The tone and level the player chose are already in the file, so the phone only plays it.
- **An MP3 gains a little silence at the start, and phones differ in how much they take off.** So the file opens with a click, and every sound is measured from there.
- **There is one recording for each fret from the low F to the A at fret 14 on the G string.** Every second note borrows the one next door, so a repeated note never sounds copied.
- **`kitLoader` gets the file the first time a lick needs it.** It says how much has arrived, and when it has failed. The service worker saves the file with the rest of the app, in the background after the first screen, so licks work offline.
- **To hear them on a computer:** `node e2e/render-licks.mjs <folder>`.

## Licks: the screens

- **`useLick.ts` runs the section,** as `useSession.ts` runs the first three. In a song hands over to it with Next go. Today opens it with Carry on once the first three are over.
- **`src/progress/licks.ts` only ever changes `licks`** in the saved record. A test plays hundreds of made-up days on licks and checks that nothing else moves.
- **Nothing plays without a tap.** Every step opens a still screen. A call, an app switch or Stop goes back to it, and a go that was cut off saves nothing.
- **A practice counts without the lick.** `practiceDays` goes up in the first three sections only.
- **The three minutes count sound only,** and are kept in memory. Closing the app starts them again.
- **`BarMap.tsx` draws the counts, and `LickNeck.tsx` the neck.** Both read the beat, so they can't drift from the sound.
- **The recordings start loading when In a song is saved,** while nothing is playing.

## Icon and splash

- **Icon:** `public/icons/icon.svg` is the drawing. iPhone uses the 180px PNG.
- **First paint:** the page itself holds the wordmark on green, and its styles, so nothing white shows while the app loads. It goes in the same frame as the first real screen. It adds no delay.
- **Launch images:** iPhone shows one before the page paints, but only if its size matches the screen exactly. `launch-screens.ts` lists the sizes. The images are pictures of the first paint, so the two match. A phone that isn't listed goes to the first paint.
- **Not in the offline download:** every phone needs one image, not all of them. Developers report that iOS keeps its own copy when the app is added to the home screen. Apple doesn't document this.
- **After changing the wordmark, the green or the sizes:** run `npm run build`, `npm run launch-images`, then `npm run build` again. A browser test fails if the images are out of date. An installed app may keep the old icon and launch image until it is removed and added again. Removing it can delete progress, so save a backup first.

## Changing what is saved

Any change to `Progress` in `src/progress/types.ts` needs a new version. The steps are at the top of `src/storage/schema.ts`.

| Version | Change |
|---|---|
| 1 | First release |
| 2 | Adds `explained`: the exercises whose How this works has ended in I'm ready. Older data starts with none, so it shows once for everyone |
| 3 | Progress belongs to a shape, not to a shape in one key. Clean keys replace clean days. Adds the key ring, the player's choice of shape, and stalls |
| 4 | Adds `licks`, with everything about licks inside it. Nothing from version 3 is changed |

- An old record is converted once, when the app first opens. The new record and an untouched copy of the old one, named `version-<n>-<date>`, are written in one step. If that fails, nothing is written, the app works from the converted results, and it tries again at the next save or open.
- If an old record can't be converted, it isn't touched. The app says the results didn't load.
- A record from a newer version is never read, moved or written over. This happens when a page stays open while another one updates the app. `withSaved` in `store.ts` refuses it for every read and write, so go through that. The page says to close lowdown and open it again, and offers nothing that saves.
- So don't go back to a release from before a version change once the change is live. It would refuse every phone that had already converted. Fix forward instead.
- A record that is damaged, not newer, is moved to `set-aside-<date>` when the player saves a result anyway, or restores a backup.
- The conversion to version 3 is in `versionTwo.ts`, with its own copy of what version 2 looked like. Don't edit it when the app changes. Its rules are in `docs/curriculum/v2.md`.
- Never edit the files in `src/storage/fixtures/`. The old releases' own code wrote them, so they stand for a real phone. Add new ones at each new version.
- Backups are converted the same way as saved records.
- Restoring a backup keeps what this phone has already explained, and adds what the file has. An old backup can't bring How this works back.

## Commands

| Command | Does |
|---|---|
| `npm install` | First-time set-up |
| `npm run dev` | Runs the app while working on it. No offline saving |
| `npm test` | Unit tests |
| `npm run build` | Type checks and builds to `dist/` |
| `npm run preview` | Serves `dist/` |
| `npm run test:browser` | Plays the built app in Chromium at iPhone size |
| `npm run test:webkit -- <folder>` | Lays every screen out again in WebKit, the engine Safari uses, and compares it with Chromium. Take the screens first with `SNAPSHOTS=1 npm run screens -- <folder>`. Needs Linux with `webkit2gtk-driver` and `xvfb` |
| `npm run test:beat` | Three minutes of real goes, checking beat against screen |
| `npm run screens -- <folder>` | Pictures of every screen |
| `npm run icons` | Redraws the PNG icons from `icon.svg` |
| `npm run launch-images` | Redraws the iPhone launch images from the built app |

Chromium and Safari don't always agree. A picture (`svg`) with no width of its own once filled the whole row in Safari and broke Today, while every Chromium test passed. So give every picture a width in the CSS. Releases run the WebKit check too.

The browser tests run a few at a time. Set `WORKERS=1` to run them one by one, or add part of a name to run only those: `npm run test:browser -- "Reduce Motion"`. Put `|` between a few of them. `npm run screens` takes the same after its folder.

They run at midday, wherever the computer is. `e2e/harness.mjs` sets `TZ` for this, as a run that crossed midnight turned today's practice into yesterday's. Set `SLOW=6` to run the pages six times slower, which finds a test that only passes on a fast machine.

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
