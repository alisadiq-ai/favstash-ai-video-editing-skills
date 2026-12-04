# Capturing a cast and world

For styles whose look rests on recurring characters, a mascot, a set or a
signature camera: two-character sitcoms, cartoon story channels, mascot
explainers, 2.5D cut-out worlds. The editing grammar alone won't make these
recognisable. This page turns references into sheets and specs a rebuild can
match, and says how to check the match.

Whose cast it is decides what you may do with it (see the ground rules in
SKILL.md). Learning someone else's look means a **new** cast in the same kind of
drawing. Rebuilding the owner's own characters needs their files or their OK.

## Grab

Use `beats.md` to find the moments, then pull full-size stills:

```bash
python3 <skill>/scripts/measure_style.py grab ref.mp4 --at 0.4,2.6,6.8,11.3 --out <evidence>/<ref>/stills
```

For each character, get: a full-body or widest view, a three-quarter close-up,
every mouth shape you can find (open vowel, wide, round, closed, teeth on lip),
every eye shape (open, blink, happy arcs, flat lines, wide), each signature pose
or gesture, and the character beside a known prop for scale. For each set: the
establishing wide, the reverse angle, and the close-up background as it looks
out of focus. A dense `frames` strip across a blink, a mouth change and a step
shows how the animation is timed (on ones, on twos, held poses).

Get a three-quarter view of every character early, even if you have to hunt
for it: hair volume and how far glasses or a visor sit from the face only show
at an angle. The frames worth most are usually one front close-up (the face),
one shot with the character beside a known prop (proportions) and one wide of
the set (layout and light).

Lay the stills out as one sheet per character and one per set in
`styles/<name>/cast/` (private when the stills are the reference's frames).

## Describe

Write a spec per character that someone who has never seen the reference could
build from:

| Field | What to write |
| --- | --- |
| Silhouette | the shape read at thumbnail size: head-to-body ratio in head heights, overall form (block, pear, stick, round) |
| Proportions | head width vs body, eye spacing and size as a share of the face, limb length, what is missing (no neck, no nose, no fingers) |
| Palette | 3–5 hex colours from the stills, which part each goes on, and the accent |
| Material | flat fill, cel shading (how many tones), clay, glossy plastic, soft PBR; outline (none, thin, thick, coloured) |
| Face system | how eyes, brows and mouth are made (drawn shapes, textures swapped per frame, modelled), the expression set, and what carries emotion (eyes only, brows, mouth, whole-body squash) |
| Lip sync | mouth shapes used and how many; whether it syncs to phonemes, opens on loudness, or doesn't move |
| Motion | idle (breathing, bob), gestures, walk, blink rate, reaction timing (how long after the line) |
| Voice | age, pitch, pace, energy, accent, processing; who it should be (the owner's voice, or a stock voice of the same kind) |

And per set: the layout, the props that tell the story, light (key side, colour,
practicals, time of day, how dark), lens feel (wide and close or long and far),
depth of field, and what the set is when the background is soft.

Camera grammar from the measure and the sheets: shot sizes and their order (wide
set to open, then close-ups), how a cut finds the speaker, push-in speed and
amount (`camera.median_push_scale`; 5–10% over a shot is a slow push, 25% is a
punch), orbits or handheld drift, and when the background softens (a card over
the scene, a reaction).

## Rebuild

Pick the route by the kind of drawing, cheapest first:

- **2D cartoon lip-sync** (a flat character talking): `cartoon-character`. Draw
  the character's parts once, then swap mouths and eyes on word times.
- **2.5D cut-outs in a 3D world** (flat drawn characters standing in a lit
  set): draw each character in code (PIL or SVG) per frame, so mouths follow
  word times, blinks fall every 2–5 s and walks cycle. Put each drawing on a
  camera-facing billboard in the 3D set, with a shadow-only twin behind it so it
  casts a real shadow in the sun.
- **3D characters and sets** (blocky mascots, toy-like people, sitcom rooms):
  `blender-director`. Build from primitives with bevels and subdivision, give
  each character one material per palette colour, drive mouth shapes from word
  times (AH, EH, OO, FV, MB, rest), use dark motivated light under AgX, and keep
  depth of field on every shot. EEVEE at about 32 samples renders a 1080×1920
  frame in a few seconds on a recent laptop; run renders through the machine's
  heavy-job queue if it has one.
- **Its own chibi look only**: `3d-character`. It can't stand in for another
  cast.
- **Generated shots** (image or video models): for a set or a hard shot the code
  can't reach. Quote the price and get the creator's yes first; never generate a
  real person's likeness.

**Measure the reference in numbers before modelling.** Mark landmarks in the
reference frame as shares of the width and height (eye centres, head width,
glasses rims, desk edge, prop corners, window bars), and have the build script
print where the same points land through each camera. Framing and layout then
converge in a round or two; eyeballing wastes rounds. Use one unit for the face
(head width) and take every face part from one front close-up: that gets a face
most of the way on the first render. Remember perspective: a prop nearer the
camera looks bigger than it is.

**Sampled colours are lit colours.** A blue top reads grey-green under a warm
lamp and saturated blue on the cool side. Sample each material on both sides of
the key light and solve for the base colour and the two light colours; avoid
pixels under burned-in captions. Blender's default AgX view washes out strong
toy colours: try the Standard view when renders look paler than the samples.

**Light takes the most rounds.** Expect it to. Give fill lights a narrow spread
(area lights spill over 180° by default) and aim each at its own subject, or the
mascot's fill brightens the human's face.

**Model for animation from the start.** Build every expression and mouth shape
as its own object (or shape key) that a timeline can switch, and split paired
features per side (each eye its own object) so a wink costs nothing. Plan hair
as hand-placed clumps: procedural tufts read as rocks.

**Batch the drafts.** A draft still costs a second or two; reviewing it against
the reference is the real budget. Render all variants of a round in one queued
run and compare them on one side-by-side sheet.

Lessons from earlier clones:

- **Frame before you render.** Portrait frames are narrow: run a quick projection
  check (where each character and prop lands in 1080×1920) and fix the camera
  before spending render time.
- **Keep text out of the cast's way.** Captions go in the band the characters
  leave empty (often the sky or the top fifth) and inside the platform's safe
  area; check on a phone-shaped crop.
- **Pop cards in and out in place.** Cards that slide off the edge get cut by the
  phone crop.
- **One voice take per line.** Record each line on its own, check it word for
  word with Whisper, place the takes on a timeline and never time-stretch them;
  match the takes' loudness to each other before the mix. Cameras cut on the
  word, about 0.08 s before the line starts.
- **Render passes, not just the final.** Keep flat, clay and final passes (and a
  grid or wireframe pass if the style reveals its build) so a revision or a
  reveal beat doesn't mean a re-render.
- **Re-rendering one shot**: renderers that skip existing frames need the shot's
  old frames moved aside first.

## Check the match

Render one still per character and per set at the reference's framing and lay
them beside the reference:

```bash
python3 <skill>/scripts/measure_style.py sidebyside --ref ref.mp4 --at 2.6,6.8 --test cast/render-human.png --test cast/render-mascot.png --out cast/side-by-side.jpg
```

Score each pair 1–5 on silhouette, proportions, palette, face, material, light
and framing, at phone size (look at the sheet at 30% zoom). Fix the lowest score
first; silhouette and palette carry most of the recognition, surface detail the
least. Record the scores and what's left in STYLE.md's **Cast and world**
section, and say plainly when the rebuild is a lookalike rather than the
original: for the owner's own characters, their files are always the better
source.
