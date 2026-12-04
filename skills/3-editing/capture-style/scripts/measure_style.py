#!/usr/bin/env python3
"""Measure how a video is edited, combine references into a named style, compare an edit with it,
and check that a STYLE.md carries no words from its references.

  measure  VIDEO --out DIR [--words FILE] [--kind auto|camera|animated|screen] [--start S] [--duration S]
           shots and cuts, pace, jump cuts and punch-ins, cuts in speech pauses, spoken lines and cuts on
           them, camera moves inside shots, where text sits, framing, colour grade, loudness, sound hits and
           the music bed, a rough beat check, contact sheets for looking (shots, cuts, the first 3 s) and a
           private beat table (beats.md)
  combine  MEASURE.json... --out style.json      targets with ranges, from one or more references
  compare  --style style.json --measure MEASURE.json   how far an edit sits from each target
  check    STYLE.md [--words FILE] [--seen FILE] [--forbid TEXT]   leaked reference text, missing sections
  frames   VIDEO --at S [--span S] [--fps N] --out sheet.jpg   a dense strip, to watch an animation
  grab     VIDEO --at S1,S2 --out DIR       full-size stills, to model characters, sets and props from
  sidebyside --ref VIDEO --test VIDEO|STILL --at S1,S2 [--test-at T1,T2] --out sheet.jpg
           reference and test in labelled pairs: the proof that a rebuild matches

The shot detection, the editing summary (camera set-ups, jump cuts, punch-ins, cuts in pauses) and the
colour-grade measures are adapted from rea-video (https://github.com/JuneYaooo/rea-video),
Copyright 2026 JuneYaooo, Apache-2.0. NOTICE.md in this skill says what changed.

Needs Python 3.10+, the packages in requirements.txt, and ffmpeg/ffprobe on PATH.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import statistics
import subprocess
import sys
from pathlib import Path

try:  # only measuring needs these; combine, compare and check run on plain Python
    import cv2
    import numpy as np
except ImportError:  # pragma: no cover - depends on the machine
    cv2 = np = None


def need_media_libs() -> None:
    if cv2 is None or np is None:
        sys.exit("Install NumPy and OpenCV from capture-style/requirements.txt in your editing environment.")

FORMAT_VERSION = 1

# --- shot detection (adapted from rea-video shots.py) -------------------------------------------------
THUMB_W = 96
FLAT_STD = 8.0  # a frame this flat is a card: changed pixels are counted on colour
JUMP_MIN_CHANGED, JUMP_RATIO, JUMP_QUIET, JUMP_MIN_RETURN = 0.17, 2.5, 2, 0.7
SHORT_SHOT_S = 0.12  # shortest shot kept between two clean hard cuts
MIN_SHOT_S = 0.35
CUT_THRESHOLD = 0.30

# --- editing and framing (adapted from rea-video aspects/editing.py and aspects/framing.py) -------------
SAME_POSITION = 18.0  # mean |diff| of 0..255 BGR cells of the 6x10 background layout
PUNCH_RATIO = 1.2  # same set-up, face this much bigger or smaller: a punch-in, not a jump cut
POSITION_MIN_SHARE = 0.08
# face height / frame height
FACE_SIZES = [(0.40, "extreme close-up"), (0.25, "close-up"), (0.14, "medium close-up"), (0.08, "medium shot"),
              (0.04, "full shot"), (0.0, "wide shot")]
SIZE_ABBR = {"extreme close-up": "ECU", "close-up": "CU", "medium close-up": "MCU", "medium shot": "MS",
             "full shot": "FS", "wide shot": "WS"}
ZOOM_IN_SHOT = 1.08  # face grows or shrinks this much inside one shot: a push or a pull

GRADE_KEYS = ("sat", "contrast", "black", "white", "shadow_b", "highlight_b", "mean_b", "mean_l")
GRAPHICS_FLAT = 0.5  # a shot whose frames are this flat is a screen, card or drawing, not camera footage


# ======================================================================================================
# media


def _rate(value: str | None) -> float:
    try:
        num, den = str(value).split("/")
        return float(num) / float(den) if float(den) else 0.0
    except (ValueError, ZeroDivisionError):
        return 0.0


def probe(path: Path) -> dict:
    out = subprocess.run(["ffprobe", "-v", "error", "-print_format", "json", "-show_streams", "-show_format", str(path)],
                         capture_output=True, text=True)
    if out.returncode != 0:
        sys.exit(f"ffprobe could not read {path}: {out.stderr.strip()}")
    data = json.loads(out.stdout)
    video = next((s for s in data.get("streams", []) if s.get("codec_type") == "video"), None)
    audio = next((s for s in data.get("streams", []) if s.get("codec_type") == "audio"), None)
    if video is None:
        sys.exit(f"No video stream in {path}")
    width, height = int(video["width"]), int(video["height"])
    rotation = 0
    for side in video.get("side_data_list", []) or []:
        if "rotation" in side:
            rotation = int(float(side["rotation"]))
    rotation = rotation or int(float((video.get("tags") or {}).get("rotate", 0) or 0))
    if abs(rotation) % 180 == 90:
        width, height = height, width
    rate = video.get("avg_frame_rate") or video.get("r_frame_rate") or "30/1"
    fps = _rate(rate) or _rate(video.get("r_frame_rate")) or 30.0
    if fps > 60:  # slow-motion and high-rate captures: analyse at 60
        rate, fps = "60/1", 60.0
    duration = float((data.get("format") or {}).get("duration") or video.get("duration") or 0.0)
    return {"width": width, "height": height, "fps": round(fps, 3), "rate": rate, "duration": round(duration, 3),
            "audio": audio is not None, "video_codec": video.get("codec_name")}


def scaled_size(info: dict, width: int) -> tuple[int, int]:
    height = max(2, int(round(width * info["height"] / info["width"] / 2.0)) * 2)
    return width, height


def read_frames(path: Path, info: dict, width: int, start: float, duration: float | None, select: list[int] | None = None):
    """Yield BGR frames at a constant rate (the source's), scaled to `width`. With `select`, only those frame numbers."""
    w, h = scaled_size(info, width)
    cmd = ["ffmpeg", "-v", "error", "-nostdin"]
    if start:
        cmd += ["-ss", f"{start:.3f}"]
    cmd += ["-i", str(path)]
    if duration:
        cmd += ["-t", f"{duration:.3f}"]
    # Frames are picked here, not with an FFmpeg select expression: a select with more than about 100
    # eq() terms fails to parse ("Cannot allocate memory"), which silently dropped pass 2 on fast-cut videos.
    vf = f"fps={info['rate']},scale={w}:{h}:flags=area"
    cmd += ["-an", "-vf", vf, "-f", "rawvideo", "-pix_fmt", "bgr24", "-"]
    wanted = set(select) if select is not None else None
    last = max(wanted) if wanted else None
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    size = w * h * 3
    i = 0
    try:
        while True:
            buf = proc.stdout.read(size)
            if len(buf) < size:
                break
            if wanted is None or i in wanted:
                yield np.frombuffer(buf, np.uint8).reshape(h, w, 3)
            i += 1
            if last is not None and i > last:
                break
    finally:
        proc.stdout.close()
        proc.wait()
        if proc.returncode not in (0, None, -13) and wanted is None:
            print(f"ffmpeg exited {proc.returncode} while reading {path}", file=sys.stderr)


def read_audio(path: Path, start: float, duration: float | None, rate: int = 11025) -> np.ndarray:
    cmd = ["ffmpeg", "-v", "error", "-nostdin"]
    if start:
        cmd += ["-ss", f"{start:.3f}"]
    cmd += ["-i", str(path)]
    if duration:
        cmd += ["-t", f"{duration:.3f}"]
    cmd += ["-vn", "-ac", "1", "-ar", str(rate), "-f", "f32le", "-"]
    out = subprocess.run(cmd, capture_output=True)
    return np.frombuffer(out.stdout, np.float32) if out.returncode == 0 else np.zeros(0, np.float32)


def loudness(path: Path, start: float, duration: float | None) -> dict:
    cmd = ["ffmpeg", "-hide_banner", "-nostdin"]
    if start:
        cmd += ["-ss", f"{start:.3f}"]
    cmd += ["-i", str(path)]
    if duration:
        cmd += ["-t", f"{duration:.3f}"]
    cmd += ["-vn", "-af", "ebur128=peak=true", "-f", "null", "-"]
    err = subprocess.run(cmd, capture_output=True, text=True).stderr
    summary = err[err.rfind("Summary:"):] if "Summary:" in err else ""
    lufs = re.search(r"I:\s+(-?[\d.]+) LUFS", summary)
    peak = re.search(r"Peak:\s+(-?[\d.]+) dBFS", summary)
    lra = re.search(r"LRA:\s+(-?[\d.]+) LU", summary)
    return {"lufs": float(lufs.group(1)) if lufs else None, "true_peak_dbfs": float(peak.group(1)) if peak else None,
            "lra": float(lra.group(1)) if lra else None}


def load_cuts(path: Path) -> list[dict]:
    """Cut times from the edit itself, when it is ours: a list of seconds, a list of {start | t | time | at, hidden?,
    kind?}, or any of those under "cuts" or "shots". A cut at 0 s (the first shot) is dropped. hidden: true marks a
    cut the viewer cannot see (it lands under a full-frame card or a blurred backdrop); it is reported but left out of
    pace and editing, so the edit is counted the way the references were (they only show the cuts you can see)."""
    data = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(data, dict):
        data = data.get("cuts", data.get("shots", []))
    out = []
    for c in data if isinstance(data, list) else []:
        if isinstance(c, (int, float)):
            c = {"start": c}
        if not isinstance(c, dict):
            continue
        t = next((c[k] for k in ("start", "t", "time", "at") if isinstance(c.get(k), (int, float))), None)
        if t is not None and t > 0.02:
            out.append({"t": float(t), "hidden": bool(c.get("hidden")), "kind": str(c.get("transition", "cut"))
                        if c.get("transition") in ("cut", "jump", "flash", "fade") else "cut"})
    out.sort(key=lambda c: c["t"])
    return [c for i, c in enumerate(out) if i == 0 or c["t"] - out[i - 1]["t"] > 0.02]


def shots_from_cuts(cuts: list[dict], start: float, fps: float, n: int) -> list[dict]:
    bounds = []
    for c in cuts:
        f = int(round((c["t"] - start) * fps))
        if 0 < f < n and (not bounds or f > bounds[-1][0]):
            bounds.append((f, c["kind"]))
    shots, a, kind = [], 0, "start"
    for f, k in bounds + [(n, None)]:
        shots.append({"index": len(shots) + 1, "start_frame": a, "end_frame": f, "transition_in": kind})
        a, kind = f, k
    return shots


def level_db(samples: np.ndarray, rate: int, hop_s: float = 0.01) -> np.ndarray:
    hop = max(1, int(rate * hop_s))
    n = samples.size // hop
    if n == 0:
        return np.zeros(0)
    rms = np.sqrt(np.mean(samples[:n * hop].reshape(n, hop).astype(np.float64) ** 2, axis=1))
    return 20 * np.log10(rms + 1e-9)


def quiet_runs(db: np.ndarray, threshold: float, hop_s: float, min_s: float) -> list[tuple[float, float]]:
    quiet = db < threshold
    runs, k = [], 0
    while k < len(quiet):
        if quiet[k]:
            j = k
            while j < len(quiet) and quiet[j]:
                j += 1
            if (j - k) * hop_s >= min_s:
                runs.append((k * hop_s, j * hop_s))
            k = j
        else:
            k += 1
    return runs


# ======================================================================================================
# words (optional transcript with word times)


def _word_items(node) -> list:
    """Every word-like item in a transcript, at any depth: a dict with a start and an end; when a dict holds its own
    list of words (a segment, a line, an utterance), its words are taken instead of the dict itself."""
    if isinstance(node, list):
        if len(node) >= 2 and all(isinstance(x, (int, float)) for x in node[:2]) and not any(isinstance(x, (list, dict)) for x in node):
            return [{"start": node[0], "end": node[1], "text": node[2] if len(node) > 2 else ""}]  # [start, end, word]
        return [w for x in node for w in _word_items(x)]
    if not isinstance(node, dict):
        return []
    inner = [w for key in ("words", "segments", "lines", "utterances", "items", "results") if isinstance(node.get(key), list)
             for w in _word_items(node[key])]
    if inner:
        return inner
    return [node] if any(k in node for k in ("start", "start_time", "s")) else []


def load_words(path: Path | None) -> list[dict]:
    """Accept a plain list of words ({start, end, text} or [start, end, word]), or words nested at any depth under
    words / segments / lines / utterances (Whisper, ElevenLabs Scribe, our own timeline.json), or an .srt/.vtt."""
    if path is None:
        return []
    text = path.read_text(encoding="utf-8", errors="replace")
    if path.suffix.lower() in (".srt", ".vtt"):
        out = []
        for block in re.split(r"\n\s*\n", text.strip()):
            m = re.search(r"(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)", block)
            if not m:
                continue
            g = [int(x) for x in m.groups()]
            a = g[0] * 3600 + g[1] * 60 + g[2] + g[3] / 1000
            b = g[4] * 3600 + g[5] * 60 + g[6] + g[7] / 1000
            lines = block.splitlines()
            k = next(i for i, line in enumerate(lines) if "-->" in line)
            out.append({"start": a, "end": b, "text": " ".join(lines[k + 1:]).strip(), "segment": True})
        return out
    items = _word_items(json.loads(text))
    out = []
    for w in items:
        if not isinstance(w, dict):
            continue
        if w.get("type") in ("spacing", "audio_event"):  # ElevenLabs Scribe marks gaps and sounds as items
            continue
        a, b = w.get("start", w.get("start_time", w.get("s"))), w.get("end", w.get("end_time", w.get("e")))
        t = w.get("text", w.get("word", w.get("w", "")))
        if isinstance(a, (int, float)) and isinstance(b, (int, float)) and b >= a:
            out.append({"start": float(a), "end": float(b), "text": str(t).strip()})
    return sorted(out, key=lambda w: w["start"])


# ======================================================================================================
# shot detection, adapted from rea-video shots.py (hard cuts, jump cuts, flashes, fades)


def _hist(bgr: np.ndarray) -> np.ndarray:
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    h = cv2.calcHist([hsv], [0, 1, 2], None, [16, 4, 4], [0, 180, 0, 256, 0, 256])
    cv2.normalize(h, h, alpha=1.0, norm_type=cv2.NORM_L1)
    return h.flatten().astype(np.float32)


def build_track(frames) -> dict:
    hist_d, pix_d, chg, luma, thumbs = [], [], [], [], []
    prev_h = prev_g = prev_c = None
    for bgr in frames:
        g = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)
        h = _hist(bgr)
        if prev_h is None:
            hist_d.append(0.0)
            pix_d.append(0.0)
            chg.append(0.0)
        else:
            d = np.abs(g - prev_g)
            hist_d.append(float(cv2.compareHist(prev_h, h, cv2.HISTCMP_BHATTACHARYYA)))
            pix_d.append(float(d.mean() / 255.0))
            thr = max(6.0, 0.35 * float(min(g.std(), prev_g.std())))
            if g.std() < FLAT_STD or prev_g.std() < FLAT_STD:
                dc = np.abs(bgr.astype(np.float32) - prev_c).max(axis=2)
                chg.append(float((dc > thr).mean()))
            else:
                chg.append(float((d > thr).mean()))
        luma.append(float(g.mean()))
        thumbs.append(g.astype(np.uint8))
        prev_h, prev_g, prev_c = h, g, bgr.astype(np.float32)
    return {"hist_dist": np.array(hist_d), "pix_diff": np.array(pix_d), "changed": np.array(chg),
            "luma": np.array(luma), "thumbs": thumbs}


