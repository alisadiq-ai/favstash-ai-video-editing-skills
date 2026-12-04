# What to read by eye

The script measures timing, framing and colour. These come from looking and
listening. Read the whole reference first, then the frames around each change.
Before calling something a cut, a flash or an animation, check the frames on both
sides of it: one odd frame is often a glitch, a flash or a caption arriving.
Write each finding with where you saw it (`ref-1 0:03.2`, `cuts-01 #7`) and how
many references show it. A trait in one reference out of four is a variation,
not the style.

Start from `beats.md`: it lists every shot with its words, camera move and text
position, and every sound hit. It tells you where to look; it doesn't tell you
what you'll see.

## The hook (first 3 seconds)

- What frame 1 shows: face, text, B-roll, a result, a question.
- The first spoken line's shape (question, claim, number, "POV"), not its words.
- Text on screen before the first word, and how long until the first cut.
- Any sound on frame 1: a hit, a riser, music from silence.

## Captions

- Layer: word by word, a phrase at a time, or full lines; how many words per
  caption.
- Position: the y of the caption block and whether it moves to avoid the face.
- Type: font class (geometric sans, condensed, serif, handwritten, rounded),
  weight, case, size as a share of frame width, line spacing.
- Treatment: fill, stroke, shadow, box or pill behind, keyword highlight (colour,
  box, size jump, emoji).
- Motion: entrance (cut, pop, scale, slide, typewriter, word light-up), exit, and
  timing against speech (on the word, before, after). Check with a `frames` strip.
- A second text layer (titles, labels, numbers) and when it appears.

## Picture

- Set-up: background, distance, eye line, lighting (key side, practicals,
  colour), lens feel (wide and close, or longer and further).
- Punch-ins: when they happen (emphasis, every sentence, at random) and how much.
  The script counts them; you say why they happen.
- Inserts: B-roll, screen recordings, photos, memes, stock, generated shots. What
  each is for and how long it stays.
- Graphics: lower thirds, arrows, circles, counters, stickers, emoji, progress
  bars, frames, split screens. How often, and whether they animate.
- Transitions the script missed: whips, zoom blurs, wipes, glitches, light leaks.
- Camera: the script names each shot's move; say what motivates it (a push on a
  punchline, an orbit on a reveal) and whether a "push" is really a card scaling
  in over a still set.

## Dialogue and characters

- Who speaks each line, and whether every change of speaker is a cut (shot and
  reverse shot) or one shot holds both.
- Reaction shots: who reacts, how long, and with what (eyes, a gesture, a pause).
- Speaker labels or colours on captions.
- For characters, sets and voices in detail, use
  [capturing a cast and world](cast.md).

## Sound

- Music: present or not, energy, whether it ducks under speech, where it drops
  out or hits.
- Sound effects: what each follows (cuts, captions, graphics, zooms), and how
  loud they are against the voice (`hit_db` in `measure.json`: the hits' median
  peak against the voice's level; about −6 dB means a pop you hear clearly under
  speech, `hit_db_loud` is the loudest tenth). `hits_per_min` only counts hits
  that stand out of the mix. The `hit_times` in `measure.json` and the end
  of `beats.md` say when; listen to say what (pop, whoosh, tick, typing, riser).
  A run of hits every 0.1–0.2 s is usually typing or a counter ticking.
- Music bed: `bed_db` says how far under the voice it sits between lines (about
  −10 to −20 dB is a bed you can hear, −30 or lower is near silence). It is the
  level of whatever fills the pauses, so listen before calling it music: room
  tone in a compressed talking head, or loose word times, can read −5 to −15 dB
  with no music at all.
- Voice: processing (dry, compressed, room), breaths kept or cut, pace.

## Ending

- How it ends: loop back to the start, call to action, a hard cut, a card. The
  shape of the call to action, not its words.

## Can't reproduce

Note anything the creator's tools or footage can't match: a studio set, drone
shots, a custom 3D intro, licensed music, another creator's characters or voices.
Say what comes closest instead, and for a cast, which rebuild route in
[cast.md](cast.md) gets nearest.
