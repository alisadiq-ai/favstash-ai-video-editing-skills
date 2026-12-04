# Review the encoded cut

A successful render is only a technical starting point. Inspect the candidate
that will actually be delivered, not just the composition preview.

- Watch the opening, each layout change, critical proof and ending. The hook
  should agree with the payoff, and trimmed speech should retain its meaning.
- **First-second gate, before any other review.** Look at 0.0, 0.5, 1.0, 1.5 and
  2.0 s of every variant on its own. It fails when no headline stays on screen
  from 0.5 s through 1.5 s (changing captions don't count), when the brief's text
  hook isn't readable by 1.5 s, or when frame 1 doesn't show the hook's subject or
  motion: a black or blank frame, an empty panel, an input bar, a heading over
  unreadable UI or a pale page of small grey text. Rebuild a failing opening first;
  the steepest drop-off happens here, so it outweighs polish later in the cut.
- At normal speed, can a viewer follow speech and proof without reading a second
  explanation? Remove redundant titles, labels and footers; a frame mostly covered
  by text is shown less. Paused readability alone is not enough; check the hook's
  movement and sound as one timed event.
- **Pace pass** on explainer, tool and news cuts: spoken words ÷ length should
  reach about 4 per second (stories keep their pauses at 2.5–3). Close gaps between
  phrases to about a tenth of a second; keep a breather (0.3–0.7 s) only after a
  line that must land, before a demo that needs reading time and before the CTA.
  Something should change on screen every 1.5–2.5 s: list every longer stretch with
  nothing moving and give it a beat or a cut. In every format, a change that adds
  something (a new visual, information on screen, a spoken mini-hook, a real tool
  action, a pacing shift) lands at least every 5–7 s; filler B-roll, sound effects
  with no purpose and camera moves with no payoff don't count. A slight speed-up
  with pitch kept is fine when a real listen says it doesn't sound rushed; numbers
  can't make that call.
  In talking stretches, alternate full frame and a slight punch-in at jump cuts so
  each reads as a camera change; in a story or yap, change framing only on a new
  beat and keep it locked within a thought.
- Compare the opening's first/peak frames and a representative body sequence.
  Did source movement cancel the push? Does the body demonstrate a state change
  rather than a slide or oversized icon? Verify overlays in the encoded pixels;
  an editor's diagnostic grid is not an exported effect, and transparent assets
  can contain invisible lines even when their RGB channels look correct.
- Inspect at phone size, including the longest caption, both sides of transitions
  and animated extremes. Follow the main skill's [safe-area guidance](../SKILL.md#compose-for-a-phone).
  Measure complete text/backing/shadow bounds; check face crops, ghost faces in
  blurred fills, legible UI and collisions between captions and evidence.
- **Layout pass:** step through every beat, resting and at its animated extremes.
  No text overlaps other text or runs onto another layer's card, nothing sticks out
  of its card, text stays in the mask, whole cards stay in x=108..972, captions keep
  about 24 px clear of cards and type meets the floor after every transform. A
  beat of 0.5 s or more with the middle of the frame nearly empty reads as dead; an
  animated counter never passes its true value. Check edge text again on the final
  delivery file.
- Listen when playback is available: missing syllables, cut clicks, duplicated
  voice, unwanted demo soundtracks, music masking and overlapping SFX. Align
  audible transients to events. Do not claim a listening check from signal data.
- Probe dimensions, frame rate, duration and streams; decode the whole file.
  Check changing frames in moving shots and investigate unexpected black frames,
  freezes or silence. H.264, yuv420p and fast-start MP4, with AAC when audio is
  present, are useful delivery defaults. Verify destination-specific limits
  from current official information when those limits matter.
- Measure loudness and peaks after encoding; preserve intelligibility and
  headroom rather than forcing a universal loudness number.
- Confirm output assets have recorded reuse rights and required attribution.
  Check redactions in moving footage, not only a thumbnail.

Fix material errors before calling a cut finished. If a check cannot be done,
name it as a remaining limitation. Keep a short report in `reports/` identifying
the exact candidate/version, checks performed and open issues. Technical checks
do not constitute the creator's taste approval or permission to publish.

Keep the source/project and previous exports. Confirm linked assets exist and
state which layers are editable versus flattened. Show the actual local video
and a concise change summary. Clean up only task-created temporary files,
processes or tabs; verify a retained copy before removing duplicate media.
