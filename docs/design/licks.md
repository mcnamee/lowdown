# Licks design

The fourth section. Brief: `docs/briefs/licks.md`. Notes, rules and most wording: `docs/curriculum/licks.md`. This replaces "Room for riffs" in `v2.md`. Anything not mentioned here stays as in `v1.md` and `v2.md`.

- Picture: `licks-mockup.png`. The new and changed screens, at 390 x 844 and then 375 x 667.
- Mock-up: `licks-mockup.html`. It adds every other screen, redrawn with the new licks. Tap a playing screen to set it moving at real speed, with its swing, without sound. Other buttons do nothing.
- Lick names, their order and how many there are always come from the data. It is ten now.

## The idea

**A bar is a map you can read at a glance.** Two rows, two beats each. The count runs along the top, and each note is a circle under its count. It is the app's count strip with the notes hung from it.

**Still, then moving.** Every step has a still screen that says what to do, and a moving screen with one job. The still screen waits as long as the player likes. Nothing starts without a tap.

**The path is always on show.** A row of steps across the top: Hear, Bar 1, Bar 2, Bass, Drums. Ticks behind, the current one lit, the rest to come.

## Flow

```
In a song, saved -> next tile "Next, your lick" -> Next go
  -> How this works: Your lick (first time only)
  -> Hear it -> Learn bar 1 -> ... last bar -> With the bass -> Drums only -> Lick finished
Each step:  still screen -> tap -> 4 second wait -> one-bar count-in -> playing -> Stop, or it ends
Today -> Change: Lick -> Today
Progress -> One lick -> Play it -> still screen
```

| Step | How it ends | Then |
|---|---|---|
| Hear it | Three times through, or twice for four bars. Or Stop | Still screen with [Learn it] |
| Learn a bar | [Got it] | Still screen for the next bar, or With the bass |
| | [Stop] | Still screen for the same bar |
| With the bass, Drums only | Eight bars | Result, then Result saved |
| | [Stop] | Still screen. Nothing is saved |

## The bar map

Used on every lick screen. One drawing, made from the lick's data.

| Part | Look | Means |
|---|---|---|
| Row | 8 cells, one sixteenth each. A row is two beats | Top row is beats 1 and 2, bottom row is 3 and 4 |
| Beat panel | Two shades of moss, 4 cells each | One beat |
| Count over a note | Bright, 850 weight | Play here |
| Count with no note | 72% cream, 600 weight | Leave it empty |
| Count playing now | Dark on a cream block | The beat is here |
| Circle | The app's note dot: hollow waiting, solid now, purple with a cream ring next | A note |
| Tail | 9px bar to the end of the note, with a round end | Hold it |
| Tail cut off square at the right edge | Runs to the very edge of the panel | It keeps ringing in the next row, or the next bar |
| Tail from the left edge, with no circle | Starts square at the edge | Still ringing from before. Don't play |
| Two circles in a lilac capsule | "hammer" or "slide" under them | Pluck the first only |
| Small dashed circle with a cross | "dead" under it | Touch the string, don't press |
| Blank circle | Drums only. Tails, capsules and crosses stay | The rhythm and touch stay, the number is hidden |

- **Why two rows:** 16 cells across a phone are 22px each, too small for a number. Eight are 44px, so sixteenths side by side still fit a 42px circle.
- **Circle size:** 43px with one bar up. With two bars up, 42px when still and 40px when playing, or 36px for both at 375 x 667. Every lick has sixteenths side by side, so there is no larger size.
- **The number says which note. The neck says where.** String, fret and finger stay on the neck, as everywhere else. The map never places notes by string or height, so it can't be read as tab or notation.
- The words "hammer", "slide", "dead" and "still ringing" show on still screens and while learning a bar. A row without one is 14px shorter. With two bars moving they go, and the drawing stays. At 375 x 667 they also go on "That was the lick" and on the failed screen.
- "low", "high" and "flat" sit inside the circle, as on the neck. See Number labels.
- The orange 1 keeps its second ring.
- VoiceOver on a still screen reads each note as a button: "& of 2, note 3, D string, fret 4, index finger."

### A note that rings over the bar line

Early Bird and Down in Egypt both do this, from bar 1 into bar 2. The drawing follows the data, so any lick can.

