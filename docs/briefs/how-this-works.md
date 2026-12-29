# Brief: How this works

## Why

The player opened the published app and said: "I just don't get how the app works. When I press start, it just jumps into moving notes."

The app never says that it is a play-along, that it can't hear the bass, or what each exercise asks for. Get set gives one line for a few seconds and then starts by itself.

The player is not a beginner. They know the standard scale shape and count easily. They need the app explained, not the bass.

## What to build

1. **A "How this works" screen for each exercise.** It opens before the player's first go of that exercise, in place of Get set starting by itself. It has a few short lines and a slow demo on the neck. Nothing starts until the player taps **I'm ready**. Then Get set runs as it does now.
2. **The app explained once.** The first time, before anything else, it also says: play along on your bass, the app can't hear you, you say how it went at the end.
3. **The shape is showing on the first go of each exercise.** This only applies the first time ever, not for each new box. Those goes don't count towards mastered, which is the current rule. Say so plainly. After that go, the player's own Hidden or Showing choice applies.
4. **A "How this works" button** to see it again at any time, from Today and from Paused. Reading it from Paused never loses the go.

## Starting words

- **The app:** "Play along on your bass. lowdown can't hear you, so you say how it went."
- **Any start:** one number to start on. Up to the top, down to the bottom, back to your start, in eighths. The big number stays put until it's time for a new start.
- **Any order:** numbers in a jumbled order. Play each one twice, in quarters. "Next" is what's coming.
- **In a song:** the big number is the chord the band is on. Play its root six times in eighths, then two notes that walk to the next chord.

## Acceptance criteria

1. On a phone with no "seen it" record, including one that already has results from the first release, the first Start shows How this works. Nothing moves on to a go until I'm ready is tapped.
2. Each exercise shows its own explanation once, before its first go. It doesn't come back by itself.
3. Each demo matches its exercise exactly: right notes, order and rhythm for the box being played. It is slow enough to follow and can be watched again. With Reduce Motion on, it still makes sense.
4. The first go of each exercise has the shape showing, and says it won't count towards mastered. The player can choose to hide it.
5. How this works can be opened from Today and Paused, for any of the three exercises.
6. Results and backups from the first release still load, unchanged. A permanent test covers this.
7. It fits at 375 x 667, 375 x 812 and 390 x 844 with real safe areas, with no scrolling to reach I'm ready.
8. It works in flight mode, and follows the teaching rules in `CLAUDE.md`.
9. Someone who has never seen the app can say, after the first screen, what to play and what to do at the end.

## Not included

New exercises, bass sounds, listening to the player, or changes to tempo and mastery rules.
