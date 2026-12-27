#!/usr/bin/env python3
"""Run an editable Metal scene on Apple silicon. No package dependencies."""
from pathlib import Path
import argparse, subprocess as sp, tempfile, json, shutil, os, sys


def size(value):
    pair = tuple(map(int, value.lower().split("x")))
    if len(pair) != 2 or not all(0 < i <= 8192 for i in pair):
        raise argparse.ArgumentTypeError("Expected WxH, dimensions 1 to 8192")
    return pair


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("scene", type=Path)
    ap.add_argument("output", type=Path, help="Fresh .mp4 or .png path")
    ap.add_argument("--size", type=size, default=(1080, 1920))
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--start", type=int, default=0, help="First frame number")
    ap.add_argument("--frames", type=int, default=120)
    ap.add_argument("--mode", choices=["sequence", "block", "hero"], default="sequence")
    ap.add_argument("--kernel", default="render")
    ap.add_argument(
        "--prepare",
        default="-",
        help="Optional one-time kernel to fill a float texture",
    )
    ap.add_argument("--field", type=size, default=(1, 1))
    a = ap.parse_args()
    w, h = a.size
    png = a.output.suffix.lower() == ".png"
    n = 1 if png else a.frames
    if not a.scene.is_file() or a.output.exists():
        ap.error("Supply a source file and an unused output path")
    if not png and (a.output.suffix.lower() != ".mp4" or w % 2 or h % 2):
        ap.error("MP4 needs even dimensions")
    if not (1 <= a.fps <= 240 and n > 0 and a.start >= 0):
        ap.error("Check fps, frame count and start")
    if sys.platform != "darwin":
        ap.error("The optional Metal renderer requires macOS")
    for exe in ["swiftc", "ffmpeg", "ffprobe"]:
        if not shutil.which(exe):
            ap.error("Missing " + exe)
    a.output.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=a.output.parent) as tmp:
        exe = Path(tmp) / "frames"
        output = Path(tmp) / a.output.name
        sp.run(
            ["swiftc", "-O", Path(__file__).with_name("frames.swift"), "-o", exe],
            check=True,
        )
        mode = ["sequence", "block", "hero"].index(a.mode)
        encode = (
            ["-frames:v", "1", "-update", "1"]
            if png
            else [
                "-vf",
                "scale=out_color_matrix=bt709",
                "-pix_fmt",
                "yuv420p",
                "-colorspace",
                "bt709",
                "-color_primaries",
                "bt709",
                "-color_trc",
                "bt709",
                "-c:v",
                "libx264",
                "-preset",
                "fast",
                "-threads",
                "4",
                "-crf",
                "15",
                "-movflags",
                "+faststart",
            ]
        )
        render = [
            exe,
            a.scene,
            *map(str, [w, h, a.fps, a.start, n, mode, a.kernel, a.prepare, *a.field]),
        ]
        with sp.Popen(render, stdout=sp.PIPE) as p:
            try:
                sp.run(
                    [
                        "ffmpeg",
                        "-v",
                        "error",
                        "-xerror",
                        "-f",
                        "rawvideo",
                        "-pix_fmt",
                        "rgba",
                        "-s",
                        f"{w}x{h}",
                        "-framerate",
                        str(a.fps),
                        "-i",
                        "-",
                        *encode,
                        output,
                    ],
                    stdin=p.stdout,
                    check=True,
                )
            finally:
                p.stdout.close()
        if p.returncode:
            raise SystemExit("Renderer failed")
        data = json.loads(
            sp.check_output(
                [
                    "ffprobe",
                    "-v",
                    "error",
                    "-show_entries",
                    "stream=width,height,nb_frames",
                    "-of",
                    "json",
                    output,
                ]
            )
        )["streams"][0]
        if (data["width"], data["height"]) != (w, h) or (
            not png and int(data["nb_frames"]) != n
        ):
            raise SystemExit("Unexpected render size or frame count")
        sp.run(
            ["ffmpeg", "-v", "error", "-xerror", "-i", output, "-f", "null", "-"],
            check=True,
        )
        os.link(output, a.output)
        print(a.output, w, h, n, "frames, decode passed")


if __name__ == "__main__":
    main()
