# Licks design

The fourth section. Brief: `docs/briefs/licks.md`. Notes, rules and most wording: `docs/curriculum/licks.md`. This replaces "Room for riffs" in `v2.md`. Anything not mentioned here stays as in `v1.md` and `v2.md`.

- Picture: `licks-mockup.png`, in order from Today to Change lick.
- Mock-up: `licks-mockup.html`. It adds the smallest phone and more states. Tap a looping screen to set it moving at real speed, without sound. Other buttons do nothing.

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
| Tail | 9px bar to the end of the note | Hold it. It carries over to the next row |
| Two circles in a lilac capsule | "hammer" or "slide" under them | Pluck the first only |
| Small dashed circle with a cross | "dead" under it | Touch the string, don't press |
| Blank circle | Drums only | The rhythm stays, the number is hidden |

- **Why two rows:** 16 cells across a phone are 22px each, too small for a number. Eight are 44px, so sixteenths side by side still fit a 42px circle.
- **Circle size:** if every note in the bar has an empty sixteenth on both sides, 54px. Otherwise 42 to 43px. With two bars up while playing, 40px, or 36px at 375 x 667.
- **The number says which note. The neck says where.** String, fret and finger stay on the neck, as everywhere else. The map never places notes by string or height, so it can't be read as tab or notation.
- The words "hammer", "slide" and "dead" show on still screens and while learning a bar. With two bars moving they go, and the capsule and cross stay.
- "low", "high" and "flat" sit inside the circle, as on the neck.
- The orange 1 keeps its second ring.
- VoiceOver on a still screen reads each note as a button: "& of 2, note 3, D string, fret 4, index finger."

## The neck

The same drawing, with these changes:

- It shows only the notes of the bar being learnt. With two bars up, it shows every note of the lick, so it never moves.
- Notes are matched by string and fret, not by number. Hallway plays the 2 and the 5 in two places.
- Finger tabs come from the bar that is playing. In a hand shift, the same fret can change finger between bars.
- Over five frets wide, the labels are "2", "3" and so on, without "fret".

## Today

> Today's key
> **D** - About 13 minutes
> First - **Major scale** - 3 of 12 keys filled
> Then, new shape - **Minor scale** - 6 of 9 done - [Sits on the 6 ?]
> Then - **In a song** - Both shapes together
> Last, new lick - **Front Step** - Hear it first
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
| First three done | "Next, your lick" | As above. The button is [Carry on] |
| Lick played today | "Done" | Where it is up to |

- **The first three done and the lick skipped:** the label is "Done for today. Today's key", as this is a full practice. The lick's row still says "Next, your lick" and the button is [Carry on].
- **Last lick finished:** the label stays as it is. Progress says "All six licks are yours."
- **Stalled lick:** the purple message tile, below the shape's one in order. "Front Step: no progress for a few days. Try another lick for a bit?" [Try Slow Stairs] [Stay with this one]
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
> **Reading a bar** (a small sample of the map)
> Play each circle on the count above it. A tail means hold it. Leave the dim counts empty. White is now, purple is next.
> [Show me the lick]

- The button is not "Hear it", as that would sound like it starts playing. It opens the still screen for Hear it.
- In How this works from Today, "Your lick" is a fourth choice beside the three exercises. Four won't fit in one row, so use two rows of two.

## The still screen

> [Today] - Front Step, Key of D
> The row of steps
> **What to do**
> One line on how
> The map
> The start line, or the picked note and the neck
> [Slower] [Play - 70 BPM] [Faster]

