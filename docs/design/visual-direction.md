# lowdown visual direction

Soft, chunky, hand-cut and flat. Deep green, cream, purple and orange blocks with big rounded corners. The player picked this style from a reference board. We take its feel only. The name, logo, slogans and photos on that board are not used anywhere.

See it: `v1-mockup.html`, `v1-mockup.png`. Screens and wording: `v1.md`.

## Colour

Values are sampled from how the board looks, not its printed codes. Purple is slightly darker, so cream text on it passes 4.5:1.

| Token | Value | Role |
|---|---|---|
| `--green` | `#053E35` | Main brand block. Headlines and outlines on light screens |
| `--deep` | `#04362D` | Background while playing. Dark enough for a dim stage |
| `--moss` | `#0F5146` | Panels on `--deep`, such as the count |
| `--cream` | `#F5EAE4` | Light screens, the note or chord playing now, text on dark |
| `--sand` | `#ECDCCD` | Quiet tiles on cream, strings, the nut |
| `--purple` | `#854DB5` | What comes next. Also the second colour block |
| `--lilac` | `#D8BCF0` | Fingers, and the time-left line |
| `--orange` | `#F68849` | The 1. Also the one main button, on screens where nothing is moving |
| `--ink` | `#191718` | The neck, note tiles, text on orange and lilac |
| `--ink-soft` | `#5A5048` | Quiet text on cream or sand |
| `--pluck` | `#A974D6` | The accent line in the wordmark only. Never text |
| `--fret` | `#7D736C` | Fret lines, and the unfilled part of a working ring |
| `--peg` | `#A79B92` | Outline of a box not started |

Rules:

- While the beat runs, orange means the 1, purple means next, and cream means now. Pause is cream so it can't be mistaken for the 1.
- Text on orange is always ink. Cream on orange fails.
- No gradients, shadows or photos.
- There is no light and dark mode. Screens for playing are dark. The rest are light, except Result saved, which is green.

## Numbers: round or square

The most important rule in the design.

| Meaning | Shape | Word |
|---|---|---|
| **note 5**, a note in the scale shape | Round dot, on ink | "note" above the number, when it is big |
| **5 chord**, where the band is | Flat square tile | "chord" below the number, always |
| The 1 | Round, orange, with a second ring | As any note |
| Twins, such as low 6 and high 6 | Round | "low" or "high" inside the dot, always |
| Count | Plain Outfit type in the moss strip | None |
| Finger | Lilac fingertip with the finger's name | Never a number |

Solid means now. Hollow means waiting. Purple with a cream ring means next. Each still reads without colour.

## Contrast

Calculated from the hex values. WCAG asks 4.5:1 for text, and 3:1 for large text and shapes that carry meaning.

| Pair | Ratio | Used for |
|---|---|---|
| Green on cream | 10.17 | Note or chord playing now, headlines |
| Cream on purple | 4.77 | Next note or chord, purple tiles |
| Cream on deep | 11.31 | Text while playing |
| Cream on moss | 7.78 | Count |
| Cream on ink | 15.10 | Waiting dots, dot against the neck |
| Ink on orange | 7.25 | The 1 when solid, main buttons |
| Orange on ink | 7.25 | The 1 when hollow |
| Purple on ink | 3.17 | Next dot against the neck. It also has a cream ring |
| Ink on lilac, lilac on ink | 10.51 | Fingers, on and off |
| Lilac on moss | 5.41 | Time-left line |
| Sand on ink | 13.33 | Strings, nut, fret labels |
| Fret on ink | 3.86 | Fret lines |
| Peg on ink | 6.58 | Outline of a box not started |
| Ink on cream / sand | 15.10 / 13.33 | Body text |
| Ink-soft on cream / sand | 6.64 / 5.86 | Quiet text |
| Green on sand | 8.98 | Clean day marks |

Fell short, and what we do about it:

| Pair | Ratio | Decision |
|---|---|---|
| Cream on orange | 2.08 | Banned. Use ink |
| Cream on the board's own purple, `#9159BE` | 4.06 | Purple darkened to `#854DB5` |
| Purple on deep | 2.37 | Tile edge only. The number inside is cream at 4.77 |
| Purple on green | 2.13 | Banned for text and icons |
| `--pluck` on green / cream | 3.52 / 2.89 | Decoration only |
| Moss on deep, ink on deep | 1.46, 1.33 | Panel edges only. What sits inside passes |

