# Notice

`scripts/measure_style.py` contains code adapted from rea-video:

```
rea-video
Copyright 2026 JuneYaooo

Licensed under the Apache License, Version 2.0.
```

Source: <https://github.com/JuneYaooo/rea-video>. A copy of the Apache License,
Version 2.0 is in this repository's `LICENSE` file and at
<https://www.apache.org/licenses/LICENSE-2.0>.

What was adapted, and what changed:

- **Shot detection** (`rea_video/shots.py`): the frame track (colour-histogram
  distance, pixel difference, changed-pixel share on small thumbnails), the hard
  cut, jump cut, brief-flash, back-to-before and fade rules, the flash
  transition and the minimum-shot assembly. Changed: frames are read through an
  FFmpeg pipe at a constant rate; the dissolve, wipe, gradual-transition,
  low-frame-rate jump and motion-graphics beat detectors were left out.
- **Editing summary** (`rea_video/aspects/editing.py`): the background-layout
  signature with the subject masked, the camera set-up clustering, and jump cut
  vs punch-in by face scale. Changed: the subject is a face found with OpenCV's
  bundled Haar cascades instead of rea-video's subject finder; speaker shots
  replace rea-video's filmed-shot classification; cuts are checked against word
  times or a dip in the audio level instead of a separated voice track.
- **Colour grade** (`rea_video/aspects/grade.py`): the per-frame grade measures
  and the named looks. Changed: English wording only; graphics-heavy shots are
  left out of the grade; a palette and accent colours were added.
- **Shot size** (`rea_video/aspects/framing.py`): the face-height thresholds.

Not from rea-video: the camera-move, text-region, spoken-line, sound-hit and
music-bed measures, the picture kind, the beat table, the two-looks warning in
`combine`, and the `grab` and `sidebyside` commands are this skill's own. When
the picture is not camera footage, the grade measures describe the whole
picture and are not named as a look.

The leak check is informed by rea-video's capsule export, which strips a
reference's words before reusing its form; no code from it is included.

The capture method (read the whole reference and the frames around each change,
ask at most once, prove the recipe on a faithful test, record differences) and
the keep / change / differences layout of `STYLE.md` are informed by OpenMotion
(<https://github.com/nexu-io/openmotion>, Apache-2.0); no code or text from it is
included.
