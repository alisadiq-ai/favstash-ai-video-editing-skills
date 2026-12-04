---
name: capture-style
description: "Capture the editing style of reference videos (a reel, a few Shorts, a YouTube channel, an animated or 3D series) as a named, reusable style: measure pace, cuts on words and lines, camera moves, where text sits, framing, grade, colours, loudness, sound hits and the music bed; read captions, graphics, hook and sound by eye; for animated and character formats, also capture the cast, sets and camera grammar. Saves styles/<name>/STYLE.md that edit-video applies to the creator's own footage or story. Use when the creator says 'edit like this', 'make a preset from this video', 'clone this channel's style', 'make it look exactly like this series', or names a style they captured before."
---

# Capture style

Turn reference videos into a style the creator can name and reuse: "edit this in my
*punchy-talker* style". A style is the **grammar** of an edit (pace, how takes are
joined, framing, camera moves, captions, grade, sound), written so `edit-video`
can apply it to new material. For animated and character formats it also holds
the **cast and world**: how the characters, sets and cameras are built.

## Ground rules

- **Know whose style it is.** Ask once if it isn't clear:
  - **Learning a look** (another creator's channel): grammar only. Never copy the
    reference's words, script, jokes, logo, intro, mascot, music, characters,
    faces or one-off graphics. Build a new cast in the same *kind* of look; never
    redraw theirs. A style made from someone else's channel is for the creator's
    own videos, never for passing work off as that channel's.
  - **The channel owner's own style** (the creator, or a client whose videos
    you make): the cast, sets, voices and end card may be reused or rebuilt, but only
    from the owner's own files or with their written OK, and every output goes
    back to them for approval before it posts. Record the OK in Evidence.
  - In both modes the reference's *words* stay out of the recipe: new videos get
    new scripts. Hook patterns can be borrowed; premises and lines can't.
- **Analysis only.** Reference downloads are analysis copies: keep them in the
  private evidence folder and out of every output. Saved or downloadable does not
  mean reusable.
- **Measured and seen stay apart.** Numbers come from `measure.json`. Everything
  read by eye (captions, fonts, graphics, where sounds land) names the time or
  sheet it was seen in. When they disagree, check the frames; don't average them.
- **Voices.** Never clone or imitate a real person's voice without that person's
  consent. For the owner's style, use the owner's own recordings or voice IDs;
  otherwise pick a different stock voice of the same *kind* (age, energy, pace).
- Ask at most one question, and only if the name, the format, the references or
  whose style it is are unclear.

## 1. Name, format, kind, references

- **Name** the style in kebab case, the way the creator will say it.
- **Pick one format** per style: a 9:16 reel/Short style or a 16:9 long-form
  style. A channel that posts both gets two styles.
- **Say what kind of picture it is:** `camera` (filmed people), `animated`
  (cartoons, 3D renders, puppets, game footage) or `screen` (screen recordings,
  slides, motion graphics). Look at one frame from each reference before
  measuring. The kind decides what is measured and which skill builds it.
- **Choose 2 to 5 references** of that format that share the look. For a channel,
  take its recent videos plus its best performers, skipping one-off formats and
  collaborations. Channels change looks: if recent videos look different from
  the hits, they are two styles (`combine` warns when it sees this).
- Get local files: the creator's own, or analysis copies from a URL (`yt-dlp`,
  or `edit-video`'s reference helper when installed). Use
  `--cookies-from-browser` only when the creator explicitly authorizes it.
- **Transcribe each reference with word times** (Whisper `--word_timestamps`,
  `hyperframes transcribe … --json`, ElevenLabs Scribe, or an `.srt`). Most of
  the dialogue and cut measures need them.

Work in the creator's workspace:

```text
styles/<name>/STYLE.md                         the recipe (keep and share)
styles/<name>/style.json                       measured targets with ranges
styles/<name>/cast/                            character and set sheets, models, rigs (animated styles)
.favstash-studio/style-evidence/<name>/<ref>/  analysis copies, measures, sheets, beats (private)
```

When the workspace has a `brands/` folder, `styles/` above means the brand's own
`brands/<brand>/styles/` for a look one account uses, or `brands/_house/styles/`
for one every brand may use; never the studio's tracked files. Ask which when
it's unclear. To make it the brand's default, set `defaultStyle` in its
`studio.json`.

## 2. Measure each reference

Needs Python 3.10+, FFmpeg and FFprobe. Install the Python dependencies into
your editing environment. The requirements use OpenCV 4.x for face measurement.

```bash
python3 -m pip install -r "<skill>/requirements.txt"
```

```bash
python3 <skill>/scripts/measure_style.py measure ref.mp4 --out .favstash-studio/style-evidence/<name>/<ref> --kind <camera|animated|screen> --words words.json
```

