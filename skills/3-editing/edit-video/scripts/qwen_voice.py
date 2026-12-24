#!/usr/bin/env python3
"""Qwen3-TTS: nine preset voices that take a direction in plain words. Free and local.

voice.py --engine qwen runs this for you. On its own, it reads one line in several voices so the creator can choose by ear:

    <workspace>/.favstash-studio/venv/bin/python qwen_voice.py --audition "<a line>" <out folder> [--voices Ryan,Aiden] [--direction "..."]

    qwen_voice.py --jobs jobs.json     [{"text", "voice", "direction", "seed", "out"}], one WAV each; the model loads once.

Needs the packages in qwen-requirements.txt (references/voice.md): MLX where it runs, else Qwen's own PyTorch package, on the
graphics card when PyTorch can use it and on the processor when it can't. The model downloads on first use. Runs as its own
process, so its memory is free again before anything transcribes or renders.
"""
import argparse, importlib.util, json, pathlib

VOICES = ('Ryan', 'Aiden', 'Vivian', 'Serena', 'Uncle_Fu', 'Dylan', 'Eric', 'Ono_Anna', 'Sohee')
MAX_PAUSE = .4                      # a sampled take can hold a pause of several seconds; silences are cut to this


def cap_pauses(x, sr, most=MAX_PAUSE):
    import numpy as np
    win = int(.02 * sr); loud = np.convolve(np.abs(x), np.ones(win) / win, 'same') > .006
    keep = np.ones(len(x), bool); half = int(most * sr / 2)
    edges = np.flatnonzero(np.diff(np.concatenate([[True], loud, [True]]).astype(int)))
    for a, b in zip(edges[::2], edges[1::2]):       # each run of silence
        if b - a > 2 * half: keep[a + half:b - half] = False
    return x[keep]


def load():
    """The model, as say(seed, limit, text=, speaker=, language=, instruct=) -> (samples, sample rate)."""
    import numpy as np
    if importlib.util.find_spec('mlx_audio'):
        import mlx.core as mx
        from mlx_audio.tts.utils import load_model
        model = load_model('mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-6bit')

        def say(seed, limit, **line):
            mx.random.seed(seed); parts = list(model.generate_custom_voice(max_tokens=limit, **line))
            return np.concatenate([np.asarray(p.audio, dtype=np.float32) for p in parts]), parts[0].sample_rate
        return say
    import psutil, torch
    from qwen_tts import Qwen3TTSModel
    gpu = torch.cuda.is_available()
    print(f"  Qwen3-TTS on {torch.cuda.get_device_name(0) if gpu else 'the processor (no graphics card PyTorch can use)'}", flush=True)
    # bfloat16 halves the memory (5 GB, not 9), but a processor without AVX-512 reads over three times slower with it
    small = gpu or 'AVX512' in torch.backends.cpu.get_cpu_capability() or psutil.virtual_memory().available < 10e9
    model = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice', device_map='cuda:0' if gpu else 'cpu',
                                          dtype=torch.bfloat16 if small else torch.float32)

    def say(seed, limit, **line):
        torch.manual_seed(seed); wavs, sr = model.generate_custom_voice(max_new_tokens=limit, **line)
        return np.asarray(wavs[0], dtype=np.float32), sr
    return say


def speak(jobs):
    import soundfile as sf
    say = load()
    for j in jobs:
        # 12.5 tokens are a second of sound: room for a slow read, and a take that never stops ends early
        x, sr = say(j['seed'], 75 + 12 * len(j['text'].split()), text=j['text'], speaker=j['voice'], language='English', instruct=j.get('direction') or None)
        sf.write(j['out'], cap_pauses(x, sr), sr)
        print(f"  {pathlib.Path(j['out']).name}: {j['voice']}, {len(x) / sr:.1f} s (seed {j['seed']})", flush=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--jobs'); ap.add_argument('--audition', nargs=2, metavar=('LINE', 'OUT'))
    ap.add_argument('--voices', default=','.join(VOICES)); ap.add_argument('--direction', default='')
    a = ap.parse_args()
    if a.jobs: return speak(json.loads(pathlib.Path(a.jobs).read_text(encoding='utf-8')))
    if not a.audition: ap.error('pass --jobs or --audition')
    names = [v.strip() for v in a.voices.split(',')]
    if set(names) - set(VOICES): ap.error(f"the voices are {', '.join(VOICES)}")
    out = pathlib.Path(a.audition[1]); out.mkdir(parents=True, exist_ok=True)
    speak([{'text': a.audition[0], 'voice': v, 'direction': a.direction, 'seed': 7, 'out': str(out / f'{v}.wav')} for v in names])


if __name__ == '__main__':
    main()