| Where | What shows |
|---|---|
| End of the bar | The circle on the "a" of 4. Its tail runs to the edge of the panel and is cut off square |
| Start of the next bar | The tail comes in from the left edge for the rest of its length, with no circle. The counts above it are dim, as there is nothing to play. "still ringing" sits under it, left-aligned with the panel |
| While it rings | The lit count moves to 1 in the new bar. The circle in the old bar goes back to waiting. On the neck the note stays solid, and the next note is already purple |
| Last bar round to the first | The same. The tail comes into bar 1 only from the second time round. It never shows on a still screen or the first time, as nothing is ringing yet |
| The very last bar of a go | The circle has no tail. It stops at the bar line |
| One bar alone, still or looping | The outgoing tail ends at the bar line, so a note on the "a" of 4 has no tail. Nothing comes in at the start: beat 1 is simply empty |
| Drums only | The same tails, with a blank circle |

- **Bar 1 alone, that note picked:** add "In the whole lick, it rings into the next bar."
- **Bar 2 alone:** the line under the title starts "Beat 1 is empty. Its note came early." Show it whenever the note before rings in and the bar has nothing on beat 1.
- **A long note over the middle of a bar** goes from the top row to the bottom row in the same way. Kitchen Light, Slow Pour and Take Your Time do this.
- VoiceOver: "a of 4, low 6, A string, fret 2, index finger, rings into bar 2." The next bar starts "Still ringing. Nothing to play on 1."

### Number labels

| Label | Inside the circle |
|---|---|
| 1, 2, 3, 4, 5, 8 | The number alone |
| low 5, low 6, low 7, flat 3, high 2, high 3, high 6, high 7 | The small word above the number, as now |
| high flat 3 | Three lines: "high", "flat", "3" |

"high flat 3" fits on the map and the neck at every size. In the app's circle of radius 26, centred on 0: both words are size 12, on baselines -10.5 and 0.5. The 3 is size 25, on baseline 20.5. The 3 is smaller than usual, but still the biggest thing there.

The small words can't be read from a metre away, on any lick. The big number, the place on the neck and the slide capsule do that job.

### Swing, ghost notes and late bass

**No sign on screen for any of them.** The player hears them, and they don't change what the hand does.

- The lit count and the notes follow the swing, so an "e" or "a" lights a little late.
- The lights don't follow the late bass. It is at most 20 thousandths of a second, too small to see.
- The map stays evenly spaced. It shows the count, not the exact time.
- Ghost notes, open hi-hats and the pushed kick don't show.
- The count-in is four plain quarters.

## The neck

The same drawing, with these changes:

- It shows only the notes of the bar being learnt. With two bars up, it shows every note of the lick, so it never moves.
- Notes are matched by string and fret, not by number. Hallway plays the 2 and the 5 in two places.
- Finger tabs: each fret uses the first of these that has a note there: the note playing, the next note, the bar being played, the whole lick. In Kitchen Light the same fret is middle on the 1 and ring on the high flat 3. In a hand shift, a fret can change finger between bars.
- Kitchen Light uses all four strings. It fits, with four frets showing.
- Over five frets wide, the labels are "2", "3" and so on, without "fret".

## Today

> Today's key
> **D** - About 13 minutes
> First - **Major scale** - 3 of 12 keys filled
> Then, new shape - **Minor scale** - 6 of 9 done - [Sits on the 6 ?]
> Then - **In a song** - Both shapes together
> Last, new lick - **Early Bird** - Hear it first
> [Start]
> Change [Key] [Shape] [Lick]

- **All four rows fit at 375 x 667,** each with its three lines. The room comes from a smaller key and tighter rows. Nothing is under 16px.
- **[Change key] and [Change shape] become one row:** the word "Change", then three buttons. VoiceOver says "Change key", and so on.
- The lick's picture is its own first bar: two rows of dots, with the notes lit. It can't be mistaken for a shape, which has strings.

**The lick's row**

| When | Small line | Under the name |
|---|---|---|
| New | "Last, new lick" | "Hear it first" |
| Learning | "Last, your lick" | "Learn bar 2 of 2" |
| Bass step | "Last, your lick" | "With the bass, 80 BPM" |
| Drums step | "Last, your lick" | "Drums only, 80 BPM". After the first clean day: "Drums only, 1 of 2 days" |
| Fresh visit | "Last, back to" | "Keep it fresh." with a tick |
| First three done | "Extra, your lick", or "Extra, back to" on a fresh visit | As above. The button is [Carry on] |
| Lick played today | "Done" | Where it is up to |
| Practice stopped early | "Not today" | As above. The button is [Go again] |

