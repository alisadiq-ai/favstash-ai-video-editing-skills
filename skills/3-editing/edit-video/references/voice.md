# Voice options

An animated reel (`animated-explainer`, `3d-character`) is timed to its voice, so the voice
comes first. This skill's `scripts/voice.py` takes one take per line from any of the sources below and writes `voice/vo.wav` and
`voice/timing.json` with every word's start and end.

| Source | Cost | Your own voice? | Word times | Engine |
|---|---|---|---|---|
| **Your own recording** | Free | Yes | `hyperframes transcribe` | `files` |
| **[Chatterbox](https://github.com/resemble-ai/chatterbox)** (Resemble AI) | Free, on your machine | Yes: clones a ~10 s sample | `hyperframes transcribe` | `files` |
| **Kokoro** through `hyperframes tts` | Free, on your machine | No: preset voices | `hyperframes transcribe` | `hyperframes` |
| **[Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS)** | Free, on your machine | No: nine preset voices, directed in plain words | `hyperframes transcribe` | `qwen` |
| **[ElevenLabs](https://elevenlabs.io)** | Paid per character | Yes, with a voice clone | Exact, from its timestamps | `files` |

## Choose the voice once

Setup doesn't ask about voices. The first reel that needs one does:

1. **Use what's already decided.** The request, the brand's `brand.md` or
   `.favstash-studio/preferences.md` may name the voice. Then don't ask.
2. **Otherwise ask, in the same message as the rest of the brief.** Offer every
   voice this computer can run, installed or not, and say what each needs (the doctor's
   `freeVoiceReady` and `qwenVoiceReady` show what is already installed). Install one
   only after they pick it:
   - their own recording: the best fit for their channel;
   - Kokoro: free and quick, a 340 MB model;
   - Qwen3-TTS: free, takes directions for a more acted read, slower and a much
     bigger download (4 to 11 GB, depending on the computer);
   - ElevenLabs: paid, with their own account.

   Chatterbox is the free way to clone their own voice. "A free local voice" means
   Kokoro or Qwen3-TTS: still ask which.
3. **No preference, or nobody to ask:** use a free voice that is already installed,
   else Kokoro, and say which one you used and that it can change.
4. **Let them hear it.** Before voicing the whole script with a preset voice, play one
   line in two or three of them: `hyperframes tts "<line>" -v am_michael -o a.wav` for
   Kokoro, `qwen_voice.py --audition` for Qwen3-TTS.
5. **Save the choice** in the brand's `brand.md`, or without a brand in
   `.favstash-studio/preferences.md` (create it if needed): the source, the
   voice name and its direction. The next reel starts from it.

**The creator's own voice is the default.** Record each line as its own take, or
clone it. A cloned or synthetic voice is used only for the person whose voice it
is, with their OK. Never clone someone else's voice.

## Your own recording, or any other tool

Put one take per line in `work/<reel>/voice/takes/` as `00.wav`, `01.wav`, … in the
order of `LINES` (`.mp3` and `.m4a` work too), then:

```bash
python3 <edit-video>/scripts/voice.py work/<reel> --engine files --tempo 1.05
```

Each take is trimmed to its speech, levelled, sped up a little if asked (pitch kept)
and placed after the last with a short gap, longer at a change of speaker. Word
times come from `hyperframes transcribe` (Whisper, local) and are matched to the
script's words.

## Chatterbox: free, on-device, clones your voice

Chatterbox is MIT-licensed and runs locally. Resemble AI retired it in August 2026,
so the code no longer gets updates, but the models still work. Check that it runs on
the creator's machine before relying on it.

- **Chatterbox-Turbo** (350M parameters, English) is the one for narration. It
  takes a reference clip of about 10 seconds of the voice to clone, and understands
  tags such as `[chuckle]`.
- **Chatterbox-Multilingual** (500M parameters) covers 23 languages.
- `exaggeration` (default 0.5) makes delivery more expressive; `cfg_weight` around
  0.3 helps a fast or energetic read.
- Every file carries Resemble's inaudible Perth watermark.

```bash
pip install chatterbox-tts        # Python 3.11; downloads its model on first use
```

```python
import torchaudio as ta
from chatterbox.tts_turbo import ChatterboxTurboTTS

model = ChatterboxTurboTTS.from_pretrained(device="mps")   # "cuda" on NVIDIA, "cpu" otherwise
for i, line in enumerate(lines):                           # the spoken text of each line, in order
    wav = model.generate(line, audio_prompt_path="my-voice-10s.wav")
    ta.save(f"work/<reel>/voice/takes/{i:02d}.wav", wav, model.sr)
```

Then run `voice.py --engine files`. It is a download of a few gigabytes with PyTorch,
so ask before installing it.

## Kokoro through HyperFrames: free, one-time setup

The workspace runtime from `edit-video` includes `hyperframes tts`, which runs the
small Kokoro-82M model (Apache-2.0) locally. It needs three Python packages. Put
them in the workspace venv once; `voice.py` and the doctor (`freeVoiceReady`)
find it on their own:

```bash
python3 -m venv <workspace>/.favstash-studio/venv
<workspace>/.favstash-studio/venv/bin/pip install numpy kokoro-onnx soundfile
```

(On Windows the venv's pip is `.favstash-studio\venv\Scripts\pip.exe`.) A Python
that already has the packages works too; `HYPERFRAMES_PYTHON` overrides both.
Pick a voice per speaker in the spec,
for example `VOICES = {'host': 'am_michael', 'guest': 'bf_emma'}`
(`hyperframes tts --list` shows them all), then:

```bash
python3 <edit-video>/scripts/voice.py work/<reel> --engine hyperframes --tempo 1.05
```

If the packages are missing, `voice.py` stops with the HyperFrames error and points
back here.

## Qwen3-TTS: free, directed line by line

Qwen3-TTS (Apache-2.0) runs locally on macOS, Windows and Linux.
You tell each speaker how to talk, and any line how to be said. It is slower and
heavier than Kokoro, so use it when the read has to carry the reel. It needs Python
3.11 or newer, about 5 GB of free memory, and 4 to 11 GB of disk for its packages and
the model, which downloads on first use: ask before installing it.

```bash
python3 -m venv <workspace>/.favstash-studio/venv
<workspace>/.favstash-studio/venv/bin/python -m pip install --upgrade pip    # pip 25.1 can crash on the next line
<workspace>/.favstash-studio/venv/bin/python -m pip install -r <edit-video>/qwen-requirements.txt
```

(On Windows the venv's Python is `.favstash-studio\venv\Scripts\python.exe`.) pip picks
the runtime that fits the computer, and `voice.py` uses the graphics card when it can. Two
cases are worth a step between those lines:

- **Windows with an NVIDIA card:** without this, it runs on the processor.
  `… -m pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu130`
- **Linux without an NVIDIA card:** this saves about 4 GB.
  `… -m pip install torch torchaudio --index-url https://download.pytorch.org/whl/cpu`

It works without a graphics card, only slower. Lines about SoX and flash-attn being
missing are harmless. It shares the venv with Kokoro, and the doctor reports it as
`qwenVoiceReady`. In the spec:

```python
VOICES = {'host': 'Aiden', 'guest': 'Serena'}
DIRECTIONS = {'host': 'An engaging storyteller, natural and conversational, quick and fluent. Never theatrical, never slow.',
              'guest': 'A calm, confident helper, warm and brisk.'}
ACTING = {3: 'a sly, delighted reveal'}      # line 3 only; most lines need none
```

```bash
python3 <edit-video>/scripts/voice.py work/<reel> --engine qwen --tempo 1.05
```

| Voice | Sound | Native language |
|---|---|---|
| `Ryan` | Man, dynamic, strong rhythm | English |
| `Aiden` | Man, sunny American, clear | English |
| `Vivian` | Young woman, bright, slightly edgy | Chinese |
| `Serena` | Young woman, warm, gentle | Chinese |
| `Uncle_Fu` | Older man, low and mellow | Chinese |
| `Dylan` | Young man, clear, natural | Chinese (Beijing) |
| `Eric` | Man, lively, slightly husky | Chinese (Sichuan) |
| `Ono_Anna` | Woman, playful, light | Japanese |
| `Sohee` | Woman, warm, emotional | Korean |

This engine reads English; a voice from another language can carry its accent. For
another language, make the takes elsewhere and use `files`. Let the
creator choose by ear, on one line of their own script:

```bash
<workspace>/.favstash-studio/venv/bin/python <edit-video>/scripts/qwen_voice.py --audition "<a line>" work/auditions --voices Ryan,Aiden,Serena --direction "..."
```

- **One steady direction per speaker.** Ask for the energy you want. "Slow", "low" or
  "quiet" makes a read drag, and a note on every line makes it swing.
- **Takes are checked.** The model sometimes drops, repeats or adds words, so `voice.py`
  hears each take back and makes a wrong one again, up to four tries. If none matches,
  it keeps the closest and names the line: listen to it, and spell a hard name in `SPOKEN`.
- **`--redo 2,4`** makes those lines again with a new read; `--redo all` makes every line
  again, for example after changing a voice, a direction or the engine.
- **One heavy job at a time.** With 8 GB of memory, don't voice while a video renders.

## ElevenLabs: the most natural read, exact timings

Recommend it when the creator wants the most natural read or a clone of their own
voice and is happy to pay per character. This pack doesn't call ElevenLabs and never
handles a key: the creator's agent sets ElevenLabs up with the creator's own account
(its API, CLI or MCP server, following ElevenLabs' docs), checks the credit balance,
and makes one take per line into `work/<reel>/voice/takes/` (`00.mp3`, `01.mp3`, …).

Ask the service for timestamps when it offers them, and save each line's words beside
its take as `NN.words.json`: `[{"text": "Hello", "start": 0.12, "end": 0.48}, …]` in
the take's own time. Then run `voice.py --engine files`: it uses those exact times
instead of transcribing.

## Making a voice sound right

- Speed takes up 5–7% with `--tempo`: synthetic reads tend to be slow.
- Spell tricky names for the voice in `SPOKEN = {'FavStash': 'Fave-stash'}`; the
  screen keeps the written word.
- Listen to every take. The timings follow the script, so they can't catch a word
  the voice said wrong.