## Type

| Use | Font | Licence | npm package |
|---|---|---|---|
| Notes, chords, headlines, big buttons | DynaPuff Bold (700) | SIL OFL 1.1 | `@fontsource/dynapuff` 6.0.0, latin 700 file, about 20 KB |
| The count and everything else | Outfit variable | SIL OFL 1.1 | `@fontsource-variable/outfit` 6.0.0, latin file, about 31 KB |

Bundle both in the app and cache them for flight mode. Include each package's `LICENSE` text. Wait for the fonts before drawing the neck, or numbers will jump.

DynaPuff was compared with Bagel Fat One, Titan One, Sniglet, Chewy and Cherry Bomb One. It has the soft cut-out feel, and its numbers stay clear.

| Token | Size / weight | Use |
|---|---|---|
| `--t-now`, `--t-next` | Scale to fill the tile. See sizes in `v1.md` | Current and next |
| `--t-count` | 42px Outfit 800, "&" at 32px | Count |
| `--t-dot` | 40px DynaPuff in a 52px dot, scales with the neck | Numbers on the neck |
| `--t-h1` | 36 to 64px DynaPuff | Headline |
| `--t-h2` | 23 to 44px DynaPuff | Tile headline |
| `--t-btn` | 32 to 44px DynaPuff | Main button |
| `--t-body` | 18px Outfit 450 | Reading text |
| `--t-label` | 16 to 21px Outfit 600 to 700 | Labels |

Key names on buttons stack the letter over "flat", so both stay readable. Nothing is smaller than 16px, except "low" and "high" inside a neck dot. Headlines use sentence case. Written loops such as "1 5 6 4" need extra word spacing (`.22em`), or they read as one number.

## Spacing and corners

- Spacing: 4, 8, 12, 16, 24, 32px (`--s1` to `--s6`). Screen edge is 16px, or 12px while playing. Tiles sit 10 to 12px apart.
- Corners: `--r-s` 14, `--r-m` 20, `--r-l` 28, `--r-pill` 999px.
- Tap targets are in `v1.md`. 60px high is the normal minimum, and 76px or more mid-practice.

## Wordmark

"lowdown" in fat, uneven, hand-cut letters. "low" sits up and "down" drops a step. The first "o" has an orange centre: the 1. It is drawn for this app, not typed in DynaPuff. Always lowercase. Cream version on green, green version on cream. The drawing is the `wm()` function in the mock-up.

## App icon

Three notes from the shape the player already knows, placed as they sit under the hand: the 1 in orange, note 5 in cream, note 8 in lilac, on green. No letters or numbers, so it stays clear when small. The drawing is `icon()` in the mock-up.

Export a full-square 180px PNG with no rounded corners and no transparency for iOS, plus 192px and 512px. For a separate maskable version, keep the dots inside the middle 80%.

## Motif: the pluck

A fat string that wobbles and settles flat. Use it at most once on a screen: under the wordmark, or under a Clean result. It is not a smile. It may draw itself in once, over 400ms. Nothing else decorates the app. No confetti.

## The grid is a neck

Progress is drawn as a bass neck being filled in: keys are frets, shapes are strings, and mastered boxes are solid cream dots. Use the same ink, strings, nut and fret lines as the playing neck, but no numbers. That keeps the two from being mixed up.

## Movement

- On the beat, highlights switch at once. No fades, as they blur the time.
- Off the beat, up to 200ms.
- With reduced motion on, drop the pluck animation. Beat highlights stay, as they are the lesson.

## Tone

Short, warm, straight. Talk like a bandmate who has a minute between songs.

| Say | Not |
|---|---|
| "Clean. Next go, 80 BPM." | "Amazing work! You're a star!" |
| "Good to see you. Pick up where you left off." | "You missed 8 days." |
| "Not yet" | "Failed" |

"5 chord" and "note 5", never a bare number that could be either. Quarters and eighths. No exclamation marks, church jokes or streaks.