`<skill>` is this skill's folder; `--out` is a folder (`x.json` means the folder
`x/`). `--words` takes word times in almost any shape: a plain list, Whisper or
ElevenLabs output, words nested under lines or utterances (a project timeline),
`[start, end, word]` triples, or `.srt`/`.vtt`. A long video measures its first 10 minutes;
for long-form, also measure a middle stretch with `--start` and `--duration`.
Measuring is light (a 45 s reel takes seconds); Whisper is not, so run
transcription through the machine's heavy-job queue if it has one.

| Area | Numbers |
| --- | --- |
| Pace | cuts per minute, median and 10th–90th percentile shot length, first cut, cuts in the first 3 s, how shots are joined (cut, jump, flash, fade) |
| Speech and lines | words per minute, pauses of 0.3 s+ per minute, spoken lines per minute and their length, cuts between words, cuts that land on a new line and new lines that get a cut (dialogue formats cut on the speaker) |
| Camera | the move inside each shot (static, push, pull, pan, tilt, roll) and the share of shots that move |
| Text | share of time with text-like regions on screen, and where the main one sits (y), how wide and tall |
| Talking head (`camera` only) | face on screen, camera set-ups, jump cuts vs punch-ins, slow push-ins, face height and position, shot size |
| Colour | grade of camera footage with a named look; for `animated` and `screen`, brightness, saturation, contrast and warmth of the picture; main and accent colours; the same per shot, so a style keeps its dark and bright scenes |
| Sound | loudness and true peak, non-speech hits per minute, how loud they peak against the voice (`hit_db`), the share of cuts that have one, the music bed's level between lines against the voice, a rough check for a steady beat |

It writes sheets to look at: `shots-*.jpg` (one frame per shot), `cuts-*.jpg`
(both sides of every cut), `hook-*.jpg` (the first 3 s at 4 fps), `summary.md`,
and `beats.md`: one row per shot with its start, length, join, camera move, text
position and the words spoken over it, plus the times of every sound hit. Beats
quote the reference, so they stay in the evidence folder; use them to see the
rhythm and to plan new scripts against.

**Limits.** Dissolves, wipes and whips are not detected as joins; see them on the
sheets. Face rows come from OpenCV's classic detectors: on cartoons and renders
they are noise, so `--kind animated` drops them (`auto` guesses from the face and
graphics shares and can be wrong). The text finder sees captions, titles and
labels but also busy textures: confirm its y on the sheets. A camera move is the
background's motion, so a window or card scaling in over a still set can read as
a push. Sound hits are any sharp attack outside the words: sound effects, ticks,
typing, music accents. The beat check only says whether a steady pulse exists.
Fonts, sticker art and what each sound *is* are not measured: read and listen.

## 3. Look and listen

Read every sheet and `beats.md`, then watch the reference with sound. For each
item in [what to read by eye](references/reading.md), write what you saw and
where (`ref-2 0:04.3`). Use a dense strip to see an animation frame by frame,
and full-size stills to study a character, a set or a card:

```bash
python3 <skill>/scripts/measure_style.py frames ref.mp4 --at 4.3 --span 1 --fps 15 --out strip.jpg
python3 <skill>/scripts/measure_style.py grab ref.mp4 --at 0.5,6.7,12.4 --out .favstash-studio/style-evidence/<name>/<ref>/stills
```

Save on-screen text you read (captions, titles) one line each in
`.favstash-studio/style-evidence/<name>/<ref>/seen-text.txt` for the leak check.
Listen for the things the numbers only count: what each hit is (pop, whoosh,
tick, typing), what it follows (a cut, a card, a reaction), how loud the music
sits, and how each character's voice sounds (age, pitch, pace, accent, energy).

## 4. Capture the cast and world (animated and character styles)

Skip this for pure editing styles. When the references have recurring
characters, a mascot, a set or a signature camera, the style isn't reproducible
without them. Follow [capturing a cast and world](references/cast.md):

1. **Grab the cast.** Full-size stills of each character from front, three
   quarters and side, every mouth shape and eye shape you can find, and every
   set. Lay them out as one sheet per character in `styles/<name>/cast/`.
2. **Write each character down**: proportions in head heights, silhouette,
   palette (hex), materials (flat, cel-shaded, clay, glossy plastic, PBR),
   outline, the face system (eyes, brows, mouth: drawn, textured or modelled),
   the expression set, how it moves (walk, idle, gestures) and how it lip-syncs.
3. **Write each set down**: layout, props that tell the story, light (key side,
   colour, practicals, time of day), lens feel, depth of field.
