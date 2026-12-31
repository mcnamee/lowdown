# Brief: licks, the fourth section

30 December 2026. This is version two, step two. It replaces what `v2.md` says about riffs in the brief, curriculum outline and design where they differ.

## What the player asked for

"Could you add a fourth section for learning a cool bass lick?" Earlier: "end with learning an interesting riff/doodle (one that impresses friends)".

Version two, step one is live and the player says it works well.

## Decisions

- **It is a fourth section.** Major scale, new shape, In a song, then the lick. The first three stay as they are.
- **The word is "lick"**, the player's own. Not riff or doodle.
- **It adds about 3 minutes,** so a practice is about 13 minutes. Finishing without the lick still counts as a practice.
- **One lick at a time,** kept across days until it is the player's. They can swap to another lick at any time without losing anything.
- **The path is always the same:** hear it, learn it slowly one bar at a time, play the whole thing with the app's bass, then play it with drums only.
- **The app plays the bass line,** made in the browser like the drums. Bass must be clear on an iPhone speaker, not only on headphones.
- **All licks are original.** No copies of known ones.
- **It must sound good early.** The first lick needs only the Major scale and should be playable in the first few days.
- **Today's key by default,** when the lick suits it. A lick that depends on open strings names its own key.
- **A finished lick joins "Your licks" on Progress,** where it can be played again.
- **Nothing starts without a tap,** and the first lick is explained first, like every other exercise.

## Decided after the player listened, 31 December 2026

The player said: "Go ahead with all of the licks, picking over finger". Where this differs from anything else in `docs/`, this wins.

- **Ten licks:** Early Bird, Down in Egypt, Side Door, Kitchen Light, Slow Pour, Take Your Time, Two Storey, Sunday Shoes, Oil Stain and Hallway. Front Step and Slow Stairs are out, as the player found them weak.
- **The bass is a real one played with a pick:** the CC0 "babyblue" recordings (`docs/spikes/README.md`). The licks use the real recorded drums from the same trial, with ghost notes and open hi-hat. The other three sections keep the drums they have.
- **The app should sound like the trial recordings:** swing, late bass, slides, hammers and dead notes included. The count and lights follow the swing.
- **It all works offline.** Keep the recordings small, and load them so that opening the app is not slowed down.
- **Stop ends a lick go without a result.** Nothing is saved.
- **A practice counts as done after the first three sections.** The lick is extra.
- **Drums only hides the numbers but shows the rhythm.**
- **Lists of licks may scroll** now there are ten. "All six" in the wording becomes "all ten", taken from the data.
- **A note may ring over the bar line.** When one bar loops alone, it stops at the bar line.

## Acceptance criteria

1. Today shows four sections in order, readable at 375 x 667, with one Start button.
2. Before playing, the player can hear the whole lick with drums, and see each note light up with its string, fret and finger.
3. Each bar can be learnt alone, slowly, on a loop, and the player decides when to move on.
4. The player can play the whole lick with the app's bass on or off.
5. Rhythm is shown in counts (1 e & a), never notation. Notes are numbers.
6. Every note, fret and finger is checked by test in every key the lick offers. No fret below 0 or above 14.
7. Progress on a lick survives closing the app. Finished licks show on Progress and can be replayed.
8. All results saved by version two, step one survive the update, and old backups still load.
9. It works in flight mode, and all earlier checks still pass.

## Before the saved format changes

An old Safari tab must not save over newer results. That fix has to be live before licks are.

## Out of scope

Recording or listening to the player, tab notation, sharing, licks written by the player.
- Minor pentatonic as a seventh shape. Offered to the player, not answered yet.