- **The first three done and the lick skipped:** the label is "Practice done. Today's key", as this is a full practice and the lick is an extra. It becomes "Done for today. Today's key" once the lick is done too.
- **Stopped early:** the label is "Done for today. Today's key". A row with nothing played says "Not today", not "Done". This goes for all four rows.
- **Opened before the other parts:** the lick's row opens it at any time. Finishing it says "That's the lick done.", and its buttons say [Back to Today], not [Done for today], as the rest is still to play.
- **Last lick finished:** the label stays as it is. Progress says "All ten licks are yours."
- **Stalled lick:** the purple message tile, below the shape's one in order. "Early Bird: no progress for a few days. Try another lick for a bit?" [Try Side Door] [Stay with this one]
- **With a message at 375 x 667,** the label and key share a line, and Start is 56 high. If the label is longer than "Today's key", leave out "About 13 minutes".

## First time

Built like the other How this works screens. Shown once, before the first lick.

> [Back] How this works
> **Your lick**
> A lick is a short line worth showing off. Take as many days as you like.
> 1. Hear it.
> 2. Learn one bar at a time, slowly.
> 3. Play it all with the bass.
> 4. Play it with drums only.
>
> Pick or fingers, your choice.
>
> **Reading a bar** (a small sample of the map)
> Play each circle on the count above it. A tail means hold it. Leave the dim counts empty. White is now, purple is next.
> [Show me the lick]

- The button is not "Hear it", as that would sound like it starts playing. It opens the still screen for Hear it.
- In How this works from Today, "Your lick" is a fourth choice beside the three exercises. Four won't fit in one row, so use two rows of two.

## The still screen

> [Today] - Early Bird, Key of D, Sits on the 6
> The row of steps
> **What to do**
> One line on how
> The map
> The start line, or the picked note and the neck
> [Slower] [Play - 70 BPM] [Faster]

