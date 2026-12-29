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
- **Sound starts inside the tap.** iPhone needs this. `useSession.ts` calls the beat before anything else can wait.
- **Progress is one record in IndexedDB,** saved in one step. A result shows as saved only after the phone confirms it.
- **Unreadable data is never thrown away.** The old record is kept to one side if the player starts anyway, and before a restore.
- **Updates wait.** A new version downloads whole or not at all, then takes over at the next launch, before the first screen is drawn. Nothing else reloads the app.
- **No PWA plugin.** The service worker is about 60 lines, and the update rule matters too much to hide.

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

The browser commands use the Chromium at `CHROMIUM_PATH`, or `/opt/pw-browsers/chromium`.

## Hosting

Put `dist/` on any static host with https. Paths are relative, so it works at `/lowdown/` as it is. To pin the address, build with `BASE_PATH=/lowdown/`.
