# Style template

Copy this into `styles/<name>/STYLE.md` and replace every line in angle
brackets. Keep the section headings: `measure_style.py check` looks for
`## Formats`, `## Must keep`, `## Safe to change`, `## Checks` and `## Evidence`.
Write rules a new editor could follow without seeing the references. Numbers come
from `style.json`; everything else names where it was seen. Nothing above
`## Evidence` may quote or name a reference.

```markdown
# <Style name>

> <One or two sentences: what this style feels like and what it is for.>
> Captured <YYYY-MM-DD> from <n> reference(s). Targets: `style.json`.

## Formats

- **Canvas.** <1080×1920 at 30 fps | 1920×1080 at 30 fps>.
- **Length.** <typical range, e.g. 25–45 s>.
- **Good for.** <the videos this style fits, and what it doesn't fit>.

## Must keep

The traits that make it recognisable, most important first.

1. **<Trait>.** <The rule.> Evidence: <measured value, or "seen in 3 of 4: ref-1 0:02.1, …">.
2. …

## Pace and joins

- <Cuts per minute, median shot, longest holds and when they happen.>
- <How takes join: jump cuts, punch-ins and what triggers them, flashes, fades.>
- <Cut timing: between words, breaths kept or removed, pauses left.>

## The hook

- <What frame 1 shows, when the first cut and first caption arrive, the opening sound.>

## Framing

- <Shot size and face position, set-ups, slow push-ins, headroom.>

## Captions and text

- <Layer, words per caption, position, font class and nearest free font, weight, case,
  size, colours, stroke or box, keyword highlight, entrance and exit, timing to speech.>

## Inserts and graphics

- <B-roll, screens, cards and graphics: what, how often, how long, how they move.>

## Colour

- <Named look and its numbers, palette and accent colours (hex), what to do with
  footage that doesn't match.>

## Sound

- <Loudness target, music (energy, ducking, drops), what each sound effect follows.>

## Ending

- <How videos end and the shape of the call to action.>

## Safe to change

- <What the creator can vary without losing the style: topic, palette within limits,
  music choice, caption font within its class…>

## Can't reproduce here

- <What the references have that the creator's tools or footage can't match, and the
  closest substitute.>

## Build

- **Start from:** <plain edit-video, or the style skill that fits: text-over-footage,
  breakout-card, paper-grid, adaptive-glass, motion-effects>.
- **Fonts and sounds:** <free fonts and SFX-pack sounds that come closest>.
- **Order of work:** <e.g. cut for pace first, then punch-ins, captions, SFX, grade>.

## Checks

Run on every export in this style:

- `measure_style.py compare --style styles/<name>/style.json --measure <export>/measure.json`
  (expect most targets in range; pace moves a lot in short tests).
- <Visual checks: frame 1 shows …; captions sit at y …; no more than … graphics per …>
- <Listening checks: speech above music; an SFX on every … and none on ….>

## Differences from the references

- <YYYY-MM-DD: what the test edit showed, and what changed in the recipe.>

## Evidence

| Ref | Source | Length | Rights |
| --- | --- | --- | --- |
| ref-1 | <URL or file> | <s> | analysis only |

Measured: `.favstash-studio/style-evidence/<name>/<ref>/measure.json`. Seen: the
notes above cite these refs by time.
```