4. **Camera grammar**: shot sizes used, the order (wide set then close-up), how
   the camera reaches a speaker (cut, push, orbit), push-in speed and amount
   (the measure's `camera` rows), when the background goes soft.
5. **Choose how to get it**, best first, and say which in STYLE.md:
   - The owner's own files (models, rigs, renders, project files). Always ask
     first when it's the owner's style: nothing beats them.
   - A rebuild in code that matches the sheet: `blender-director` for 3D sets and
     characters, `cartoon-character` for 2D lip-sync, flat billboards drawn in
     code inside a 3D world for 2.5D cut-out looks, `3d-character` only for its
     own chibi look.
   - Generated shots (image or video models): only with a price quote and the
     creator's yes, and never for a real person's likeness.
6. **Prove the rebuild before the edit**: render a still of each character and
   set at the reference's framing, and lay them beside the reference with
   `sidebyside` (step 6). Fix proportions, palette and light until it holds
   at phone size.

For the learning-a-look mode, the cast you build is new: same kind of drawing,
different characters, names and designs.

## 5. Combine and write the style

```bash
python3 <skill>/scripts/measure_style.py combine .favstash-studio/style-evidence/<name>/*/measure.json --name <name> --out styles/<name>/style.json
```

Besides one target per number, `combine` keeps the 10th–90th percentile of
light and colour over every reference shot (`scene_range`): a style with a night
set and a day set has no single right brightness, but each scene of an edit
should sit inside that range.

If `combine` warns that the references look like two styles, split them and
combine each group under its own name. Light and colour change with the scene
inside one style (a day set and a night set), so the warning only fires when the
cutting, speech or layout differ too.

Write `styles/<name>/STYLE.md` from the [style template](references/style-template.md).
Lead with **Must keep**: the three to six traits that make the style
recognisable, ranked, each with its evidence. Then the rules for pace, joins,
camera, framing, captions, graphics, colour and sound; the cast and world and
the voices for character styles; what is **safe to change**; what can't be
reproduced; the layers the project keeps; and the build: which installed style
skill to start from (on camera: `text-over-footage`, `breakout-card`,
`paper-grid`, `adaptive-glass`, `motion-effects`; animated: `animated-explainer`,
`film-styles`, `product-motion-ads`; characters: `blender-director`,
`cartoon-character`, `3d-character`) or plain `edit-video`, plus the free fonts
and sounds that come closest. Name fonts as a class and the nearest free match
("a heavy geometric sans: Montserrat ExtraBold"), not as fact.

Then check it:

```bash
python3 <skill>/scripts/measure_style.py check styles/<name>/STYLE.md --words <ref>/words.json --seen <ref>/seen-text.txt --forbid "<creator name>" --forbid "@handle"
```

It fails on any run of five or more words from a transcript, any on-screen line
you saved, forbidden names, links above the Evidence section, and missing
sections. Pass `--allow` only for a phrase the creator chose to keep (the
owner's own catchphrase or end-card line, say).

## 6. Prove it

A style is a hypothesis until it makes a real video. With `edit-video`, make a
10–15 s test from the creator's own material (for character styles: one or two
lines of a new script with the rebuilt cast). Build it as a **layered project**
(scene clips, captions, cards, end card, one voice track per speaker, music and
sound effects on their own tracks) so revisions don't mean a rebuild. Then:

1. Measure the encoded test with `measure --kind … --cuts <cut list>` and run
   `measure_style.py compare --style styles/<name>/style.json --measure <test>`.
   Short tests move a lot with one cut: judge pace by eye too.

   **Give the meter your own cut list.** On a reference the meter finds cuts in
   the picture, and it misses some: in a live test it found 81–95% of a
   rendered reel's cuts, and fewer once the reel was graded brighter. For an
   edit you made, pass `--cuts` with the times you cut at (seconds, or
   `{"cuts": [{"start": 2.4}, …]}`), and the pace and line rows count your real
   cuts. Mark a cut `"hidden": true` only when nothing on screen changes (under a
   full-frame card); a cut under a window over a blurred scene still shows, and
   the meter sees it on the references too. Never pass `--cuts` for a reference.

   Read the result per row:
   - **Sound hits:** `hit_db` says how loud the references' hits are against
     the voice. When the count is low but `hit_db` matches, add hits; when
     `hit_db` is low too, mix them louder.
   - **Light and colour:** a whole-video number that is off but whose shots all
     sit inside the references' range reads `ok (each scene in range)`. The
     scene lines under the table name the shots (by start time) that fall
     outside that range for more than a quarter of the time: grade those, not
     the whole film.
2. Lay test frames beside reference frames at the same beats (hook, caption,
   card, character close-up, ending) and listen to both:

   ```bash
   python3 <skill>/scripts/measure_style.py sidebyside --ref ref.mp4 --test test.mp4 --at 0.5,6.7,12.4 --test-at 0.5,4.0,9.1 --out side-by-side.jpg
   ```

   `--test` also takes stills (repeat it once per still) for checking a rebuilt
   character or set before anything is animated.
3. When the test misses, decide whether the edit or the recipe was wrong. Fix the
   recipe when it said the wrong thing or left something out, and record what
   changed in **Differences from the references**.

Show the creator the test, the side-by-side, the compare table and the
differences. A style is ready when they say the test feels like the reference.

## Using a saved style

When the creator names a style, `edit-video` reads `styles/<name>/STYLE.md` and
`style.json` before cutting, follows **Must keep** first, and compares the export
with the targets during review. Update a style only on purpose: re-measure, bump
its date and keep the old file as `STYLE-<date>.md` if the creator might want it
back.