| Step | Title | Line | Middle | Buttons |
|---|---|---|---|---|
| Hear it | "Hear it" | "Just listen. Watch where each note goes." | Both bars, start line | [Hear it, 100 BPM] [Slowly, 70 BPM] |
| Heard | "That was the lick" | "Next, learn bar 1 on its own." | Both bars | [Learn it], then [Hear it again] [Hear it slowly] |
| Learn a bar | "Learn bar 1" | "Tap a note to hear it and see where it goes." | One bar, the picked note, the neck | [Slower] [Loop it] [Faster] |
| Bass | "Play it with the bass" | "Play along. It stops after eight bars." | Both bars, start line | [Slower] [Play it] [Faster] |
| Drums | "Drums only" | "Your turn. The numbers are hidden." | Both bars with blank circles, start line, [Show the notes - This go won't count] | [Slower] [Play it] [Faster] |

- **After the last bar,** the Bass screen's line is "That's every bar. Now join them up."
- **After Clean at target,** the Drums screen's line is "Up to speed. Now without the bass."
- **Start line:** "Start: 1 at A string, fret 5, middle finger."
- **Picked note:** "**note 3** D string, fret 4, ring finger." The first note is picked to begin with. A hammer, slide or dead note adds what to do: "Hammer. Tap the finger down, don't pluck."
- **Hand shifts:** the hint goes first in the line under the title: "Move up two frets in the gap. Tap a note to hear it."
- **The steps are buttons.** Tap any of them, in any order. Nothing is locked. This is also how the bass goes on and off: Bass is on, Drums is off. VoiceOver says "With the bass" and "Drums only".
- **Four-bar licks:** Hear, Bass and Drums show bars 1 and 2, and the label says "Bar 1 of 4". The row of steps has seven, and fits at 375.
- **Bass or Drums picked early** works at the current tempo. No warning.
- **Key changed since last time:** the Drums screen shows the neck with all its notes in place of the second bar, before play only. The go still counts.
- **Back** goes to Today, or to One lick if the player came from there. The place is kept.
- **First 600ms:** taps are ignored, as on the other screens.

## Playing

The top two lines are the ones the other sections use. The pill says what the app is doing: "Just listen", "Bar 1 of 2", "Bass on", "Drums only".

**Wait and count-in.** Four seconds for the hands to get back to the bass, then one bar of 1 2 3 4. The count strip sits above the map, and the first note is already purple. While waiting, the strip has the lilac wait line under it.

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
> The map, blank circles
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

> **Front Step**
> **is yours.**
> Go and show someone. (with the pluck)
> Its first bar, every note lit
> 1 of 6 licks is yours.
> Next practice, new lick: **Slow Stairs** - Gospel ballad.
> [Back to Today] [Change result] [Play it again]

- The Shape mastered layout. Notes light up from first to last, 80ms apart, once. With Reduce Motion they are all lit from the start.
- On the last one: "All six licks are yours." and "Next practice" / **Keep them fresh**.
- At 375 x 667, "1 of 6 licks is yours." is left out.

## Your licks, on Progress

Between Your shapes and Your keys.

> **Your licks**
> Play one Clean with drums only, on two days. Then it's yours.
> Front Step - Yours, with a tick
> Two Storey - Bar 2 of 2. On now.
> [See all six licks]

- It lists finished licks, then the one on now. The rest are behind the button, which opens Change lick.
- **None finished:** the current lick's row, and "Finish a lick and it lives here." under it.
- **All six:** the line is "All six licks are yours."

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
> Front Step - Motown. Yours
> Two Storey - Funk. Bar 2 of 2. On now.
> Sunday Shoes - Motown. Not started
> Oil Stain - Slow funk. Bass, 60 BPM
> Hallway - Gospel. The hardest

- One tap picks it and goes back to Today. Nothing to confirm, nothing locked. All six fit without scrolling.
- From Progress, the back button says "Progress", and a row opens One lick instead.

## Sizes

Every screen was drawn at all three sizes. All fit without scrolling except Progress and One lick.

| | 390 x 844 | 375 x 812 | 375 x 667 |
|---|---|---|---|
| Neck, looping an easy bar | 385 high | 373 | 294 |
| Neck, looping a funk bar | 379 | 368 | 289 |
| Neck, picking a note | 245 to 272 | 241 to 266 | 172 to 197 |
| Neck, two bars up | 227 | 220 | 172 |

| Control | Size |
|---|---|
| Stop alone | Full width x 92, or 76 in the small layout |
| Stop, Got it | About 178 x 92, or 170 x 76 |
| Slower, Faster | 86 x 92, or 86 x 76 |
| Play, Loop | 178 x 92, or 163 x 76 |
| Steps | At least 44 x 44 |
| Notes on the map, when still | The whole cell: 44 wide, count to bottom of the row |
| Change: Key, Shape, Lick | About 82 x 56 at 375, 60 high at 390 |
| Start | 88 high, 76 small, 64 at 375 x 667, 56 with a message there |
| Back | 44 high. The mock-up's is 36 at 375 x 667, so pad it out to 44 |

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
3. **Drums only also shows the rhythm,** as blank circles. The other sections keep the rhythm showing when the shape is hidden.
4. **No Paused screen,** so tempo is changed on the still screen.
5. **Time up doesn't change the loop screen.** It waits for the next still screen.
6. **"Show me the lick"** replaces "Hear it" on the first-time screen.
7. **"White is now"** is the only place a colour is named. The solid circle in the sample shows it too.