| Step | Title | Line | Middle | Buttons |
|---|---|---|---|---|
| Hear it | "Hear it" | "Just listen. Watch where each note goes." | Both bars, start line | [Hear it, 90 BPM] [Slowly, 60 BPM] |
| Heard | "That was the lick" | "Next, learn bar 1 on its own." | Both bars | [Learn it], then [Hear it again] [Hear it slowly] |
| Learn bar 1 | "Learn bar 1" | The lick's tip in bold, then "Tap a note to hear it and see where it goes." | One bar, the picked note, the neck | [Slower] [Loop it] [Faster] |
| Learn another bar | "Learn bar 2" | "Tap a note to hear it and see where it goes." | One bar, the picked note, the neck | [Slower] [Loop it] [Faster] |
| Bass | "Play it with the bass" | "Play along. It stops after eight bars." | Both bars, start line | [Slower] [Play it] [Faster] |
| Drums | "Drums only" | "Your turn. The numbers are hidden." | Both bars with blank circles, start line, [Show the notes - This go won't count] | [Slower] [Play it] [Faster] |

- **The tip** is under the title every time bar 1 is still, and nowhere else. The ten tips are in the curriculum.
- **At 375 x 667,** a tip or "Beat 1 is empty. Its note came early." stands alone. The "Tap a note" sentence goes, to keep the neck readable.
- **After the last bar,** the Bass screen's line is "That's every bar. Now join them up."
- **After Clean at target,** the Drums screen's line is "Up to speed. Now without the bass."
- **Start line:** "Start: low 6 at A string, fret 2, index finger."
- **Picked note:** "**note low 6** A string, fret 2, index finger." Never break a line inside "A string" or "fret 2". The first note is picked to begin with. A hammer, slide or dead note adds what to do: "Hammer. Tap the finger down. Don't play it again."
- **Hand shifts:** the hint goes first in the line under the title: "Move up two frets in the gap. Tap a note to hear it."
- **When going round again moves the hand,** the line says so before the loop starts: "Move up two frets in the gap. Move back two frets to go round again." Only Hallway bar 4 does this. "Tap a note to hear it." follows, but not at 375 x 667.
- **The steps are buttons.** Tap any of them, in any order. Nothing is locked. This is also how the bass goes on and off: Bass is on, Drums is off. VoiceOver says "With the bass" and "Drums only".
- **Four-bar licks:** Hear, Bass and Drums show bars 1 and 2, and the label says "Bar 1 of 4". The row of steps has seven, and fits at 375. The line says there are four: "Just listen. All four bars, twice through.", "Play along. All four bars, twice through." and "All four bars. The numbers are hidden."
- **Bass or Drums picked early** works at the current tempo. No warning.
- **Key changed since last time:** the Drums screen shows the neck with all its notes in place of the second bar, before play only. The go still counts.
- **Back** goes to Today, or to One lick if the player came from there. The place is kept.
- **First 600ms:** taps are ignored, as on the other screens.

### Loading the sound

The bass and drum recordings load when a lick is first opened. **Only the main button waits.** Today, the other sections, Progress and Change lick never show any of this.

| State | What shows |
|---|---|
| Ready in under 300ms | Nothing. No flash |
| Loading | The still screen as normal. In place of the bottom buttons, one dark panel of the same height: "Loading the sound" and a bar that fills. Slower and Faster wait too |
| Ready | The normal buttons, in the same place. Nothing plays until a tap. Ignore taps for 600ms, so a stab at the panel doesn't start it |
| Failed, or nothing has arrived for 15 seconds | The line under the title becomes "The sound didn't load. Check you're online, then try again." Buttons: [Try again] and, beside it, [Done for today] |

- While loading, the player can read the map, move between steps, pick notes and go back. A picked note shows its place but makes no sound. The tip and other words stay.
- The panel is not a button. VoiceOver says "Loading the sound", then "Ready".
- **[Done for today]** shows if the first three sections are done. Otherwise it is [Back to Today]. Either way the practice so far is safe.
- **It can fail on any step,** as a lick opens where the player left it. The line and buttons are the same.
- Loading ahead, once In a song has been saved, would mean the player rarely sees this. Don't load while something is playing.
- This is not "Sound didn't start. Tap to try again.", which is the phone refusing to play.

## Playing

The top two lines are the ones the other sections use. The pill says what the app is doing: "Just listen", "Bar 1 of 2", "Bass on", "Drums only".

**Wait and count-in.** Four seconds for the hands to get back to the bass, then one bar of 1 2 3 4. With one bar up, the count strip sits above the map. With two bars up, it takes the second bar's place at every size, so the neck stays full size and nothing moves when the playing starts. The first note is already purple. While waiting, the strip has the lilac wait line under it.

**Learn a bar**

> "Listen, then join in."
> The map, one bar
> The neck
> [Stop] [Got it]

- It loops for as long as the player likes. The bass and drums keep going.
- The last note's "next" is the first note, so the turn-around is clear.
- **Got it** is purple, because purple means next. It stops the loop and opens the next step. It is dimmed until the count-in ends.
- A stray stab on either button loses nothing. The row of steps gets back to any bar.

**Hear it, and With the bass**

> Bar 1 of 2: now - 1 chord - the map, with a cream edge
> Bar 2 of 2: next - 4 chord - the map
> The neck
> [Stop]
> Time left

- **A bar never moves while it plays.** Odd bars are always on top, even bars below. When bar 2 starts, the top one changes to what comes next. For a two-bar lick, nothing moves at all.
- The chord is a word at the top right of each bar. A bar with two chords says "4, then 5 chord".
- At 375 x 667 the time-left line goes, to give the neck its height.

**Drums only**

> Now **6 chord** - Next **2 chord**
> Bar 2 of 4
> The map, with blank circles, tails, capsules and crosses
> [Stop]
> Time left

- The square chord tiles are the ones from In a song. They say where the band is.
- "Next" is the next chord change, or the next bar's chord if it stays the same.
- With Show the notes on, it uses the With the bass layout. The pill still says "Drums only".

**Interrupted** (a call, or the app closed): it stops and comes back to the still screen. There is no Paused screen for licks, as the still screen does that job.

**Sound didn't start:** the still screen comes back. Its main button says "Sound didn't start. Tap to try again."

## Result and saved

**Result** keeps its three answers and their words. The top line is new: "Oil Stain, drums only" and "80 BPM". The neck is left out and the answers are taller.

| After | Headline | First tile | Next tile | Buttons |
|---|---|---|---|---|
| Bass, Clean below target | "Clean." | "Best 60 BPM" / "On the way to 80." | "70 BPM" / "Same again, a touch quicker." | [Next go] |
| Bass, Clean at target | "Clean." | "Up to speed" | "Drums only" / "Now without the bass." | [Next go] |
| Drums, first clean day | "Clean." | "1 of 2 days", two marks, "Once more on another day, and it's yours." | "Done for today." | [Back to Today] |
| Drums, Clean again today | "Clean." | "1 of 2 days" / "Today is already counted. Try again tomorrow." | "Done for today." | [Back to Today] |
| Drums, Clean, notes showing | "Clean." | "Now hide them." | "Drums only" / "Same tempo, notes hidden." | [Next go] |
| Nearly | "Nearly." | "Best 60 BPM", or "No clean go yet" | The next tempo | [Next go] |
| Not yet | "Not yet." | "That's fine." / "If your hand hurts, stop for the day." / [Go back to one bar] | Bass: the slower tempo. Drums: "With the bass, 70 BPM" / "Bring the bass back for one more." | [Next go] |
| Three minutes up | As above | As above | "That's three minutes." / "Next time: with the bass, 70 BPM." | [Done for today] main, [Keep going] beside it |

- [Change result] and [Done for today] or [Go again] stay underneath, as now.
- **Next go** opens the still screen for that step, not the count-in. The lick has more to look at than the other sections.
- [Go back to one bar] opens the still screen for bar 1. The other bars are one tap away.
- **Time up while looping a bar:** nothing changes on the moving screen. The next still screen has "That's three minutes." as its line, [Done for today] as its main button, and [Keep going]. This is quieter than changing a button under the player's hand.

## Lick finished

> **Early Bird**
> **is yours.**
> Go and show someone. (with the pluck)
> Its first bar, every note lit, without the small words
> 1 of 10 licks is yours.
> Next practice, new lick: **Side Door** - Motown.
> [Back to Today] [Change result] [Play it again]

- The Shape mastered layout. Notes light up from first to last, 80ms apart, once. With Reduce Motion they are all lit from the start.
- On the last one: "All ten licks are yours." and "Next practice" / **Keep them fresh**.
- At 375 x 667, "1 of 10 licks is yours." is left out.

## Your licks, on Progress

Between Your shapes and Your keys.

> **Your licks**
> Play one Clean with drums only, on two days. Then it's yours.
> Early Bird - Yours, with a tick
> Side Door - Yours, with a tick
> Down in Egypt - Bar 2 of 2. On now.
> [See all ten licks]

- It lists finished licks, then the one on now. The rest are behind the button, which opens Change lick. The page scrolls, so all ten can show. When they do, the button goes.
- **None finished:** the current lick's row, and "Finish a lick and it lives here." under it.
- **All ten:** the line is "All ten licks are yours."

## One lick

> [Progress] - Yours
> **Two Storey**
> Its feel, and why it sounds good
> [Bar 1] [Bar 2], and the map
> The neck, all notes
> [<] **Key of D** - Today's key [>]
> Best 100 BPM, drums only.
> [Hear it] [Play it]

- Both buttons open the still screen, so every step is there. **Play it** opens on Drums if the lick is the player's, or on the step it is up to.
- The arrows move the key, as on One shape. The key set here is for this visit only. Today's key doesn't change.
- Playing a finished lick here never takes it away.
- It scrolls. The two buttons stay put.

## Change lick

> [Today]
> **Change lick**
> Pick a lick. The others keep what you've done.
> Early Bird - Pushed funk. Yours
> Side Door - Motown. Yours
> Down in Egypt - Spiritual, with a groove. Bar 2 of 2. On now.
> Two Storey - Funk. Not started
> Slow Pour - Slow gospel. Not started
> Sunday Shoes - Busy Motown. Not started
> Take Your Time - Modern gospel. Not started
> Oil Stain - Slow funk. Bass, 60 BPM
> Kitchen Light - Neo-soul. Not started
> Hallway - Gospel. The hardest

- Always in the learning order. The feel for each is in the curriculum. Hallway swaps "The hardest" for its progress once started.
- One tap picks it and goes back to Today. Nothing to confirm, nothing locked.
- **It scrolls. Back and the title stay fixed,** in one 56px strip under the clock, on solid cream. The sentence and the list scroll under it. Nothing is fixed at the bottom.

| | 390 x 844 | 375 x 667 |
|---|---|---|
| Fixed strip ends | 103 from the top | 76 from the top |
| Row | 84 high | 72 high |
| Rows showing at first | Eight | Seven |

- It opens at the top, unless the lick on now would be out of sight. Then it opens with that lick in the middle.
- Leave the home bar's height below the last row.
- "Bar 2 of 2" and "On now." never break across lines.
- From Progress, the back button says "Progress", and a row opens One lick instead.

## Sizes

Every screen was drawn at all three sizes. All fit without scrolling except Progress, One lick and Change lick.

| | 390 x 844 | 375 x 812 | 375 x 667 |
|---|---|---|---|
| Neck, looping a bar | 379 to 407 high | 368 to 394 | 289 to 315 |
| Neck, picking a note | 204 to 273 | 203 to 268 | 147 to 199 |
| Neck, two bars up | 227 | 220 | 172 |

| Control | Size |
|---|---|
| Stop alone | Full width x 92, or 76 in the small layout |
| Stop, Got it | About 178 x 92, or 170 x 76 |
| Slower, Faster | 86 x 92, or 86 x 76 |
| Play, Loop | 178 x 92, or 163 x 76 |
| Try again, and the button beside it | About 215 x 92 and 143 x 92, or 206 x 76 and 137 x 76 |
| Loading panel (not a button) | Full width x 92, or 76 |
| A row on Change lick | Full width x 84, or 72 |
| Steps | At least 44 x 44 |
| Notes on the map, when still | The whole cell: 44 wide, count to bottom of the row |
| Change: Key, Shape, Lick | About 82 x 56 at 375, 60 high at 390 |
| Start | 88 high, 76 small, 64 at 375 x 667, 56 with a message there |
| Back | At least 44 high at every size |

### Pictures

**Give every picture its own width in CSS.** One without it filled its row in Safari and broke Today on the player's phone. A grid column is not enough. "Full width" means `width: 100%` of a block that has a definite width, with `display: block`, and `minmax(0, 1fr)` if that block is a grid.

| Picture | 390 x 844 | 375 x 812 | 375 x 667 |
|---|---|---|---|
| Lick or shape picture on Today | 66 x 55 | 58 x 48 | 52 x 43 |
| Lick or shape picture in a list | 54 x 45 | 50 x 42 | 50 x 42 |
| Bar map row, one bar | Full width (366), 75 high, 89 with a word | 351 x 72 or 85 | 351 x 72 or 85 |
| Bar map row, two bars, still | 366 x 74, 88 with a word | 351 x 71 or 84 | 351 x 65 or 79 |
| Bar map row, two bars, playing | 354 x 70 | 339 x 67 | 339 x 63 |
| Neck | 366 x the room left | 351 x the room left | 351 x the room left |
| Neck on One lick | 358 x 172 | 343 x 150 | 343 x 150 |
| Sample bar, first time | 300 x 86 | 300 x 86 | 230 x 66 |
| Chord tile number, now and next | 100% of its tile, both ways | Same | Same |
| Tick on Today, in a list, beside "Yours" | 24, 34, 28 square | Same | Same |
| Tick in the row of steps | 16 x 11 | Same | Same |
| Play, Stop, Back | 26 x 30, 26 x 26, 14 x 22 | Same | Same |
| Result marks | 46 square | 38 square | 38 square |
| Pluck, on a result | 230 x 50 | Same | Same |
| Pluck, on Lick finished | 113 x 25 | 120 x 26 | 120 x 26 |

Heights come from each picture's own shape: set `height: auto`, except the neck and the chord tiles. The mock-up was laid out in WebKit as well as Chromium. All 117 screens and sizes matched within 6px.

## Tokens

No new fonts. One new colour.

| Token | Value | Use |
|---|---|---|
| `--moss` | `#0F5146` | First beat of each row |
| `--moss-2` (new) | `#0B463C` | Second beat of each row. The edge is a help, not a signal |
| Count, no note | `--cream` at 72% | About 5:1 on moss |
| Lilac capsule | `--lilac` | Hammer and slide. It is about the hand, as lilac is elsewhere |

Highlights switch at once, on the beat, with no fades.

## Where this differs from the curriculum

1. **Got it goes to a still screen for the next bar,** so nothing starts by surprise. [Back a bar] is not needed, as the row of steps does it.
2. **No Bass on / Bass off switch.** Bass and Drums in the row of steps are the switch. The pill says "Bass on" or "Drums only".
3. **No Paused screen,** so tempo is changed on the still screen.
4. **Time up doesn't change the loop screen.** It waits for the next still screen.
5. **"White is now"** is the only place a colour is named. The solid circle in the sample shows it too.
