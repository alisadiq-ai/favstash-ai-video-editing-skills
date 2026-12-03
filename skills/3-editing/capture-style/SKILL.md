---
name: capture-style
description: "Capture the editing style of reference videos (a reel, a few Shorts, a YouTube channel) as a named, reusable style: measure pace, jump cuts and punch-ins, cuts between words, framing, grade, colours and loudness, read captions, graphics, hook and sound by eye, and save styles/<name>/STYLE.md that edit-video applies to the creator's own footage. Use when the creator says 'edit like this', 'make a preset from this video', 'clone this channel's style' or names a style they captured before."
---

# Capture style

Turn reference videos into a style the creator can name and reuse: "edit this in my
*punchy-talker* style". A style is the **grammar** of an edit (pace, how takes are
joined, framing, captions, grade, sound), written so `edit-video` can apply it to
new footage. It never carries the reference's content.

## Ground rules

- **Grammar, not content.** Never copy the reference's words, script, jokes, logo,
  intro, mascot, music, characters, faces or one-off graphics into the style or
  an edit. Don't name the source creator inside the recipe; sources go in the
  Evidence section only. A style made from a channel is for the creator's own
  videos, never for passing work off as that channel's.
- **Analysis only.** Reference downloads are analysis copies: keep them in the
  private evidence folder and out of every output. Saved or downloadable does not
  mean reusable.
- **Measured and seen stay apart.** Numbers come from `measure.json`. Everything
  read by eye (captions, fonts, graphics, where sounds land) names the time or
  sheet it was seen in. When they disagree, check the frames; don't average them.
- Ask at most one question, and only if the name, the format or the references
  are unclear.

## 1. Name, format, references

- **Name** the style in kebab case, the way the creator will say it.
- **Pick one format** per style: a 9:16 reel/Short style or a 16:9 long-form
  style. A channel that posts both gets two styles.
- **Choose 2 to 5 references** of that format that share the look. For a channel,
  take its recent videos plus its best performers (FavStash's saved content or
  the channel page), skipping one-off formats and collaborations. One reference
  works, but its ranges will be narrow.
- Get local files: the creator's own, or analysis copies from a URL (`yt-dlp`,
  or `edit-video`'s reference helper when installed). Use
  `--cookies-from-browser` only when the creator explicitly authorizes it.

Work in the creator's workspace:

```text
styles/<name>/STYLE.md                         the recipe (keep and share)
styles/<name>/style.json                       measured targets with ranges
.favstash-studio/style-evidence/<name>/<ref>/  analysis copies, measures, sheets (private)
```

## 2. Measure each reference

Needs Python 3.10+, `numpy`, `opencv-python` and FFmpeg
(`python3 -m pip install numpy opencv-python`).

```bash
python3 <skill>/scripts/measure_style.py measure ref.mp4 --out .favstash-studio/style-evidence/<name>/<ref> [--words words.json]
```

`<skill>` is this skill's folder. Pass `--words` with a transcript that has word
times (Whisper or `hyperframes transcribe … --json`, ElevenLabs Scribe, or an
`.srt`): it makes the pause and cut-between-words numbers far more reliable. A
long video measures its first 10 minutes; for long-form, also measure a middle
stretch with `--start` and `--duration`.

What it measures, adapted from rea-video's measures (see [NOTICE.md](NOTICE.md)):

| Area | Numbers |
| --- | --- |
| Pace | cuts per minute, median and 10th–90th percentile shot length, first cut, cuts in the first 3 s, how shots are joined (cut, jump, flash, fade) |
| Talking head | share of time a face is on screen, camera set-ups, jump cuts vs punch-ins (same set-up, face ≥1.2× bigger), slow push-ins inside a shot |
| Speech | cuts between words, pauses of 0.3 s+ per minute, words per minute (with word times) |
| Framing | face height and position, shot size |
| Colour | grade of the camera footage (saturation, contrast, black level, warmth, a named look), share of screens and graphics, main and accent colours |
| Sound | integrated loudness and true peak, a rough check for a steady beat and whether cuts land on it |

It also writes sheets to look at: `shots-*.jpg` (one frame per shot, labelled
with time, length and shot size), `cuts-*.jpg` (the frames either side of every
cut) and `hook-*.jpg` (the first 3 s at 4 fps), plus `summary.md`.

**Limits.** Dissolves, wipes and whips are not detected as joins; see them on the
sheets. Faces are found with OpenCV's classic detectors, which miss strong
profiles and some sunglasses. Without word times, cuts between words and pauses
come from the audio level and are rough under music. The beat check only says
whether a steady pulse exists. Captions, fonts, stickers, graphics and sound
effects are not measured at all: read them.

## 3. Look and listen

Read every sheet, then watch the reference with sound. For each item in
[what to read by eye](references/reading.md), write what you saw and where
(`ref-2 0:04.3`). Use a dense strip to see an animation frame by frame:

```bash
python3 <skill>/scripts/measure_style.py frames ref.mp4 --at 4.3 --span 1 --fps 15 --out strip.jpg
```

Save on-screen text you read (captions, titles) one line each in
`.favstash-studio/style-evidence/<name>/<ref>/seen-text.txt` for the leak check.

## 4. Combine and write the style

```bash
python3 <skill>/scripts/measure_style.py combine .favstash-studio/style-evidence/<name>/*/measure.json --name <name> --out styles/<name>/style.json
```

Write `styles/<name>/STYLE.md` from the [style template](references/style-template.md).
Lead with **Must keep**: the three to six traits that make the style
recognisable, ranked, each with its evidence. Then the rules for pace, joins,
framing, captions, graphics, colour and sound; what is **safe to change**; what
can't be reproduced with the creator's tools; and the build: which installed
style skill to start from (`text-over-footage`, `breakout-card`, `paper-grid`,
`adaptive-glass`, `motion-effects`) or plain `edit-video`, plus the free fonts and
sounds that come closest. Name fonts as a class and the nearest free match
("a heavy geometric sans: Montserrat ExtraBold"), not as fact.

Then check it:

```bash
python3 <skill>/scripts/measure_style.py check styles/<name>/STYLE.md --words <ref>/words.json --seen <ref>/seen-text.txt --forbid "<creator name>" --forbid "@handle"
```

It fails on any run of five or more words from a transcript, any on-screen line
you saved, forbidden names, links above the Evidence section, and missing
sections. Pass `--allow` only for a phrase the creator chose to keep.

## 5. Prove it on the creator's footage

A style is a hypothesis until it edits real footage. With `edit-video`, cut a
10–15 s test from the creator's own material in the new style. Then:

1. Measure the encoded test with `measure` and run
   `measure_style.py compare --style styles/<name>/style.json --measure <test>/measure.json`.
   Short tests move a lot with one cut: judge pace by eye too.
2. Put a test frame next to a reference frame at the same beat (hook, caption,
   graphic, ending) and listen to both.
3. When the test misses, decide whether the edit or the recipe was wrong. Fix the
   recipe when it said the wrong thing or left something out, and record what
   changed in **Differences from the references**.

Show the creator the test, the compare table and the differences. A style is
ready when they say the test feels like the reference.

## Using a saved style

When the creator names a style, `edit-video` reads `styles/<name>/STYLE.md` and
`style.json` before cutting, follows **Must keep** first, and compares the export
with the targets during review. Update a style only on purpose: re-measure, bump
its date and keep the old file as `STYLE-<date>.md` if the creator might want it
back.
