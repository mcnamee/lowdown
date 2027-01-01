# lowdown

A web app for learning bass guitar to play in church. It is installed on a phone home screen and tracks progress from rusty to great.

There is one user: the owner of this repo, called "the player" below.

## Teaching rules

These come from the player. Every lesson, label and screen follows them.

1. **Numbers, not chord names.** Say "1, 5, 6, 4", not "G, D, Em, C". A key (e.g. "key of G") is named only to find where the 1 sits on the neck.
2. **Number rhythms.** Quarters, eighths, sixteenths. Never crotchets, quavers or semiquavers. Count eighths "1 & 2 &" and sixteenths "1 e & a".
3. **Hand shapes first.** The curriculum is organised around shapes the fretting hand makes to reach notes. A new idea is introduced as a shape, or as a move from a known shape.
4. **No deep theory.** Explain only what is needed to play the next thing. No standard notation, modes or interval jargon.

## Shared vocabulary

Numbers do three jobs, so always make clear which one is meant:

- **"5 chord"**: where the band is in the song, counted from the key.
- **"note 5"**: a note in a scale shape, counted from the 1 of the key. The root of the 5 chord is note 5.
- **"the 5 of the chord"**: a note counted from the root being played. Not used in version one.
- **"note flat 3"**: the extra note in the Blues scale, between note 2 and note 3. Also counted from the 1 of the key.

A minor song **"sits on the 6"**. Still count from the 1 of the key. The Minor scale, Blues scale and Minor from the 3 all sit on the 6.

Name the shape and the key apart: "Minor scale, key of G". Never "Minor scale in G", which a bass player reads as sitting on G.

In a major key the 2, 3 and 6 chords are normally minor. Write plain numbers unless the difference changes what the hand does.

### Chord note coordinates

Notes of a chord are stored relative to the root being played as (strings towards the thinnest string, frets towards the body). This holds for standard tuning (E A D G):

| Note of the chord | String | Fret |
|---|---|---|
| root | 0 | 0 |
| 2 | 0 | +2 |
| flat 3 (minor chords) | +1 | -2 |
| 3 (major chords) | +1 | -1 |
| 4 | +1 | 0 |
| 5 | +1 | +2 |
| 6 | +2 | -1 |
| 7 | +2 | +1 |
| 8 (octave) | +2 | +2 |
| low 5 (below the root) | -1 | 0 |

### Scale shape coordinates

Counted from the 1 of the key, as (string, fret). Full positions, fingers and exceptions for each key are in `docs/curriculum/v1.md` (first three, under their old names Home, Basement and Next Door) and `docs/curriculum/v2.md` (last three).

| Shape | Notes, lowest to highest |
|---|---|
| Major scale | 1 (0, 0), 2 (0, +2), 3 (+1, -1), 4 (+1, 0), 5 (+1, +2), 6 (+2, -1), 7 (+2, +1), 8 (+2, +2) |
| Minor scale | low 6 (0, -3), 7 (0, -1), 1 (0, 0), 2 (+1, -3), 3 (+1, -1), 4 (+1, 0), 5 (+2, -3), high 6 (+2, -1) |
| Major from the 2 | low 2 (-2, 0), 3 (-2, +2), 4 (-2, +3), 5 (-1, 0), 6 (-1, +2), 7 (0, -1), 1 (0, 0), high 2 (0, +2) |
| Major pentatonic | low 5 (-1, 0), low 6 (-1, +2), 1 (0, 0), 2 (0, +2), 3 (+1, -1), high 5 (+1, +2), high 6 (+2, -1), 8 (+2, +2) |
| Blues scale | low 6 (0, -3), 1 (0, 0), 2 (+1, -3), flat 3 (+1, -2), 3 (+1, -1), 5 (+2, -3), high 6 (+2, -1), 8 (+3, -3) |
| Minor from the 3 | low 3 (-1, -3), 4 (-1, -2), 5 (-1, 0), 6 (0, -3), 7 (0, -1), 1 (0, 0), 2 (+1, -3), high 3 (+1, -1) |

Check that a shape fits on the neck before showing it: no frets below 0, no strings that don't exist.

## The player

Confirmed:

- 4-string bass, standard tuning (E A D G)
- Played bass for a number of years, 5-10 years ago. Not a beginner: already plays the standard scale shape, and the fret 3 to fret 5 reach is fine
- Wants the focus on scale shapes and mastering them
- Church plays in all 12 keys, so never limit the app to some of them. Recent set lists used D, E flat, F, G and A, so those come first in practice order
- Right-handed
- Says "G flat", not "F sharp". Starts the major scale on the open E string in the key of E
- Has played drums for 20 years, so time, counting and song structure are already strong
- Uses an iPhone (iOS)
- Progress is stored on the phone only, with no account or server
- The app can sit at a public web address
- Progress is per shape, not per key, because a shape slides to every key. Each practice is the major scale in a changing key, then a new shape, then both in a song, then a lick worth showing off. See `docs/briefs/v2.md` and `docs/briefs/licks.md`
- Wants shapes called by their common names (major scale, pentatonic, blues scale), not made-up ones
- Isn't sure whether church counts minor songs from the 6. Keep counting from the major 1 unless the player says otherwise
- Needs the app explained before it moves: nothing starts without a tap
- Has tested version two on their iPhone and says it works well
- Says "lick". Use that word, not riff
- Licks don't have to be original, but must not be the stereotypical cheesy ones. Found the first Front Step and Slow Stairs weak
- Found the made-up bass sound poor on the iPhone speaker. Wants it to sound like a real bass
- Chose the pick bass over fingers for the licks, and is happy with how the recordings sound
- Doesn't want minor pentatonic added as a seventh shape. Don't offer it again

If the player corrects something, update this file.

## The team

Agents live in `.claude/agents/`:

| Agent | Owns |
|---|---|
| `product-manager` | Scope, priorities, acceptance criteria, final quality check |
| `bass-teacher` | Curriculum, shapes, exercises, musical accuracy |
| `ux-designer` | Flows, screens, visual design, usability |
| `software-engineer` | Architecture, code, tests, offline and install behaviour |

For a feature that spans disciplines:

1. `product-manager` writes a brief with acceptance criteria.
2. `bass-teacher` supplies the musical content, and `ux-designer` the design.
3. `software-engineer` builds and tests it.
4. `bass-teacher` and `ux-designer` review the result in their areas.
5. `product-manager` checks it against the criteria and says ship or fix.

**Releases:** the player has said to merge tested updates into `main` without asking each time. Run every check, including the WebKit one (`docs/architecture.md`), and look at the built screens first. Tell the player what changed. Ask first about anything that could lose saved results.

Small fixes go straight to the agent that owns the area. Agents start without the conversation's history, so pass them the brief and relevant file paths.

Briefs, curriculum and design decisions are saved in `docs/` so the next agent can read them.

## Writing style

Australian English. Short, plain sentences. Use hyphens, not em dashes.