def _local_median(x: np.ndarray, radius: int) -> np.ndarray:
    out = np.empty_like(x)
    n = len(x)
    for i in range(n):
        lo, hi = max(0, i - radius), min(n, i + radius + 1)
        window = np.concatenate([x[lo:i], x[i + 1:hi]]) if hi - lo > 1 else x[lo:hi]
        out[i] = np.median(window) if len(window) else 0.0
    return out


def _returns(thumbs: list, i: int, span: int = 4) -> float:
    n = len(thumbs)
    if i < 1 or i + 1 >= n:
        return 1.0
    cur = thumbs[i].astype(np.float32)
    first = float(np.abs(cur - thumbs[i - 1].astype(np.float32)).mean()) + 1e-6
    best = float("inf")
    for j in range(max(0, i - 3), i):
        a = thumbs[j].astype(np.float32)
        jump = float(np.abs(cur - a).mean()) + 1e-6
        if jump < 0.2 * first:
            continue
        later = min(float(np.abs(thumbs[k].astype(np.float32) - a).mean()) for k in range(i + 1, min(n, i + 1 + span)))
        best = min(best, later / jump)
    return best if best != float("inf") else 1.0


def _brief_flash(track: dict, i: int) -> bool:
    luma = track["luma"]
    pre = float(luma[max(0, i - 3):i].min())
    rise = float(luma[i]) - pre
    if rise <= 5.0 or i + 2 >= len(luma):
        return False
    return float(luma[i + 2]) - pre < 0.5 * rise and _returns(track["thumbs"], i) < 0.6


def _back_to_before(thumbs: list, i: int) -> bool:
    if i < 3:
        return False
    cur = thumbs[i].astype(np.float32)
    first = float(np.abs(cur - thumbs[i - 1].astype(np.float32)).mean())
    if first < 0.5:
        return False
    return min(float(np.abs(cur - thumbs[j].astype(np.float32)).mean()) for j in (i - 3, i - 2)) < 0.3 * first


def _jump_cut(track: dict, i: int) -> bool:
    c, d = track["changed"], track["pix_diff"]
    n = len(c)
    if i < 4 or i + 4 > n or c[i] < JUMP_MIN_CHANGED:
        return False
    side_c = max(float(np.median(c[max(0, i - 6):i])), float(np.median(c[i + 1:i + 7])))
    side_d = max(float(np.median(d[max(0, i - 6):i])), float(np.median(d[i + 1:i + 7])))
    if c[i] < JUMP_RATIO * (side_c + 0.02) or d[i] < 2.0 * (side_d + 0.004):
        return False
    near = np.concatenate([c[i - JUMP_QUIET:i], c[i + 1:i + 1 + JUMP_QUIET]])
    if float(near.max()) > 0.5 * float(c[i]):
        return False
    return _returns(track["thumbs"], i) >= JUMP_MIN_RETURN


def _flash(luma: np.ndarray, start: int, end: int, fps: float) -> float:
    if start < 1 or end - start < 3:
        return 0.0
    before = float(np.median(luma[max(0, start - 3):start]))
    settle = float(np.median(luma[start + 1:end][-max(1, min(end - start - 1, int(fps))):]))
    jump = float(luma[start]) - max(before, settle)
    if jump < 40:
        return 0.0
    k = start
    while k + 1 < end and luma[k + 1] - settle > 0.2 * jump:
        k += 1
    if k == start or k - start > fps * 1.5:
        return 0.0
    return (k + 1 - start) / fps


def detect_shots(track: dict, fps: float) -> list[dict]:
    n = len(track["luma"])
    if n == 0:
        return []
    score = 0.6 * track["hist_dist"] + 0.4 * np.clip(track["pix_diff"] * 4.0, 0, 1)
    score[0] = 0.0
    radius = max(4, int(round(fps * 0.5)))
    base = _local_median(score, radius)
    chg = track["changed"]
    chg_base = _local_median(chg, radius)
    boundaries: dict[int, tuple[str, float]] = {}

    # 1) hard cuts and jump cuts: a spike well above local activity
    for i in range(1, n):
        s = score[i]
        strong = s > CUT_THRESHOLD and s > base[i] * 2.5 + 0.06 and chg[i] > 0.25
        relative = chg[i] > 0.45 and chg[i] > chg_base[i] * 3 + 0.2 and s > base[i] * 4 + 0.03
        still_swap = (s > CUT_THRESHOLD and track["hist_dist"][i] > 0.25 and chg[i] > 0.18 and chg_base[i] < 0.01
                      and s > base[i] * 5 + 0.1 and i >= 3 and float(track["pix_diff"][i - 3:i].max()) < 1e-3)
        jump = _jump_cut(track, i)
        if strong or relative or still_swap or jump:
            # a flash or a one- or two-frame glitch: the picture comes back, so nothing was cut
            if _brief_flash(track, i) or _back_to_before(track["thumbs"], i):
                continue
            same_take = jump and track["hist_dist"][i] < 0.4 and chg[i] < 0.5
            boundaries[i] = ("jump" if same_take else "cut", float(max(s, chg[i])))

    # 2) fades through black or white: luma dips to an extreme and comes back
    luma = track["luma"]
    lo_l = min(10.0, float(np.percentile(luma, 50)) * 0.35)
    dark = (luma < lo_l) | (luma > 248)
    i = 0
    while i < n:
        if dark[i]:
            j = i
            while j < n and dark[j]:
                j += 1
            flat = min(float(track["thumbs"][k].std()) for k in range(i, j)) < 4.0
            if 0 < i and j < n and (j - i) <= fps * 2.5 and flat and not any(abs(j - b) < radius for b in boundaries):
                boundaries[j] = ("fade", 0.5)
            i = j
        else:
            i += 1

    # assemble shots, enforcing a minimum length; a very short shot survives between two clean hard cuts
    def clean(b: int) -> bool:
        kind, strength = boundaries[b]
        return kind in ("cut", "jump") and strength >= 0.35

    min_len = max(1, int(round(MIN_SHOT_S * fps)))
    short_len = max(1, int(round(SHORT_SHOT_S * fps)))
    kept: list[int] = []
    for b in sorted(boundaries):
        prev = kept[-1] if kept else 0
        gap = b - prev
        if gap >= min_len or (gap >= short_len and clean(b) and (not kept or clean(prev))
                              and float(chg[prev + 1:b].max(initial=0.0)) < 0.3):
            kept.append(b)
        elif kept and boundaries[b][1] > boundaries[prev][1] and b - (kept[-2] if len(kept) > 1 else 0) >= short_len:
            kept[-1] = b
    if kept and n - kept[-1] < min_len:
        kept.pop()
    shots, start, kind = [], 0, "start"
    for b in kept + [n]:
        shot = {"index": len(shots) + 1, "start_frame": start, "end_frame": b, "transition_in": kind}
        if kind == "cut" and _flash(luma, start, b, fps):
            shot["transition_in"] = "flash"
        shots.append(shot)
        if b < n:
            kind = boundaries[b][0]
        start = b
    return shots


# ======================================================================================================
# per-shot measures


_CASCADES: list = []


def faces(bgr: np.ndarray) -> list[tuple[float, float, float, float]]:
    """Faces, frontal or in profile, as (x, y, w, h) fractions of the frame, largest first."""
    if not _CASCADES:
        for name, neighbours in (("haarcascade_frontalface_default.xml", 6), ("haarcascade_frontalface_alt2.xml", 4),
                                 ("haarcascade_profileface.xml", 5)):
            _CASCADES.append((cv2.CascadeClassifier(cv2.data.haarcascades + name), neighbours, "profile" in name))
    gray = cv2.equalizeHist(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY))
    h, w = gray.shape
    side = max(24, int(min(w, h) * 0.06))
    boxes = []
    for cascade, neighbours, profile in _CASCADES:
        for flip in ((False, True) if profile else (False,)):
            img = cv2.flip(gray, 1) if flip else gray
            found = cascade.detectMultiScale(img, scaleFactor=1.1, minNeighbors=neighbours, minSize=(side, side))
            for (x, y, fw, fh) in (found if len(found) else []):
                x = w - x - fw if flip else x
                boxes.append((x / w, y / h, fw / w, fh / h))
        if boxes:  # the first detector that finds a face decides; the next ones are fallbacks
            break
    return sorted(boxes, key=lambda b: b[2] * b[3], reverse=True)


