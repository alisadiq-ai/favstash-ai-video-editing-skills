#!/usr/bin/env python3
"""Measure how a video is edited, combine references into a named style, compare an edit with it,
and check that a STYLE.md carries no words from its references.

  measure  VIDEO --out DIR [--words FILE] [--start S] [--duration S]
           shots and cuts, pace, jump cuts and punch-ins, cuts in speech pauses, framing, colour grade,
           loudness, a rough beat check, and contact sheets for looking (shots, cuts, the first 3 s)
  combine  MEASURE.json... --out style.json      targets with ranges, from one or more references
  compare  --style style.json --measure MEASURE.json   how far an edit sits from each target
  check    STYLE.md [--words FILE] [--seen FILE] [--forbid TEXT]   leaked reference text, missing sections
  frames   VIDEO --at S [--span S] [--fps N] --out sheet.jpg   a dense strip, to watch an animation

The shot detection, the editing summary (camera set-ups, jump cuts, punch-ins, cuts in pauses) and the
colour-grade measures are adapted from rea-video (https://github.com/JuneYaooo/rea-video),
Copyright 2026 JuneYaooo, Apache-2.0. NOTICE.md in this skill says what changed.

Needs Python 3.10+, numpy, opencv-python, and ffmpeg/ffprobe on PATH.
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
        sys.exit("Measuring needs numpy and opencv-python: python3 -m pip install numpy opencv-python")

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


def load_words(path: Path | None) -> list[dict]:
    """Accept a list of words, {"words": [...]}, {"segments": [{"words": [...]}]}, or an .srt (segments)."""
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
    data = json.loads(text)
    items = data
    if isinstance(data, dict):
        if isinstance(data.get("words"), list):
            items = data["words"]
        elif isinstance(data.get("segments"), list):
            items = [w for s in data["segments"] for w in (s.get("words") or [s])]
        else:
            items = []
    out = []
    for w in items if isinstance(items, list) else []:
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
    video = Path(args.video).expanduser().resolve()
    out = Path(args.out).expanduser().resolve()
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

    durations = [s["duration"] for s in shots]
    cut_times = [s["start"] for s in shots[1:]]
    kinds: dict[str, int] = {}
    for s in shots[1:]:
        kinds[s["transition_in"]] = kinds.get(s["transition_in"], 0) + 1
    pace = {"shots": len(shots), "cuts": len(cut_times), "cuts_per_min": round(len(cut_times) / (length / 60), 2),
            "avg_shot_s": round(length / max(1, len(shots)), 3), "median_shot_s": _pct(durations, 50),
            "p10_shot_s": _pct(durations, 10), "p90_shot_s": _pct(durations, 90), "longest_shot_s": max(durations),
            "first_cut_s": cut_times[0] if cut_times else None,
            "cuts_first_3s": sum(1 for t in cut_times if t < 3.0), "transitions": kinds}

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

    # framing and grade, weighted by shot length: the speaker's shots when the speaker carries the video,
    # else camera footage; a video that is mostly screens and graphics has a palette, not a grade
    camera = [s for s in shots if not s.get("graphics")]
    graphics_s = sum(s["duration"] for s in shots if s.get("graphics"))
    main = speaker if speaker_s >= 0.3 * length else camera if sum(s["duration"] for s in camera) >= 0.3 * length else []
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
    grade_desc = grade_words(grade) if len(grade) == len(GRADE_KEYS) else {}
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
              "pace": pace, "editing": editing, "framing": framing,
              "grade": grade | ({"words": grade_desc} if grade_desc else {}) | {"graphics_share": round(graphics_s / length, 3)},
              "palette": palette, "accents": accents, "audio": audio,
              "sheets": sheets, "shots": shots, "lines": []}
    result["lines"] = summary_lines(result)
    (out / "measure.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    (out / "summary.md").write_text(summary_markdown(result), encoding="utf-8")
    print("\n".join(result["lines"]))
    print(f"\nWrote {out / 'measure.json'}, summary.md and {sum(len(v) for v in sheets.values())} sheets to look at.")
    return 0


def summary_lines(r: dict) -> list[str]:
    p, e, f, g, a = r["pace"], r["editing"], r["framing"], r["grade"], r["audio"]
    lines = [f"Format: {r['technical']['width']}x{r['technical']['height']} ({r['technical']['aspect']}), "
             f"{r['technical']['fps']} fps, measured {r['source']['length_s']:.1f} s."]
    t = ", ".join(f"{v} {k}" for k, v in sorted(p["transitions"].items(), key=lambda kv: -kv[1])) or "none"
    lines.append(f"Pace: {p['cuts_per_min']} cuts per minute; shots median {p['median_shot_s']} s "
                 f"(10-90%: {p['p10_shot_s']}-{p['p90_shot_s']} s, longest {p['longest_shot_s']} s); "
                 f"first cut at {p['first_cut_s']} s, {p['cuts_first_3s']} cut(s) in the first 3 s. Joins: {t}.")
    if e["speaker_shots"]:
        line = (f"Speaker: a face is on screen {e['speaker_share']:.0%} of the time, {f['shot_size']} "
                f"(face {f['face_h']} of frame height, centre x {f['face_cx']}); {e['setups']} camera set-up(s); "
                f"{e['jump_cuts']} jump cut(s) and {e['punch_ins']} punch-in(s) in {e['speaker_joins']} speaker-to-speaker cut(s)")
        if e["push_share"]:
            line += f"; {e['push_share']:.0%} of speaker shots push in slowly"
        lines.append(line + ".")
    else:
        lines.append("Speaker: no face found; the video is footage, screens or graphics.")
    if e["cuts_between_words"] is not None:
        lines.append(f"Cuts between words (not mid-word): {e['cuts_between_words']:.0%}, from {e['voice_source']}.")
    if g.get("words"):
        w = g["words"]
        lines.append(f"Grade of the camera footage: {w['look']}; {w['saturation']}, {w['contrast']}, {w['black']}, {w['tone']} overall.")
    if g.get("graphics_share"):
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
        beat = a.get("beat")
        if beat:
            line += (f"; steady pulse near {beat['bpm']} BPM" if beat["steady"] else "; no steady beat found")
            if beat["steady"] and beat["cuts_on_beat"] is not None:
                line += f", {beat['cuts_on_beat']:.0%} of cuts on it (chance {beat['chance']:.0%})"
        lines.append(line + ".")
    else:
        lines.append("Sound: no audio stream.")
    return lines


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
]


def _get(d: dict, path: str):
    for key in path.split("."):
        if not isinstance(d, dict):
            return None
        d = d.get(key)
    return d if isinstance(d, (int, float)) and not isinstance(d, bool) else None


def combine(args) -> int:
    measures = []
    for name in args.measures:
        data = json.loads(Path(name).expanduser().read_text(encoding="utf-8"))
        if data.get("format_version") != FORMAT_VERSION:
            sys.exit(f"{name} is not a measure.json from this script")
        measures.append(data)
    targets = {}
    for path, label, floor, rel in METRICS:
        values = [v for v in (_get(m, path) for m in measures) if v is not None]
        if not values:
            continue
        mid = float(statistics.median(values))
        spread = (max(values) - min(values)) / 2
        tol = max(floor, rel * abs(mid), spread)
        targets[path] = {"label": label, "target": round(mid, 3), "min": round(min(values), 3), "max": round(max(values), 3),
                         "tolerance": round(tol, 3), "references": len(values)}
    looks = [m["grade"].get("words", {}).get("look") for m in measures if m["grade"].get("words")]
    sizes = [m["framing"].get("shot_size") for m in measures if m["framing"].get("shot_size")]
    aspects = [m["technical"]["aspect"] for m in measures]
    style = {"format_version": FORMAT_VERSION, "name": args.name,
             "references": [{"file": m["source"]["file"], "length_s": m["source"]["length_s"],
                             "aspect": m["technical"]["aspect"]} for m in measures],
             "aspect": max(set(aspects), key=aspects.count), "look": max(set(looks), key=looks.count) if looks else None,
             "shot_size": max(set(sizes), key=sizes.count) if sizes else None,
             "transitions": {k: sum(m["pace"]["transitions"].get(k, 0) for m in measures)
                             for k in sorted({k for m in measures for k in m["pace"]["transitions"]})},
             "targets": targets}
    out = Path(args.out).expanduser()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(style, indent=2) + "\n", encoding="utf-8")
    width = max(len(t["label"]) for t in targets.values()) if targets else 10
    print(f"{len(measures)} reference(s) -> {out}")
    for t in targets.values():
        print(f"  {t['label']:<{width}}  {t['target']:>8}  (refs {t['min']}..{t['max']}, ± {t['tolerance']})")
    return 0


def compare(args) -> int:
    style = json.loads(Path(args.style).expanduser().read_text(encoding="utf-8"))
    edit = json.loads(Path(args.measure).expanduser().read_text(encoding="utf-8"))
    rows, inside = [], 0
    for path, t in style.get("targets", {}).items():
        value = _get(edit, path)
        if value is None:
            rows.append((t["label"], t["target"], "-", "not measured"))
            continue
        ok = abs(value - t["target"]) <= t["tolerance"] or (t["min"] - 1e-9 <= value <= t["max"] + 1e-9)
        inside += ok
        direction = "" if ok else (" (too high)" if value > t["target"] else " (too low)")
        rows.append((t["label"], t["target"], round(value, 3), ("ok" if ok else "off") + direction))
    length = edit["source"]["length_s"]
    width = max((len(r[0]) for r in rows), default=10)
    print(f"Edit {edit['source']['file']} ({length:.1f} s) against style '{style.get('name')}':")
    for label, target, value, verdict in rows:
        print(f"  {label:<{width}}  target {target:>8}  edit {value!s:>8}  {verdict}")
    measured = sum(1 for r in rows if r[2] != "-")
    print(f"{inside} of {measured} measured targets within range.")
    if length < 20:
        print("Short test: pace numbers move a lot with one cut; judge them by eye as well.")
    if args.json:
        Path(args.json).expanduser().write_text(json.dumps({"inside": inside, "measured": measured, "rows": [
            {"label": r[0], "target": r[1], "edit": r[2], "verdict": r[3]} for r in rows]}, indent=2) + "\n", encoding="utf-8")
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


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    m = sub.add_parser("measure", help="measure one video")
    m.add_argument("video")
    m.add_argument("--out", required=True, help="folder for measure.json, summary.md and the sheets")
    m.add_argument("--words", help="transcript with word times (JSON) or subtitles (.srt/.vtt), for pauses and pace of speech")
    m.add_argument("--start", type=float, default=0.0)
    m.add_argument("--duration", type=float)
    m.add_argument("--max-seconds", type=float, default=600.0)
    m.set_defaults(run=measure)
    c = sub.add_parser("combine", help="combine references into style targets")
    c.add_argument("measures", nargs="+")
    c.add_argument("--name", required=True)
    c.add_argument("--out", required=True)
    c.set_defaults(run=combine)
    k = sub.add_parser("compare", help="compare an edit with a style")
    k.add_argument("--style", required=True)
    k.add_argument("--measure", required=True)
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
    args = parser.parse_args(argv)
    return args.run(args)


if __name__ == "__main__":
    sys.exit(main())
