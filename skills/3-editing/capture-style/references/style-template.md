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

## Framing and camera

- <Shot size and face position, set-ups, headroom.>
- <Camera moves: share of shots that move, which moves (push, pan, orbit), how far and
  how fast, and what triggers them.>

## Captions and text

- <Layer, words per caption, position, font class and nearest free font, weight, case,
  size, colours, stroke or box, keyword highlight, entrance and exit, timing to speech.>

## Inserts and graphics

- <B-roll, screens, cards and graphics: what, how often, how long, how they move.>

## Colour

- <Named look and its numbers, palette and accent colours (hex), what to do with
  footage that doesn't match.>

## Sound

- <Loudness target, music bed level under the voice, ducking and drops, hits per minute,
  how loud they peak against the voice (hit_db), and what each sound effect follows.>

## Cast and world

<Character and animated styles only; delete for pure editing styles.>

- **Whose.** <the owner's own cast, rebuilt with their OK on <date> | a new cast in the
  same kind of look>.
- **<Character>.** <silhouette, proportions, palette hex, material, face system,
  expressions, lip sync, motion>. Sheet: `cast/<character>.jpg`.
- **<Set>.** <layout, story props, light, lens, depth of field>.
- **Source.** <the owner's files | rebuilt with <skill> | generated, with the
  quote and OK>. Match scores (1–5): <silhouette, proportions, palette, face,
  material, light, framing>; what's still off.

## Voices

- <Per speaker: kind of voice (age, pitch, pace, energy, accent), where it comes from
  (the owner's recordings or voice ID, or a named stock voice), processing.>

## Ending

- <How videos end and the shape of the call to action.>

## Safe to change

- <What the creator can vary without losing the style: topic, palette within limits,
  music choice, caption font within its class…>

## Can't reproduce here

- <What the references have that the creator's tools or footage can't match, and the
  closest substitute.>

## Layers

- <The tracks the project keeps so revisions are cheap: scene clips or render passes,
  captions, cards, end card, one voice track per speaker, music, sound effects.>

## Build

- **Start from:** <plain edit-video, or the style skill that fits: text-over-footage,
  breakout-card, paper-grid, adaptive-glass, motion-effects, animated-explainer,
  film-styles, product-motion-ads, blender-director, cartoon-character, 3d-character>.
- **Fonts and sounds:** <free fonts and SFX-pack sounds that come closest>.
- **Order of work:** <e.g. cut for pace first, then punch-ins, captions, SFX, grade>.

## Checks

Run on every export in this style:

- `measure_style.py measure <export> --out <export-measure> --kind … --cuts <cut list>`, then
  `measure_style.py compare --style styles/<name>/style.json --measure <export-measure>`
  (expect most targets in range; pace moves a lot in short tests; grade the shots
  the scene lines name, not the whole film).
- `measure_style.py sidebyside --ref <ref> --test <export> --at … --test-at …` at the hook,
  a caption, a card, a character close-up and the ending.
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