def bg_signature(bgr: np.ndarray, face: tuple | None) -> list[float]:
    """The colour layout of the background, with the subject masked out (rea-video aspects/editing.py)."""
    small = cv2.resize(bgr, (6, 10), interpolation=cv2.INTER_AREA).astype(np.float32)
    keep = np.ones((10, 6), bool)
    if face:
        bx, by, bw, bh = face
        grow = 0.5
        x0, y0 = max(0, int((bx - grow * bw) * 6)), max(0, int((by - 0.3 * bh) * 10))
        x1 = min(6, int(np.ceil((bx + (1 + grow) * bw) * 6)))
        keep[y0:10, x0:x1] = False  # a face: mask its body below it too
    small[~keep] = -1
    return [round(float(v), 1) for v in small.ravel()]


def _dist(a: list[float], b: list[float]) -> float:
    pairs = [(x, y) for x, y in zip(a or [], b or []) if x >= 0 and y >= 0]
    return float(np.mean([abs(x - y) for x, y in pairs])) if len(pairs) >= 8 else 1e9


def _tint(b: np.ndarray, mask: np.ndarray) -> float:
    return float(b[mask].mean()) if mask.sum() > 0.02 * mask.size else 0.0


def frame_grade(bgr: np.ndarray) -> dict:
    """Saturation, contrast, black/white level and warm-cool split (rea-video aspects/grade.py)."""
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    L = lab[..., 0] * (100.0 / 255.0)
    b = lab[..., 2] - 128.0
    v, s = hsv[..., 2], hsv[..., 1].astype(np.float32) / 255.0
    lit = v > 40
    lo, hi = np.percentile(L, 20), np.percentile(L, 80)
    neutral = np.hypot(lab[..., 1] - 128.0, b) < 20
    # flat 8x8 blocks: screens, cards and drawn graphics are mostly flat; camera footage almost never is
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)
    bh, bw = gray.shape[0] // 8, gray.shape[1] // 8
    blocks = gray[:bh * 8, :bw * 8].reshape(bh, 8, bw, 8).std(axis=(1, 3))
    return {"flat": float((blocks < 2.0).mean()),
            "sat": float(s[lit].mean()) if lit.any() else 0.0, "contrast": float(L.std() / 100.0),
            "black": float(np.percentile(L, 2)), "white": float(np.percentile(L, 98)),
            "shadow_b": _tint(b, (L <= lo) & (L > 3) & neutral), "highlight_b": _tint(b, (L >= hi) & neutral),
            "mean_b": float(b.mean()), "mean_l": float(L.mean())}


def grade_words(m: dict) -> dict:
    if not m:
        return {}
    sat, con, black = m["sat"], m["contrast"], m["black"]
    saturation = ("near monochrome" if sat < 0.06 else "low saturation" if sat < 0.2
                  else "high saturation" if sat > 0.45 else "normal saturation")
    contrast = "low contrast" if con < 0.16 else "high contrast" if con > 0.28 else "normal contrast"
    lifted = black > 12
    split = m["shadow_b"] < -5 and m["highlight_b"] > 8
    warm = m["mean_b"] > 12
    tone = "warm" if warm else "cool" if m["mean_b"] < 2 else "neutral"
    if sat < 0.06:
        look = "black and white"
    elif split:
        look = "teal-orange (teal shadows, warm highlights)"
    elif lifted and m["mean_l"] > 55 and sat < 0.3:
        look = "airy (bright, low saturation, lifted blacks)"
    elif lifted and warm:
        look = "vintage film (lifted blacks, warm)"
    elif m["mean_l"] < 35 and sat < 0.3:
        look = "dark and desaturated"
    elif sat > 0.45 and con > 0.2:
        look = "vivid, high saturation"
    else:
        look = "natural (close to the camera's colours)"
    return {"look": look, "saturation": saturation, "contrast": contrast,
            "black": "lifted blacks" if lifted else "normal blacks", "tone": tone}


def shot_size(face_h: float | None) -> str | None:
    if face_h is None:
        return None
    return next(name for th, name in FACE_SIZES if face_h >= th)


# ======================================================================================================
# camera moves inside a shot, text on screen, spoken lines and sound hits (not from rea-video)

MOVE_SCALE, MOVE_SHIFT, MOVE_ROLL = 0.03, 0.03, 2.0  # over the middle 60% of a shot


def camera_move(a: np.ndarray, b: np.ndarray) -> dict | None:
    """The dominant motion between two frames of one shot: scale (push/pull), shift (pan/tilt) and roll.
    RANSAC on ORB matches follows the background, so a character moving in a still frame reads as static."""
    ga, gb = cv2.cvtColor(a, cv2.COLOR_BGR2GRAY), cv2.cvtColor(b, cv2.COLOR_BGR2GRAY)
    orb = cv2.ORB_create(600)
    ka, da = orb.detectAndCompute(ga, None)
    kb, db = orb.detectAndCompute(gb, None)
    if da is None or db is None or len(ka) < 15 or len(kb) < 15:
        return None
    matches = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True).match(da, db)
    if len(matches) < 15:
        return None
    pa = np.float32([ka[m.queryIdx].pt for m in matches])
    pb = np.float32([kb[m.trainIdx].pt for m in matches])
    mat, inliers = cv2.estimateAffinePartial2D(pa, pb, method=cv2.RANSAC, ransacReprojThreshold=3.0)
    if mat is None or inliers is None or int(inliers.sum()) < 12:
        return None
    h, w = ga.shape
    scale = float(math.hypot(mat[0, 0], mat[1, 0]))
    roll = float(math.degrees(math.atan2(mat[1, 0], mat[0, 0])))
    cx, cy = w / 2, h / 2
    dx = (mat[0, 0] * cx + mat[0, 1] * cy + mat[0, 2] - cx) / w
    dy = (mat[1, 0] * cx + mat[1, 1] * cy + mat[1, 2] - cy) / w
    if scale >= 1 + MOVE_SCALE:
        kind = "push"
    elif scale <= 1 - MOVE_SCALE:
        kind = "pull"
    elif abs(dx) >= MOVE_SHIFT and abs(dx) >= abs(dy):
        kind = "pan"
    elif abs(dy) >= MOVE_SHIFT:
        kind = "tilt"
    elif abs(roll) >= MOVE_ROLL:
        kind = "roll"
    else:
        kind = "static"
    return {"move": kind, "scale": round(scale, 3), "dx": round(float(dx), 3), "dy": round(float(dy), 3),
            "roll": round(roll, 2), "inliers": round(float(inliers.mean()), 2)}


def text_boxes(bgr: np.ndarray) -> list[dict]:
    """Rough text-like regions: rows of high-contrast strokes, wider than tall. Captions, titles and labels
    show up; so can busy patterns, which is why only positions and shares are reported, never words."""
    g = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    h, w = g.shape
    grad = cv2.morphologyEx(g, cv2.MORPH_GRADIENT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    _, bw = cv2.threshold(grad, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)
    if float(bw.mean()) > 255 * 0.35:  # mostly edges: texture, not text
        return []
    closed = cv2.morphologyEx(bw, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (max(3, w // 40), 1)))
    contours, _ = cv2.findContours(closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    out = []
    for c in contours:
        x, y, bw_, bh = cv2.boundingRect(c)
        if not (0.012 * h <= bh <= 0.07 * h and bw_ >= 0.12 * w and bw_ >= 3 * bh):
            continue
        fill = float(bw[y:y + bh, x:x + bw_].mean()) / 255
        if not 0.15 <= fill <= 0.75:
            continue
        out.append({"cx": round((x + bw_ / 2) / w, 3), "cy": round((y + bh / 2) / h, 3),
                    "w": round(bw_ / w, 3), "h": round(bh / h, 3)})
    return out


def spoken_lines(words: list[dict], start: float, gap_s: float = 0.35) -> list[dict]:
    """Group words into lines: a new line after a pause of gap_s or a sentence end."""
    tokens = [w for w in words if not w.get("segment")]
    if not tokens:
        return [{"start": w["start"] - start, "end": w["end"] - start, "n": len(w["text"].split())} for w in words]
    lines: list[dict] = []
    for w in tokens:
        t0, t1 = w["start"] - start, w["end"] - start
        if lines and t0 - lines[-1]["end"] < gap_s and not re.search(r"[.?!]$", lines[-1]["last"]):
            lines[-1].update(end=t1, n=lines[-1]["n"] + 1, last=w["text"])
        else:
            lines.append({"start": t0, "end": t1, "n": 1, "last": w["text"]})
    return [{k: v for k, v in ln.items() if k != "last"} for ln in lines]


def sound_onsets(samples: np.ndarray, rate: int) -> np.ndarray:
    """Times of sharp sound attacks (spectral flux peaks): hits, pops, whooshes and the starts of words."""
    hop, win = 110, 1024
    frames = 1 + (samples.size - win) // hop
    if frames < 32:
        return np.zeros(0)
    window = np.hanning(win).astype(np.float32)
    flux_parts, prev = [], None
    for first in range(0, frames, 4096):
        idx = np.arange(win)[None, :] + hop * np.arange(first, min(frames, first + 4096))[:, None]
        spec = np.log1p(np.abs(np.fft.rfft(samples[idx] * window, axis=1)) * 100.0)
        if prev is not None:
            spec = np.vstack([prev, spec])
        flux_parts.append(np.maximum(0.0, np.diff(spec, axis=0)).sum(axis=1))
        prev = spec[-1:]
    flux = np.concatenate(flux_parts)
    med = float(np.median(flux))
    mad = float(np.median(np.abs(flux - med))) + 1e-9
    thresh = med + 6.0 * mad
    step = hop / rate
    peaks, last = [], -1.0
    for k in range(1, flux.size - 1):
        if flux[k] > thresh and flux[k] >= flux[k - 1] and flux[k] >= flux[k + 1]:
            t = (k + 1) * step
            if t - last >= 0.1:
                peaks.append(t)
                last = t
    return np.array(peaks)


# ======================================================================================================
# rough beat estimate: is there a steady pulse, and do cuts land on it?


def beat_grid(samples: np.ndarray, rate: int, duration: float) -> dict | None:
    if samples.size < rate * 4:
        return None
    hop, win = 256, 1024
    frames = 1 + (samples.size - win) // hop
    if frames < 64:
        return None
    window = np.hanning(win).astype(np.float32)
    flux_parts, prev = [], None
    for first in range(0, frames, 4096):  # in chunks: a 10-minute file stays small in memory
        idx = np.arange(win)[None, :] + hop * np.arange(first, min(frames, first + 4096))[:, None]
        spec = np.log1p(np.abs(np.fft.rfft(samples[idx] * window, axis=1)) * 100.0)
        if prev is not None:
            spec = np.vstack([prev, spec])
        flux_parts.append(np.maximum(0.0, np.diff(spec, axis=0)).sum(axis=1))
        prev = spec[-1:]
    flux = np.concatenate(flux_parts)
    flux = flux - np.convolve(flux, np.ones(16) / 16, mode="same")
    flux = np.maximum(flux, 0.0)
    if not flux.any():
        return None
    env = (flux - flux.mean()) / (flux.std() + 1e-9)
    step = hop / rate
    lags = np.arange(int(60 / 140 / step), int(60 / 70 / step) + 1)  # 70-140 BPM: faster music folds to half time
    ac0 = float(np.dot(env, env))
    ac = np.array([float(np.dot(env[:-lag], env[lag:])) / ac0 for lag in lags])
    best = int(np.argmax(ac))
    period = lags[best] * step
    strength = float(ac[best])
    lag = lags[best]
    phases = [float(env[p::lag].mean()) for p in range(lag)]
    phase = (int(np.argmax(phases)) + 1) * step + win / 2 / rate  # flux k is the change into frame k+1, timed at its centre
    beats = np.arange(phase, duration, period)
    return {"bpm": round(60.0 / period, 1), "period_s": round(period, 3), "strength": round(strength, 3),
            "steady": strength >= 0.10, "beats": beats}


def _lab_pixels(images: list, per_image: int = 600) -> np.ndarray:
    rng = np.random.default_rng(7)
    pixels = []
    for img in images:
        small = cv2.resize(img, (64, int(64 * img.shape[0] / img.shape[1])), interpolation=cv2.INTER_AREA)
        lab = cv2.cvtColor(small, cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
        pixels.append(lab[rng.choice(len(lab), min(len(lab), per_image), replace=False)])
    return np.concatenate(pixels) if pixels else np.zeros((0, 3), np.float32)


def dominant_colours(images: list, k: int = 6, min_share: float = 0.03, data: np.ndarray | None = None,
                     total: int | None = None) -> list[dict]:
    """The main colours across the shots (k-means in Lab), merged when they look alike."""
    data = _lab_pixels(images) if data is None else data
    if len(data) < k:
        return []
    k = min(k, len(data))
    criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5)
    _, labels, centers = cv2.kmeans(data, k, None, criteria, 3, cv2.KMEANS_PP_CENTERS)
    counts = np.bincount(labels.ravel(), minlength=k).astype(float)
    groups: list[list] = []
    for i in np.argsort(-counts):
        for g in groups:
            if np.linalg.norm(g[0] - centers[i]) < 12:  # about a just-noticeable difference, a little wider
                g[1] += counts[i]
                break
        else:
            groups.append([centers[i].copy(), counts[i]])
    out = []
    for center, count in groups:
        bgr = cv2.cvtColor(np.uint8([[np.clip(center, 0, 255)]]), cv2.COLOR_LAB2BGR)[0, 0]
        share = count / (total or counts.sum())
        if share >= min_share:
            out.append({"hex": "#{:02x}{:02x}{:02x}".format(int(bgr[2]), int(bgr[1]), int(bgr[0])), "share": round(share, 3)})
    return out


# ======================================================================================================
# contact sheets


def _label(img: np.ndarray, text: str, y: int | None = None) -> None:
    font, scale, thick = cv2.FONT_HERSHEY_SIMPLEX, 0.42, 1
    (tw, th), _ = cv2.getTextSize(text, font, scale, thick)
    y = img.shape[0] - 6 if y is None else y
    cv2.rectangle(img, (2, y - th - 5), (min(img.shape[1] - 2, tw + 8), y + 3), (0, 0, 0), -1)
    cv2.putText(img, text, (5, y - 1), font, scale, (255, 255, 255), thick, cv2.LINE_AA)


def tile(images: list[np.ndarray], labels: list[str], columns: int, cell_w: int) -> np.ndarray:
    cells = []
    for img, text in zip(images, labels):
        h = int(round(img.shape[0] * cell_w / img.shape[1]))
        cell = cv2.resize(img, (cell_w, h), interpolation=cv2.INTER_AREA).copy()
        _label(cell, text)
        cells.append(cell)
    if not cells:
        return np.zeros((10, 10, 3), np.uint8)
    cell_h = max(c.shape[0] for c in cells)
    rows = math.ceil(len(cells) / columns)
    sheet = np.full((rows * (cell_h + 4) + 4, columns * (cell_w + 4) + 4, 3), 32, np.uint8)
    for k, cell in enumerate(cells):
        r, c = divmod(k, columns)
        y, x = 4 + r * (cell_h + 4), 4 + c * (cell_w + 4)
        sheet[y:y + cell.shape[0], x:x + cell.shape[1]] = cell
    return sheet


def write_sheets(out: Path, stem: str, images: list, labels: list, vertical: bool, per_sheet: int) -> list[str]:
    columns = 6 if vertical else 4
    cell_w = 200 if vertical else 300
    names = []
    for k in range(0, len(images), per_sheet):
        name = f"{stem}-{k // per_sheet + 1:02d}.jpg"
        cv2.imwrite(str(out / name), tile(images[k:k + per_sheet], labels[k:k + per_sheet], columns, cell_w),
                    [cv2.IMWRITE_JPEG_QUALITY, 85])
        names.append(name)
    return names


# ======================================================================================================
# measure


def _pct(values: list[float], q: float) -> float | None:
    return round(float(np.percentile(values, q)), 3) if values else None


def _wmedian(pairs: list[tuple[float, float]]) -> float | None:
    pairs = sorted((v, w) for v, w in pairs if v is not None and w > 0)
    if not pairs:
        return None
    total, acc = sum(w for _, w in pairs), 0.0
    for v, w in pairs:
        acc += w
        if acc >= total / 2:
            return v
    return pairs[-1][0]


def measure(args) -> int:
    need_media_libs()
    if not hasattr(cv2, "CascadeClassifier"):
        sys.exit("Face measurement needs OpenCV 4.x. Install capture-style/requirements.txt in your editing environment.")
    video = Path(args.video).expanduser().resolve()
    out = Path(args.out).expanduser().resolve()
    if out.suffix.lower() == ".json":  # --out is a folder; meas.json means the folder meas/
        out = out.with_suffix("")
        print(f"--out is a folder: writing to {out}/", file=sys.stderr)
    out.mkdir(parents=True, exist_ok=True)
    info = probe(video)
    start = max(0.0, args.start or 0.0)
    span = info["duration"] - start if info["duration"] else None
    if args.duration:
        span = min(args.duration, span) if span else args.duration
    if span and span > args.max_seconds and not args.duration:
        print(f"Long video: measuring the first {args.max_seconds:.0f} s (use --start/--duration for another part).",
              file=sys.stderr)
        span = args.max_seconds
    fps = info["fps"]
    vertical = info["height"] > info["width"]

    # pass 1: tiny frames for cut detection
    track = build_track(read_frames(video, info, THUMB_W, start, span))
    n = len(track["luma"])
    if n < 2:
        sys.exit(f"Could not decode frames from {video}")
    length = n / fps
    shots = detect_shots(track, fps)
    cut_check = None
    if getattr(args, "cuts", None):
        # the edit's own cut list: exact, and it does not depend on the grade or on what covers the picture
        given = load_cuts(Path(args.cuts).expanduser())
        seen_frames = [s["start_frame"] for s in shots[1:]]
        visible = [c for c in given if not c["hidden"]]
        in_span = [c for c in visible if 0 < (c["t"] - start) * fps < n]
        found = sum(1 for c in in_span if any(abs((c["t"] - start) * fps - f) <= 2 for f in seen_frames))
        cut_check = {"source": "cut list", "given": len(given), "hidden": sum(1 for c in given if c["hidden"]),
                     "picture_found": len(seen_frames),
                     "picture_found_share": round(found / len(in_span), 3) if in_span else None}
        shots = shots_from_cuts(visible, start, fps, n)
    del track["thumbs"]

    # pass 2: larger frames at the points we look at: 3 per shot, both sides of every cut, the first 3 s
    hook_frames = [int(round(t * fps)) for t in np.arange(0, min(3.0, length), 0.25)]
    want: dict[int, None] = {}
    for s in shots:
        a, b = s["start_frame"], s["end_frame"]
        s["samples"] = sorted({min(b - 1, a + int((b - a) * q)) for q in (0.2, 0.5, 0.8)})
        for f in s["samples"]:
            want[f] = None
        if a > 0:
            want[a - 1] = None
            want[a] = None
    for f in hook_frames:
        want[min(n - 1, f)] = None
    order = sorted(want)
    width = 360 if vertical else 480
    frames = {}
    for f, img in zip(order, read_frames(video, info, width, start, span, select=order)):
        frames[f] = img.copy()

    # per-shot faces, framing, background layout and grade
    for s in shots:
        a, b = s["start_frame"], s["end_frame"]
        s["start"], s["end"] = round(a / fps, 3), round(b / fps, 3)
        s["duration"] = round((b - a) / fps, 3)
        found = [faces(frames[f]) if f in frames else [] for f in s["samples"]]
        heights = [fs[0][3] for fs in found if fs]
        s["face_share"] = round(len(heights) / max(1, len(found)), 3)
        s["speaker"] = len(heights) >= 2 or (len(found) == 1 and len(heights) == 1)
        if heights:
            first = next(fs[0] for fs in found if fs)
            s["face_h"] = round(float(np.median(heights)), 3)
            s["face_cx"] = round(float(np.median([fs[0][0] + fs[0][2] / 2 for fs in found if fs])), 3)
            s["face_top"] = round(float(np.median([fs[0][1] for fs in found if fs])), 3)
            s["shot_size"] = shot_size(s["face_h"])
            if len(heights) >= 2 and found[0] and found[-1]:
                ratio = found[-1][0][3] / max(1e-6, found[0][0][3])
                s["zoom"] = "push" if ratio >= ZOOM_IN_SHOT else "pull" if ratio <= 1 / ZOOM_IN_SHOT else None
        else:
            first = None
        mid = s["samples"][len(s["samples"]) // 2]
        if mid in frames:
            s["bg_signature"] = bg_signature(frames[mid], first)
        grades = [frame_grade(frames[f]) for f in s["samples"] if f in frames]
        if grades:
            s["grade"] = {k: round(float(np.median([g[k] for g in grades])), 3) for k in GRADE_KEYS}
            s["graphics"] = bool(np.median([g["flat"] for g in grades]) >= GRAPHICS_FLAT) and not s["speaker"]
        # camera move over the middle 60% of the shot, and text-like regions in its middle frame
        if s["duration"] >= 0.6 and s["samples"][0] in frames and s["samples"][-1] in frames:
            move = camera_move(frames[s["samples"][0]], frames[s["samples"][-1]])
            if move:
                s["camera"] = move
        if mid in frames:
            boxes = text_boxes(frames[mid])
            if boxes:
                s["text"] = boxes

    durations = [s["duration"] for s in shots]
    cut_times = [s["start"] for s in shots[1:]]
    kinds: dict[str, int] = {}
    for s in shots[1:]:
        kinds[s["transition_in"]] = kinds.get(s["transition_in"], 0) + 1
    pace = {"shots": len(shots), "cuts": len(cut_times), "cuts_per_min": round(len(cut_times) / (length / 60), 2),
            "avg_shot_s": round(length / max(1, len(shots)), 3), "median_shot_s": _pct(durations, 50),
            "p10_shot_s": _pct(durations, 10), "p90_shot_s": _pct(durations, 90), "longest_shot_s": max(durations),
            "first_cut_s": cut_times[0] if cut_times else None,
            "cuts_first_3s": sum(1 for t in cut_times if t < 3.0), "transitions": kinds,
            "cut_source": "cut list" if cut_check else "picture"} | ({"cut_check": cut_check} if cut_check else {})

    # speaker shots: camera set-ups, jump cuts, punch-ins
    speaker = [s for s in shots if s.get("speaker")]
    speaker_s = sum(s["duration"] for s in speaker)
    centers: list[list[float]] = []
    position: dict[int, int] = {}
    for s in speaker:
        sig = s.get("bg_signature") or []
        d = [(_dist(sig, c), k) for k, c in enumerate(centers)]
        best = min(d) if d else (1e9, -1)
        if best[0] > SAME_POSITION:
            centers.append(sig)
            position[s["index"]] = len(centers) - 1
        else:
            position[s["index"]] = best[1]
    share: dict[int, float] = {}
    for s in speaker:
        share[position[s["index"]]] = share.get(position[s["index"]], 0.0) + s["duration"]
    setups = sum(1 for v in share.values() if speaker_s and v / speaker_s >= POSITION_MIN_SHARE)

    words = load_words(Path(args.words).expanduser()) if args.words else []
    voice: list[tuple[float, float]] = []
    voice_source = None
    if words:
        tokens = [w for w in words if not w.get("segment")]
        segs = [(w["start"] - start, w["end"] - start) for w in words]
        if tokens:  # words: a pause is a gap of 0.15 s or more between words
            merged: list[list[float]] = []
            for a, b in segs:
                if merged and a - merged[-1][1] < 0.15:
                    merged[-1][1] = max(merged[-1][1], b)
                else:
                    merged.append([a, b])
            voice = [(a, b) for a, b in merged]
            voice_source = "words"
        else:
            voice, voice_source = segs, "subtitles"
    audio = {"present": info["audio"]}
    samples, rate = np.zeros(0, np.float32), 11025
    db, hop_s, threshold = np.zeros(0), 0.01, None
    if info["audio"]:
        audio.update(loudness(video, start, span))
        samples = read_audio(video, start, span, rate)
        db = level_db(samples, rate, hop_s)
        if db.size and float(np.percentile(db, 90)) > -60:
            # quiet = 20 dB under the loud end of the track (speech, or speech over music)
            threshold = float(np.percentile(db, 90)) - 20.0
        if not voice and threshold is not None:
            t, voice = 0.0, []
            for a, b in quiet_runs(db, threshold, hop_s, 0.12):
                if a > t + 0.05:
                    voice.append((t, a))
                t = b
            if t < length - 0.05:
                voice.append((t, length))
            voice_source = "audio level (rough under music)"

    def between_words(t: float) -> bool | None:
        """Does the cut land between words? From word times when given, else from a dip in the audio level."""
        if voice_source == "words":
            return not any(w["start"] - start + 0.04 < t < w["end"] - start - 0.04 for w in words if not w.get("segment"))
        if threshold is None or not db.size:
            return None
        k = int(round(t / hop_s))
        near = db[max(0, k - 5):k + 6]
        around = db[max(0, k - 40):k + 41]
        if not near.size or not around.size:
            return None
        return bool(float(near.min()) < threshold or float(near.min()) < float(np.median(around)) - 12.0)

    joins = jump = punch = 0
    gaps = [g for g in (between_words(t) for t in cut_times) if g is not None]
    for prev, cur in zip(shots, shots[1:]):
        if not (prev.get("speaker") and cur.get("speaker")):
            continue
        joins += 1
        if position.get(prev["index"]) != position.get(cur["index"]):
            continue
        s0, s1 = prev.get("face_h"), cur.get("face_h")
        if s0 and s1 and max(s0, s1) / min(s0, s1) >= PUNCH_RATIO:
            punch += 1
        else:
            jump += 1
    pauses = [nxt[0] - cur[1] for cur, nxt in zip(voice, voice[1:])]
    pauses = [round(p, 3) for p in pauses if p > 0]
    zooms = [s.get("zoom") for s in speaker if s.get("zoom")]
    editing = {"speaker_share": round(speaker_s / length, 3), "speaker_shots": len(speaker), "setups": setups,
               "setup_shares": sorted((round(v / speaker_s, 3) for v in share.values()), reverse=True)[:5] if speaker_s else [],
               "speaker_joins": joins, "jump_cuts": jump, "punch_ins": punch,
               "jump_share": round(jump / joins, 3) if joins else None,
               "punch_in_share": round(punch / joins, 3) if joins else None,
               "push_share": round(zooms.count("push") / len(speaker), 3) if speaker else None,
               "pull_share": round(zooms.count("pull") / len(speaker), 3) if speaker else None,
               "cuts_between_words": round(sum(gaps) / len(gaps), 3) if gaps and voice_source else None,
               "voice_source": voice_source}
    if voice:
        spoken = sum(min(b, length) - max(a, 0.0) for a, b in voice if b > 0 and a < length)
        audio.update({"speech_share": round(spoken / length, 3),
                      "pauses_per_min": round(sum(1 for p in pauses if p >= 0.3) / (length / 60), 2),
                      "median_pause_s": _pct(pauses, 50), "longest_pause_s": max(pauses) if pauses else None,
                      "voice_source": voice_source})
    if words and voice_source == "words":
        tokens = [w for w in words if start <= w["start"] < start + length]
        audio["words_per_min"] = round(len(tokens) / (length / 60), 1)
    if samples.size:
        grid = beat_grid(samples, rate, length)
        if grid:
            beats = grid.pop("beats")
            tol = 0.07
            hits = sum(1 for t in cut_times if beats.size and float(np.min(np.abs(beats - t))) <= tol)
            chance = min(1.0, 2 * tol / grid["period_s"])
            grid["cuts_on_beat"] = round(hits / len(cut_times), 3) if cut_times else None
            grid["chance"] = round(chance, 3)
            grid["cuts_follow_beat"] = bool(grid["steady"] and len(cut_times) >= 4 and grid["cuts_on_beat"] is not None
                                            and grid["cuts_on_beat"] >= max(0.5, 2 * chance))
            audio["beat"] = grid

    # spoken lines: how a dialogue or monologue is broken up, and whether cuts land on a new line
    word_tokens = [w for w in words if not w.get("segment")] if voice_source == "words" else []
    if word_tokens:
        lines = [ln for ln in spoken_lines(word_tokens, start) if 0 <= ln["start"] < length]
        line_starts = [ln["start"] for ln in lines]
        audio["lines_per_min"] = round(len(lines) / (length / 60), 2)
        audio["median_line_s"] = _pct([ln["end"] - ln["start"] for ln in lines], 50)
        audio["median_line_words"] = _pct([float(ln["n"]) for ln in lines], 50)
        if cut_times and len(line_starts) > 1:
            on = sum(1 for t in cut_times if any(-0.4 <= t - ls <= 0.2 for ls in line_starts[1:]))
            editing["cut_on_line_share"] = round(on / len(cut_times), 3)
            new_lines = [ls for ls in line_starts[1:]]
            cut_lines = sum(1 for ls in new_lines if any(-0.4 <= t - ls <= 0.2 for t in cut_times))
            editing["lines_with_cut_share"] = round(cut_lines / len(new_lines), 3)
        for s in shots:
            s["words"] = " ".join(w["text"] for w in word_tokens
                                  if s["start"] <= w["start"] - start < s["end"]).strip()

    # sound hits: sharp attacks that are not the start of a spoken word (pops, whooshes, risers' ends, clicks)
    if samples.size:
        onsets = sound_onsets(samples, rate)
        if voice_source == "words":
            speech_iv = [(w["start"] - start - 0.06, w["end"] - start) for w in word_tokens]
        else:
            speech_iv = [(a - 0.06, b) for a, b in voice]
        hits = [t for t in onsets if not any(a <= t <= b for a, b in speech_iv)] if speech_iv else list(onsets)
        audio["onsets_per_min"] = round(len(onsets) / (length / 60), 2)
        audio["hits_per_min"] = round(len(hits) / (length / 60), 2) if speech_iv else None
        if cut_times and speech_iv:
            harr = np.array(hits)
            audio["cut_hit_share"] = round(sum(1 for t in cut_times if harr.size and float(np.min(np.abs(harr - t))) <= 0.12)
                                           / len(cut_times), 3)
        audio["hit_times"] = [round(float(t), 2) for t in hits][:200]
        # the music bed: level in pauses of 0.3 s or more, against level while speaking. Word times are loose (a
        # word's tail or a breath often sits at the edge of a "pause"), so 0.1 s is left out on each side. Level alone
        # can't tell a bed from room tone: a loud room or heavy compression reads like a bed too
        if db.size and voice:
            def level_in(spans):
                vals = [db[int(a / hop_s):int(b / hop_s)] for a, b in spans if b - a > 0]
                vals = [v for v in vals if v.size]
                return float(np.median(np.concatenate(vals))) if vals else None
            gaps_iv = [(cur[1] + 0.1, nxt[0] - 0.1) for cur, nxt in zip(voice, voice[1:]) if nxt[0] - cur[1] >= 0.3]
            in_speech, in_gaps = level_in(voice), level_in(gaps_iv)
            if in_speech is not None and in_gaps is not None:
                audio["bed_db"] = round(in_gaps - in_speech, 1)  # about -15 or more: a bed under the voice; -40: silence
            # how loud the hits are: each hit's peak level (first 120 ms) against the voice's median level. The
            # count above only sees hits that stand out of the mix, so this says how loud to mix them, not just how many
            if in_speech is not None and hits:
                peaks = [float(db[int(t / hop_s):int(t / hop_s) + 12].max()) for t in hits if db[int(t / hop_s):int(t / hop_s) + 12].size]
                if peaks:
                    audio["hit_db"] = round(float(np.median(peaks)) - in_speech, 1)
                    audio["hit_db_loud"] = round(float(np.percentile(peaks, 90)) - in_speech, 1)

    # camera moves inside shots
    moving = [s for s in shots if s.get("camera")]
    move_s: dict[str, float] = {}
    for s in moving:
        move_s[s["camera"]["move"]] = move_s.get(s["camera"]["move"], 0.0) + s["duration"]
    read_s = sum(s["duration"] for s in moving)
    camera_moves = {"read_share": round(read_s / length, 3),
                    "moves": {k: round(v / read_s, 3) for k, v in sorted(move_s.items(), key=lambda kv: -kv[1])} if read_s else {},
                    "moving_share": round(sum(v for k, v in move_s.items() if k != "static") / read_s, 3) if read_s else None,
                    "median_push_scale": _pct([s["camera"]["scale"] for s in moving if s["camera"]["move"] == "push"], 50)}

    # text on screen: where it sits and how much of the video carries it
    with_text = [s for s in shots if s.get("text")]
    text_s = sum(s["duration"] for s in with_text)
    main_box = {s["index"]: max(s["text"], key=lambda b: b["w"]) for s in with_text}
    text = {"share": round(text_s / length, 3),
            "y": _wmedian([(main_box[s["index"]]["cy"], s["duration"]) for s in with_text]),
            "h": _wmedian([(main_box[s["index"]]["h"], s["duration"]) for s in with_text]),
            "w": _wmedian([(main_box[s["index"]]["w"], s["duration"]) for s in with_text]),
            "boxes_per_shot": _pct([float(len(s["text"])) for s in with_text], 50)}

    # what kind of picture this is: faces and camera grade only mean something on camera footage
    graphics_share = sum(s["duration"] for s in shots if s.get("graphics")) / length
    kind = args.kind
    kind_guessed = kind == "auto"
    if kind_guessed:
        if graphics_share >= 0.5:  # flat colour: screens and cards, but cartoons too
            kind = "screen or animated"
        elif editing["speaker_share"] >= 0.3:
            kind = "camera"
        else:
            kind = "unknown"
    face_reliable = kind == "camera"

    # framing and grade, weighted by shot length: the speaker's shots when the speaker carries the video,
    # else camera footage; a video that is mostly screens and graphics has a palette, not a grade
    camera = [s for s in shots if not s.get("graphics")]
    graphics_s = sum(s["duration"] for s in shots if s.get("graphics"))
    main = speaker if speaker_s >= 0.3 * length else camera if sum(s["duration"] for s in camera) >= 0.3 * length else []
    if not face_reliable:  # animation, renders, screens: describe the whole picture, there is no camera grade
        main = shots
    framing = {"subject": "face" if speaker else "no face found",
               "face_h": _wmedian([(s.get("face_h"), s["duration"]) for s in speaker]),
               "face_cx": _wmedian([(s.get("face_cx"), s["duration"]) for s in speaker]),
               "face_top": _wmedian([(s.get("face_top"), s["duration"]) for s in speaker])}
    sizes: dict[str, float] = {}
    for s in speaker:
        if s.get("shot_size"):
            sizes[s["shot_size"]] = sizes.get(s["shot_size"], 0.0) + s["duration"]
    framing["shot_sizes"] = {k: round(v / speaker_s, 3) for k, v in sorted(sizes.items(), key=lambda kv: -kv[1])} if speaker_s else {}
    framing["shot_size"] = shot_size(framing["face_h"])
    grade = {k: _wmedian([(s.get("grade", {}).get(k), s["duration"]) for s in main]) for k in GRADE_KEYS}
    grade = {k: round(v, 3) for k, v in grade.items() if v is not None}
    grade_desc = grade_words(grade) if len(grade) == len(GRADE_KEYS) and face_reliable else {}
    mids = [frames[s["samples"][len(s["samples"]) // 2]] for s in shots if s["samples"][len(s["samples"]) // 2] in frames]
    palette = dominant_colours(mids)
    # accents: the saturated colours, however little of the frame they cover (a brand colour on a button)
    lab = _lab_pixels(mids)
    vivid = lab[np.hypot(lab[:, 1] - 128.0, lab[:, 2] - 128.0) > 25] if len(lab) else lab
    accents = dominant_colours([], k=3, min_share=0.002, data=vivid, total=len(lab)) if len(vivid) >= 30 else []

    # sheets to look at
    shot_imgs, shot_labels = [], []
    for s in shots:
        mid = s["samples"][len(s["samples"]) // 2]
        if mid in frames:
            shot_imgs.append(frames[mid])
            tag = SIZE_ABBR.get(s.get("shot_size"), "") if s.get("speaker") else "no face"
            shot_labels.append(f"#{s['index']} {s['start']:.1f}+{s['duration']:.1f}s {tag}".strip())
    cut_imgs, cut_labels = [], []
    for s in shots[1:]:
        a = s["start_frame"]
        if a - 1 in frames and a in frames:
            cut_imgs += [frames[a - 1], frames[a]]
            cut_labels += [f"#{s['index'] - 1} end", f"#{s['index']} {s['start']:.2f}s {s['transition_in']}"]
    hook_imgs = [frames[min(n - 1, f)] for f in hook_frames if min(n - 1, f) in frames]
    hook_labels = [f"{f / fps:.2f}s" for f in hook_frames if min(n - 1, f) in frames]
    sheets = {"shots": write_sheets(out, "shots", shot_imgs, shot_labels, vertical, 24),
              "cuts": write_sheets(out, "cuts", cut_imgs, cut_labels, vertical, 24),
              "hook": write_sheets(out, "hook", hook_imgs, hook_labels, vertical, 12)}

    for s in shots:
        s.pop("bg_signature", None)
        s.pop("samples", None)
    result = {"format_version": FORMAT_VERSION, "tool": "capture-style measure_style.py",
              "source": {"file": video.name, "start": start, "length_s": round(length, 3)},
              "technical": {k: info[k] for k in ("width", "height", "fps", "duration", "audio", "video_codec")}
              | {"aspect": "9:16" if vertical and abs(info["width"] / info["height"] - 9 / 16) < 0.02
                 else "16:9" if abs(info["width"] / info["height"] - 16 / 9) < 0.02
                 else f"{info['width']}:{info['height']}"},
              "kind": kind, "kind_guessed": kind_guessed, "face_reliable": face_reliable,
              "pace": pace, "editing": editing, "framing": framing, "camera": camera_moves, "text": text,
              "grade": grade | ({"words": grade_desc} if grade_desc else {}) | {"graphics_share": round(graphics_s / length, 3)},
              "palette": palette, "accents": accents, "audio": audio,
              "sheets": sheets, "shots": shots, "lines": []}
    result["lines"] = summary_lines(result)
    (out / "measure.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    (out / "summary.md").write_text(summary_markdown(result), encoding="utf-8")
    (out / "beats.md").write_text(beats_markdown(result), encoding="utf-8")
    print("\n".join(result["lines"]))
    print(f"\nWrote {out / 'measure.json'}, summary.md, beats.md and {sum(len(v) for v in sheets.values())} sheets to look at.")
    return 0


def summary_lines(r: dict) -> list[str]:
    p, e, f, g, a = r["pace"], r["editing"], r["framing"], r["grade"], r["audio"]
    kind = r.get("kind", "camera")
    reliable = r.get("face_reliable", True)
    lines = [f"Format: {r['technical']['width']}x{r['technical']['height']} ({r['technical']['aspect']}), "
             f"{r['technical']['fps']} fps, measured {r['source']['length_s']:.1f} s. Picture: {kind}"
             + (" (guessed: set it with --kind)" if r.get("kind_guessed") else "")
             + ("" if reliable else " (face, shot-size and grade rows are not reliable here: read the sheets)") + "."]
    t = ", ".join(f"{v} {k}" for k, v in sorted(p["transitions"].items(), key=lambda kv: -kv[1])) or "none"
    lines.append(f"Pace: {p['cuts_per_min']} cuts per minute; shots median {p['median_shot_s']} s "
                 f"(10-90%: {p['p10_shot_s']}-{p['p90_shot_s']} s, longest {p['longest_shot_s']} s); "
                 f"first cut at {p['first_cut_s']} s, {p['cuts_first_3s']} cut(s) in the first 3 s. Joins: {t}.")
    if p.get("cut_check"):
        c = p["cut_check"]
        seen = f"; the picture alone found {c['picture_found_share']:.0%} of them" if c.get("picture_found_share") is not None else ""
        lines.append(f"Cuts come from the edit's cut list: {c['given']} cut(s), {c['hidden']} hidden under a card or blur "
                     f"and left out{seen}.")
    if e["speaker_shots"] and reliable:
        line = (f"Speaker: a face is on screen {e['speaker_share']:.0%} of the time, {f['shot_size']} "
                f"(face {f['face_h']} of frame height, centre x {f['face_cx']}); {e['setups']} camera set-up(s); "
                f"{e['jump_cuts']} jump cut(s) and {e['punch_ins']} punch-in(s) in {e['speaker_joins']} speaker-to-speaker cut(s)")
        if e["push_share"]:
            line += f"; {e['push_share']:.0%} of speaker shots push in slowly"
        lines.append(line + ".")
    elif reliable:
        lines.append("Speaker: no face found; the video is footage, screens or graphics.")
    if e["cuts_between_words"] is not None:
        lines.append(f"Cuts between words (not mid-word): {e['cuts_between_words']:.0%}, from {e['voice_source']}.")
    if a.get("lines_per_min") is not None:
        line = (f"Spoken lines: {a['lines_per_min']} a minute, median {a['median_line_s']} s and "
                f"{a['median_line_words']:.0f} words")
        if e.get("cut_on_line_share") is not None:
            line += (f"; {e['cut_on_line_share']:.0%} of cuts land on a new line and "
                     f"{e['lines_with_cut_share']:.0%} of new lines get a cut")
        lines.append(line + ".")
    cam = r.get("camera") or {}
    if cam.get("moves"):
        lines.append("Camera inside shots (read on " + f"{cam['read_share']:.0%} of the video): "
                     + ", ".join(f"{k} {v:.0%}" for k, v in cam["moves"].items())
                     + (f"; pushes scale about {cam['median_push_scale']}x over a shot" if cam.get("median_push_scale") else "")
                     + ".")
    tx = r.get("text") or {}
    if tx.get("share"):
        lines.append(f"Text-like regions on {tx['share']:.0%} of the time; the main one sits {tx['y']:.0%} down the frame, "
                     f"about {tx['w']:.0%} wide and {tx['h']:.1%} tall (check on the sheets: busy sets can read as text).")
    if g.get("words") and reliable:
        w = g["words"]
        lines.append(f"Grade of the camera footage: {w['look']}; {w['saturation']}, {w['contrast']}, {w['black']}, {w['tone']} overall.")
    if not reliable and g.get("mean_l") is not None:
        lines.append(f"Picture: brightness {g['mean_l']:.0f} L*, saturation {g['sat']}, contrast {g['contrast']}, "
                     f"warmth b* {g['mean_b']} (measures of the picture, not a camera grade).")
    if g.get("graphics_share") and reliable:
        lines.append(f"Screens, cards and drawn graphics: {g['graphics_share']:.0%} of the time.")
    if r.get("palette"):
        lines.append("Main colours: " + ", ".join(f"{c['hex']} {c['share']:.0%}" for c in r["palette"])
                     + ("; accents " + ", ".join(f"{c['hex']} {c['share']:.1%}" for c in r["accents"]) if r.get("accents") else "")
                     + ".")
    if a.get("present"):
        line = f"Sound: {a.get('lufs')} LUFS integrated, true peak {a.get('true_peak_dbfs')} dBFS"
        if a.get("speech_share") is not None:
            line += (f"; speech {a['speech_share']:.0%} of the time, {a['pauses_per_min']} pauses of 0.3 s+ per minute"
                     + (f", {a['words_per_min']} words per minute" if a.get("words_per_min") else ""))
        if a.get("hits_per_min") is not None:
            line += f"; {a['hits_per_min']} non-speech hits a minute"
            if a.get("hit_db") is not None:
                line += f", peaking {a['hit_db']:+} dB against the voice (loud ones {a['hit_db_loud']:+} dB)"
            if a.get("cut_hit_share") is not None:
                line += f", {a['cut_hit_share']:.0%} of cuts have one within 0.12 s"
        if a.get("bed_db") is not None:
            line += (f"; the bed between lines is {a['bed_db']} dB under the voice"
                     + (" (near silence)" if a["bed_db"] <= -30 else
                        " (pauses nearly as loud as the voice: a loud bed, room tone or loose word times; listen)"
                        if a["bed_db"] > -10 else ""))
        beat = a.get("beat")
        if beat:
            line += (f"; steady pulse near {beat['bpm']} BPM" if beat["steady"] else "; no steady beat found")
            if beat["steady"] and beat["cuts_on_beat"] is not None:
                line += f", {beat['cuts_on_beat']:.0%} of cuts on it (chance {beat['chance']:.0%})"
        lines.append(line + ".")
    else:
        lines.append("Sound: no audio stream.")
    return lines


def beats_markdown(r: dict) -> str:
    """One row per shot with the words spoken in it: the reference's beat table. Private: it quotes the source."""
    rows = []
    for s in r["shots"]:
        cam = s.get("camera", {}).get("move", "-")
        ty = (f"{max(s['text'], key=lambda b: b['w'])['cy']:.2f}" if s.get("text") else "-")
        words = (s.get("words") or "").replace("|", "/")
        rows.append(f"| {s['index']} | {s['start']:.2f} | {s['duration']:.2f} | {s['transition_in']} | {cam} | {ty} | {words} |")
    hits = r["audio"].get("hit_times") or []
    return (f"# Beats: {r['source']['file']}\n\nPrivate working notes: this table quotes the reference. Never copy it "
            "into STYLE.md; use it to see the rhythm and to plan a new script against.\n\n"
            "| Shot | Start s | Length s | Joined by | Camera | Text y | Words |\n|---|---|---|---|---|---|---|\n"
            + "\n".join(rows) + "\n\n" + (f"Non-speech hits (s): {', '.join(str(t) for t in hits)}\n" if hits else ""))


def summary_markdown(r: dict) -> str:
    rows = "\n".join(f"| {s['index']} | {s['start']:.2f} | {s['duration']:.2f} | {s['transition_in']} | "
                     f"{s.get('shot_size') or '-'} | {s.get('zoom') or '-'} |" for s in r["shots"])
    sheets = ", ".join(f"`{x}`" for v in r["sheets"].values() for x in v)
    return (f"# Measured: {r['source']['file']}\n\n" + "\n".join(f"- {line}" for line in r["lines"])
            + f"\n\nSheets to look at: {sheets}.\n\nMeasured, not seen: captions, fonts, graphics, stickers, B-roll content "
              "and where sounds land come from looking at the sheets and the video.\n\n"
              "| Shot | Start s | Length s | Joined by | Size | Zoom |\n|---|---|---|---|---|---|\n" + rows + "\n")


# ======================================================================================================
# combine and compare

# metric path, label, absolute floor for the tolerance, relative tolerance
METRICS = [
    ("pace.cuts_per_min", "cuts per minute", 2.0, 0.25),
    ("pace.median_shot_s", "median shot length (s)", 0.3, 0.3),
    ("pace.p90_shot_s", "long shots, 90th percentile (s)", 0.5, 0.35),
    ("pace.first_cut_s", "first cut (s)", 0.4, 0.5),
    ("pace.cuts_first_3s", "cuts in the first 3 s", 1.0, 0.0),
    ("editing.speaker_share", "face on screen (share of time)", 0.1, 0.0),
    ("editing.jump_share", "jump cuts (share of speaker cuts)", 0.15, 0.0),
    ("editing.punch_in_share", "punch-ins (share of speaker cuts)", 0.15, 0.0),
    ("editing.push_share", "slow push-ins (share of speaker shots)", 0.15, 0.0),
    ("editing.cuts_between_words", "cuts between words (share)", 0.15, 0.0),
    ("editing.cut_on_line_share", "cuts on a new spoken line (share)", 0.15, 0.0),
    ("editing.lines_with_cut_share", "new lines that get a cut (share)", 0.15, 0.0),
    ("camera.moving_share", "shots with a camera move (share)", 0.15, 0.0),
    ("text.share", "text on screen (share of time)", 0.15, 0.0),
    ("text.y", "main text height in frame (0 top, 1 bottom)", 0.06, 0.0),
    ("framing.face_h", "face height (share of frame)", 0.03, 0.15),
    ("framing.face_cx", "face centre x (share of width)", 0.06, 0.0),
    ("grade.sat", "saturation", 0.05, 0.0),
    ("grade.contrast", "contrast", 0.03, 0.0),
    ("grade.black", "black level (L*)", 3.0, 0.0),
    ("grade.mean_l", "brightness (L*)", 6.0, 0.0),
    ("grade.mean_b", "warmth (Lab b*)", 3.0, 0.0),
    ("audio.lufs", "loudness (LUFS)", 1.5, 0.0),
    ("audio.pauses_per_min", "pauses of 0.3 s+ per minute", 3.0, 0.3),
    ("audio.words_per_min", "words per minute", 15.0, 0.1),
    ("audio.lines_per_min", "spoken lines per minute", 3.0, 0.2),
    ("audio.median_line_s", "median spoken line (s)", 0.4, 0.25),
    ("audio.hits_per_min", "non-speech sound hits per minute", 4.0, 0.35),
    ("audio.cut_hit_share", "cuts with a sound hit (share)", 0.15, 0.0),
    ("audio.bed_db", "bed between lines vs voice (dB)", 6.0, 0.0),
    ("audio.hit_db", "sound hit peak vs voice (dB)", 3.0, 0.0),
]
# rows that only mean something on camera footage (faces found by a face detector, a camera grade)
FACE_METRICS = {"editing.speaker_share", "editing.jump_share", "editing.punch_in_share", "editing.push_share",
                "framing.face_h", "framing.face_cx"}
SCENE_OUTSIDE = 0.25  # an edit whose shots sit outside the references' shot range for more than this share of time is flagged
GRADE_METRICS = {"grade.sat", "grade.contrast", "grade.black", "grade.mean_l", "grade.mean_b"}
# metrics that tell two looks apart when references are mixed
SPLIT_METRICS = ["pace.cuts_per_min", "pace.median_shot_s", "audio.words_per_min", "grade.mean_l", "grade.sat",
                 "text.y", "audio.lines_per_min"]


def read_measure(name: str) -> dict:
    """A measure from its folder (as measure --out wrote it) or from the measure.json inside."""
    p = Path(name).expanduser()
    if p.is_dir():
        p = p / "measure.json"
    elif not p.exists() and p.suffix.lower() == ".json" and (p.with_suffix("") / "measure.json").exists():
        p = p.with_suffix("") / "measure.json"
    if not p.exists():
        sys.exit(f"No measure at {name}: give the folder measure wrote, or the measure.json in it")
    return json.loads(p.read_text(encoding="utf-8"))


def _get(d: dict, path: str):
    for key in path.split("."):
        if not isinstance(d, dict):
            return None
        d = d.get(key)
    return d if isinstance(d, (int, float)) and not isinstance(d, bool) else None


def _wpct(pairs: list[tuple[float, float]], q: float) -> float | None:
    """Duration-weighted percentile of (value, weight) pairs."""
    pairs = sorted((v, w) for v, w in pairs if v is not None and w > 0)
    if not pairs:
        return None
    total, acc = sum(w for _, w in pairs), 0.0
    for v, w in pairs:
        acc += w
        if acc >= total * q / 100:
            return v
    return pairs[-1][0]


def shot_grades(m: dict, key: str) -> list[tuple[float, float]]:
    return [(s["grade"][key], s.get("duration", 0.0)) for s in m.get("shots", []) if isinstance(s.get("grade"), dict)
            and isinstance(s["grade"].get(key), (int, float))]


def combine(args) -> int:
    measures = []
    for name in args.measures:
        data = read_measure(name)
        if data.get("format_version") != FORMAT_VERSION:
            sys.exit(f"{name} is not a measure.json from this script")
        measures.append(data)
    faces_ok = all(m.get("face_reliable", True) for m in measures)
    kinds = sorted({m.get("kind", "camera") for m in measures})
    targets = {}
    for path, label, floor, rel in METRICS:
        if path in FACE_METRICS and not faces_ok:
            continue
        if path in GRADE_METRICS and not faces_ok:
            label = label + " (of the picture, not a camera grade)"
        values = [v for v in (_get(m, path) for m in measures) if v is not None]
        if not values:
            continue
        mid = float(statistics.median(values))
        spread = (max(values) - min(values)) / 2
        tol = max(floor, rel * abs(mid), spread)
        targets[path] = {"label": label, "target": round(mid, 3), "min": round(min(values), 3), "max": round(max(values), 3),
                         "tolerance": round(tol, 3), "references": len(values)}
    looks = [m["grade"].get("words", {}).get("look") for m in measures if m["grade"].get("words")] if faces_ok else []
    sizes = [m["framing"].get("shot_size") for m in measures if m["framing"].get("shot_size")] if faces_ok else []
    split = two_looks(measures)
    aspects = [m["technical"]["aspect"] for m in measures]
    # light and colour per shot, pooled over every reference: a style has dark and bright scenes, so a whole-video
    # median is a poor target on its own. The 10th-90th percentile of the references' shots is the range an edit's shots sit in
    scene_range = {}
    for path in GRADE_METRICS:
        key = path.split(".", 1)[1]
        pairs = [x for m in measures for x in shot_grades(m, key)]
        if len(pairs) >= 4:
            scene_range[path] = [round(_wpct(pairs, 10), 3), round(_wpct(pairs, 90), 3)]
    style = {"format_version": FORMAT_VERSION, "name": args.name,
             "references": [{"file": m["source"]["file"], "length_s": m["source"]["length_s"],
                             "aspect": m["technical"]["aspect"]} for m in measures],
             "aspect": max(set(aspects), key=aspects.count), "look": max(set(looks), key=looks.count) if looks else None,
             "shot_size": max(set(sizes), key=sizes.count) if sizes else None,
             "transitions": {k: sum(m["pace"]["transitions"].get(k, 0) for m in measures)
                             for k in sorted({k for m in measures for k in m["pace"]["transitions"]})},
             "kinds": kinds, "face_rows": faces_ok, "mixed": split,
             "targets": targets} | ({"scene_range": scene_range} if scene_range else {})
    out = Path(args.out).expanduser()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(style, indent=2) + "\n", encoding="utf-8")
    width = max(len(t["label"]) for t in targets.values()) if targets else 10
    print(f"{len(measures)} reference(s) -> {out}")
    for t in targets.values():
        print(f"  {t['label']:<{width}}  {t['target']:>8}  (refs {t['min']}..{t['max']}, ± {t['tolerance']})")
    if not faces_ok:
        print("Face and shot-size rows left out: not every reference is camera footage (see --kind).")
    if split:
        print("\nWARNING: these references look like two styles, not one. Make a style for each group:")
        for g in split["groups"]:
            print("  - " + ", ".join(g))
        for row in split["apart"]:
            print(f"    {row['label']}: {row['a']} vs {row['b']}")
    return 0


def two_looks(measures: list[dict]) -> dict | None:
    """Do the references split into two groups that differ clearly on two or more key measures?
    Returns the split with the most such measures, else None. Needs three references or more."""
    n = len(measures)
    if n < 3:
        return None
    meta = {path: (label, floor, rel) for path, label, floor, rel in METRICS}
    best = None
    for mask in range(1, 2 ** (n - 1)):
        a = [i for i in range(n) if mask >> i & 1]
        b = [i for i in range(n) if not mask >> i & 1]
        if not a or not b:
            continue
        apart = []
        for path in SPLIT_METRICS:
            va = [v for v in (_get(measures[i], path) for i in a) if v is not None]
            vb = [v for v in (_get(measures[i], path) for i in b) if v is not None]
            if not va or not vb:
                continue
            gap = max(min(vb) - max(va), min(va) - max(vb))
            # apart: no overlap, and the gap is wider than twice the metric's normal tolerance
            scale = max(meta[path][1], meta[path][2] * abs(statistics.median(va + vb)))
            if gap > 2 * scale:
                apart.append({"path": path, "label": meta[path][0],
                              "a": f"{min(va):g}..{max(va):g}", "b": f"{min(vb):g}..{max(vb):g}"})
        # light and colour change with the scene inside one style (day and night sets), so a split also
        # needs a difference in how the video is cut, spoken or laid out
        rhythm = [x for x in apart if not x["path"].startswith("grade.")]
        if len(apart) >= 2 and rhythm and (best is None or len(apart) > len(best["apart"])):
            best = {"groups": [[measures[i]["source"]["file"] for i in a], [measures[i]["source"]["file"] for i in b]],
                    "apart": apart}
    return best


def compare(args) -> int:
    style = json.loads(Path(args.style).expanduser().read_text(encoding="utf-8"))
    edit = read_measure(args.measure)
    rows, inside = [], 0
    # each of the edit's shots against the range of the references' shots, for light and colour
    floors = {path: floor for path, _, floor, _ in METRICS}
    scenes = {}
    for path, (lo, hi) in style.get("scene_range", {}).items():
        pairs = shot_grades(edit, path.split(".", 1)[1])
        total = sum(w for _, w in pairs)
        if not total:
            continue
        low = [(v, w, s) for (v, w), s in zip(pairs, [x for x in edit["shots"] if isinstance(x.get("grade"), dict)
                                                      and isinstance(x["grade"].get(path.split(".", 1)[1]), (int, float))])]
        below = [x for x in low if x[0] < lo - floors[path]]
        above = [x for x in low if x[0] > hi + floors[path]]
        out_b, out_a = sum(x[1] for x in below) / total, sum(x[1] for x in above) / total
        outside = []
        if out_b > SCENE_OUTSIDE:
            outside.append(("below", out_b, [x[2]["start"] for x in sorted(below, key=lambda x: x[0])[:3]]))
        if out_a > SCENE_OUTSIDE:
            outside.append(("above", out_a, [x[2]["start"] for x in sorted(above, key=lambda x: -x[0])[:3]]))
        scenes[path] = {"range": [lo, hi], "below": round(out_b, 3), "above": round(out_a, 3), "outside": outside}
    for path, t in style.get("targets", {}).items():
        value = _get(edit, path)
        if value is None:
            rows.append((t["label"], t["target"], "-", "not measured"))
            continue
        ok = abs(value - t["target"]) <= t["tolerance"] or (t["min"] - 1e-9 <= value <= t["max"] + 1e-9)
        note = ""
        if not ok and path in scenes and not scenes[path]["outside"]:
            ok, note = True, " (each scene in range)"  # a different mix of scenes, each one inside the references' range
        inside += ok
        direction = "" if ok else (" (too high)" if value > t["target"] else " (too low)")
        rows.append((t["label"], t["target"], round(value, 3), ("ok" + note if ok else "off") + direction))
    length = edit["source"]["length_s"]
    width = max((len(r[0]) for r in rows), default=10)
    print(f"Edit {edit['source']['file']} ({length:.1f} s) against style '{style.get('name')}':")
    for label, target, value, verdict in rows:
        print(f"  {label:<{width}}  target {target:>8}  edit {value!s:>8}  {verdict}")
    measured = sum(1 for r in rows if r[2] != "-")
    print(f"{inside} of {measured} measured targets within range.")
    flagged = [(path, sc) for path, sc in scenes.items() if sc["outside"]]
    if scenes:
        print(f"Light and colour per shot, against the references' shot range (10th-90th percentile): "
              + ("every scene inside." if not flagged else f"{len(flagged)} measure(s) with scenes outside:"))
        for path, sc in flagged:
            label = style["targets"].get(path, {}).get("label", path).split(" (")[0]
            for side, share, at in sc["outside"]:
                print(f"  {label}: {share:.0%} of the time {side} the references' range {sc['range'][0]}..{sc['range'][1]} "
                      f"(shots at {', '.join(f'{t:.1f}' for t in at)} s)")
    if length < 20:
        print("Short test: pace numbers move a lot with one cut; judge them by eye as well.")
    if args.json:
        Path(args.json).expanduser().write_text(json.dumps({"inside": inside, "measured": measured, "rows": [
            {"label": r[0], "target": r[1], "edit": r[2], "verdict": r[3]} for r in rows],
            "scenes": {p: {k: v for k, v in sc.items() if k != "outside"} | {"outside": [
                {"side": a, "share": round(b, 3), "shots_at": c} for a, b, c in sc["outside"]]} for p, sc in scenes.items()}},
            indent=2) + "\n", encoding="utf-8")
    return 0


# ======================================================================================================
# check a STYLE.md


REQUIRED_SECTIONS = ["## Formats", "## Must keep", "## Safe to change", "## Checks", "## Evidence"]


def _norm_words(text: str) -> list[str]:
    return re.findall(r"[\w']+", text.lower().replace("\u2019", "'"))


def check(args) -> int:
    style_path = Path(args.style).expanduser()
    text = style_path.read_text(encoding="utf-8")
    problems = []
    for heading in REQUIRED_SECTIONS:
        if not re.search(rf"^{re.escape(heading)}\b", text, re.M):
            problems.append(f"missing section: {heading}")
    # the Evidence section may name sources; the recipe above it must not carry their words
    body = re.split(r"^## Evidence\b", text, maxsplit=1, flags=re.M)[0]
    body_words = _norm_words(body)
    body_joined = " " + " ".join(body_words) + " "
    allowed = {" ".join(_norm_words(a)) for a in args.allow or []}
    n = args.ngram
    for name in args.words or []:
        spoken = [w["text"] for w in load_words(Path(name).expanduser())]
        tokens = _norm_words(" ".join(spoken))
        hit = [False] * len(tokens)
        for k in range(0, max(0, len(tokens) - n + 1)):
            gram = " ".join(tokens[k:k + n])
            if f" {gram} " in body_joined and not any(gram in a for a in allowed):
                hit[k:k + n] = [True] * n
        phrases, k = set(), 0
        while k < len(tokens):  # report each run of matching words once
            if hit[k]:
                j = k
                while j < len(tokens) and hit[j]:
                    j += 1
                phrases.add(" ".join(tokens[k:j]))
                k = j
            else:
                k += 1
        problems += [f"spoken words from {Path(name).name}: \"{g}\"" for g in sorted(phrases)]
    for name in args.seen or []:
        for line in Path(name).expanduser().read_text(encoding="utf-8").splitlines():
            phrase = " ".join(_norm_words(line))
            if len(phrase.split()) >= 3 and phrase not in allowed and f" {phrase} " in body_joined:
                problems.append(f"on-screen text from {Path(name).name}: \"{line.strip()}\"")
    for literal in args.forbid or []:
        if literal.strip() and literal.lower() in body.lower():
            problems.append(f"forbidden text: \"{literal}\"")
    if re.search(r"https?://", body):
        problems.append("a link above ## Evidence: keep sources in the Evidence section")
    if problems:
        print(f"{style_path}: {len(problems)} problem(s)")
        for p in problems:
            print(f"  - {p}")
        return 1
    print(f"{style_path}: sections present, no reference words found above ## Evidence.")
    return 0


# ======================================================================================================
# frames: a dense strip around a moment


def frames_strip(args) -> int:
    need_media_libs()
    video = Path(args.video).expanduser().resolve()
    info = probe(video)
    rate = min(args.fps, info["fps"])
    start = max(0.0, args.at - args.span / 2)
    vertical = info["height"] > info["width"]
    w, h = scaled_size(info, 360 if vertical else 480)
    cmd = ["ffmpeg", "-v", "error", "-nostdin", "-ss", f"{start:.3f}", "-i", str(video), "-t", f"{args.span:.3f}",
           "-an", "-vf", f"fps={rate},scale={w}:{h}:flags=area", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"]
    raw = subprocess.run(cmd, capture_output=True).stdout
    size = w * h * 3
    imgs = [np.frombuffer(raw[k:k + size], np.uint8).reshape(h, w, 3) for k in range(0, len(raw) - size + 1, size)]
    labels = [f"{start + k / rate:.2f}s" for k in range(len(imgs))]
    out = Path(args.out).expanduser()
    out.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out), tile(imgs, labels, 6 if vertical else 4, 200 if vertical else 300), [cv2.IMWRITE_JPEG_QUALITY, 85])
    print(f"Wrote {len(imgs)} frames from {start:.2f}s to {out}")
    return 0


IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}


def grab_frame(video: Path, t: float, width: int | None = None) -> np.ndarray | None:
    """One frame at time t, full size unless a width is given."""
    vf = ["-vf", f"scale={width}:-2:flags=lanczos"] if width else []
    cmd = ["ffmpeg", "-v", "error", "-nostdin", "-ss", f"{max(0.0, t):.3f}", "-i", str(video), "-frames:v", "1",
           *vf, "-f", "image2pipe", "-vcodec", "png", "-"]
    raw = subprocess.run(cmd, capture_output=True).stdout
    if not raw:
        return None
    return cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)


def _times(text: str) -> list[float]:
    return [float(x) for x in text.replace(" ", "").split(",") if x]


def grab(args) -> int:
    """Full-size stills from a reference, for modelling characters, sets and props and for matching a frame."""
    need_media_libs()
    video = Path(args.video).expanduser().resolve()
    out = Path(args.out).expanduser()
    out.mkdir(parents=True, exist_ok=True)
    wrote = 0
    for t in _times(args.at):
        img = grab_frame(video, t)
        if img is None:
            print(f"No frame at {t:.2f}s", file=sys.stderr)
            continue
        name = out / f"{video.stem}-{t:07.2f}s.png"
        cv2.imwrite(str(name), img)
        wrote += 1
    print(f"Wrote {wrote} still(s) to {out}")
    return 0


def side_by_side(args) -> int:
    """Reference and test, frame by frame, in labelled pairs: the visual proof that a rebuild matches."""
    need_media_libs()
    ref = Path(args.ref).expanduser().resolve()
    tests = [Path(t).expanduser().resolve() for t in args.test]
    ref_t = _times(args.at)
    test_t = _times(args.test_at) if args.test_at else ref_t
    if len(test_t) != len(ref_t) and not all(t.suffix.lower() in IMAGE_EXT for t in tests):
        sys.exit("--test-at needs as many times as --at")
    cell_w = args.width
    imgs, labels = [], []
    for k, t in enumerate(ref_t):
        a = grab_frame(ref, t, cell_w)
        test = tests[min(k, len(tests) - 1)]
        if test.suffix.lower() in IMAGE_EXT:
            b = cv2.imread(str(test))
            b_label = test.name
        else:
            tt = test_t[min(k, len(test_t) - 1)]
            b = grab_frame(test, tt, cell_w)
            b_label = f"test {tt:.2f}s"
        if a is None or b is None:
            print(f"Skipped pair {k + 1}: a frame is missing", file=sys.stderr)
            continue
        b = cv2.resize(b, (a.shape[1], int(round(b.shape[0] * a.shape[1] / b.shape[1]))), interpolation=cv2.INTER_AREA)
        if b.shape[0] != a.shape[0]:  # pad to the reference's height so pairs line up
            pad = np.zeros((a.shape[0], a.shape[1], 3), np.uint8)
            h = min(a.shape[0], b.shape[0])
            pad[:h] = b[:h]
            b = pad
        imgs += [a, b]
        labels += [f"ref {t:.2f}s", b_label]
    if not imgs:
        sys.exit("Nothing to compare")
    out = Path(args.out).expanduser()
    out.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out), tile(imgs, labels, 2 * args.pairs_per_row, cell_w), [cv2.IMWRITE_JPEG_QUALITY, 88])
    print(f"Wrote {len(imgs) // 2} pair(s) to {out}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    m = sub.add_parser("measure", help="measure one video")
    m.add_argument("video")
    m.add_argument("--out", required=True, help="folder for measure.json, summary.md and the sheets (x.json means the folder x/)")
    m.add_argument("--words", help="transcript with word times (JSON) or subtitles (.srt/.vtt), for pauses and pace of speech")
    m.add_argument("--cuts", help="the edit's own cut list (JSON: seconds, or {start, hidden}); use it for an edit you made, "
                                    "never for a reference. hidden: true marks a cut under a full-frame card or blur")
    m.add_argument("--start", type=float, default=0.0)
    m.add_argument("--duration", type=float)
    m.add_argument("--max-seconds", type=float, default=600.0)
    m.add_argument("--kind", choices=["auto", "camera", "animated", "screen"], default="auto",
                   help="what the picture is: camera footage, animation or 3D renders, or screens and graphics. "
                        "Face, shot-size and grade rows are only kept for camera footage")
    m.set_defaults(run=measure)
    c = sub.add_parser("combine", help="combine references into style targets")
    c.add_argument("measures", nargs="+")
    c.add_argument("--name", required=True)
    c.add_argument("--out", required=True)
    c.set_defaults(run=combine)
    k = sub.add_parser("compare", help="compare an edit with a style")
    k.add_argument("--style", required=True)
    k.add_argument("--measure", required=True, help="the folder measure wrote, or the measure.json in it")
    k.add_argument("--json")
    k.set_defaults(run=compare)
    s = sub.add_parser("check", help="check a STYLE.md")
    s.add_argument("style")
    s.add_argument("--words", action="append", help="a reference transcript; repeat per reference")
    s.add_argument("--seen", action="append", help="a text file of on-screen text read from a reference, one per line")
    s.add_argument("--forbid", action="append", help="text that must not appear, such as a handle or a name")
    s.add_argument("--allow", action="append", help="a phrase the creator chose to keep")
    s.add_argument("--ngram", type=int, default=5)
    s.set_defaults(run=check)
    f = sub.add_parser("frames", help="a dense strip of frames around a moment")
    f.add_argument("video")
    f.add_argument("--at", type=float, required=True)
    f.add_argument("--span", type=float, default=1.0)
    f.add_argument("--fps", type=float, default=15.0)
    f.add_argument("--out", required=True)
    f.set_defaults(run=frames_strip)
    g = sub.add_parser("grab", help="full-size stills at given times, for modelling and matching")
    g.add_argument("video")
    g.add_argument("--at", required=True, help="comma-separated times in seconds")
    g.add_argument("--out", required=True, help="folder for the PNGs")
    g.set_defaults(run=grab)
    b = sub.add_parser("sidebyside", help="reference and test frames in labelled pairs")
    b.add_argument("--ref", required=True, help="the reference video")
    b.add_argument("--test", required=True, action="append", help="the test video, or a still (repeat for several stills)")
    b.add_argument("--at", required=True, help="comma-separated reference times")
    b.add_argument("--test-at", help="comma-separated test times, if they differ from --at")
    b.add_argument("--width", type=int, default=360)
    b.add_argument("--pairs-per-row", type=int, default=2)
    b.add_argument("--out", required=True)
    b.set_defaults(run=side_by_side)
    args = parser.parse_args(argv)
    return args.run(args)


if __name__ == "__main__":
    sys.exit(main())
