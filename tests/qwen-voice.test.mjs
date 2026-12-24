import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const scripts = fileURLToPath(new URL("../skills/3-editing/edit-video/scripts", import.meta.url));
const numpy = spawnSync("python3", ["-c", "import numpy"]).status === 0;

// The model and the transcriber are faked, so this runs anywhere: which takes are kept, made again or left alone.
test("the qwen engine hears takes back and makes only the wrong ones again", { skip: !numpy && "python3 with numpy not available" }, () => {
  const result = spawnSync("python3", ["-B", "-c", String.raw`
import pathlib, sys, tempfile, types
sys.path.insert(0, sys.argv[1])
import voice as v

m = lambda a, b: v.misheard(a.split(), b.split())
assert m('Render it on your laptop.', 'render it on your laptop') == 0
assert m('Kokoro costs $2,400 or six dollars', 'Cocoro costs $2400 or 6 dollars') == 0
assert m('It costs $2,400', 'It costs $24,000') == 1
assert m('We tested it on three phones', 'We tested it on phones') == 1
assert m('You can post it', "You can't post it") == 1
assert m('Done before six', 'Done before six thank you so much') == 4

spec = types.SimpleNamespace(LINES=['One good line', '[Agent] A *bad* line', 'Already made', 'Never right'],
    VOICES={'host': 'Ryan', 'guest': 'Serena'}, DIRECTIONS={'host': 'Quick and warm.'}, ACTING={0: 'a sly reveal'})
lines = v.lines_of(spec); runs = []
def say(start, jobs):
    runs.append(jobs)
    for j in jobs: pathlib.Path(j['out']).write_text(j['text'] + '#' + str(j['seed']))
def heard(hf, wav):
    text = pathlib.Path(wav).read_text().split('#')[0]; n = len(runs)
    text = {'A bad line': 'A bad bad line' if n == 1 else 'A bad line', 'Never right': 'Never' if n == 2 else 'Nothing like that at all'}.get(text, text)
    return [{'text': w, 'start': 0, 'end': 1} for w in text.split()]
v.qwen_say, v.heard = say, heard
with tempfile.TemporaryDirectory() as d:
    takes = pathlib.Path(d); (takes / '02.wav').write_text('mine'); (takes / '01.words.json').write_text('stale')
    v.qwen_takes(None, spec, lines, [0, 1, 3], set(), takes)
    assert [len(r) for r in runs] == [3, 2, 1, 1], [len(r) for r in runs]
    assert runs[0][0]['direction'] == 'Quick and warm. This line: a sly reveal.' and runs[0][1]['direction'] == '' and runs[0][1]['voice'] == 'Serena'
    assert (takes / '01.wav').read_text() == 'A bad line#' + str(runs[1][0]['seed']) and runs[1][0]['seed'] != runs[0][1]['seed']
    assert (takes / '03.wav').read_text() == 'Never right#' + str(runs[1][1]['seed'])
    assert (takes / '02.wav').read_text() == 'mine' and not (takes / '01.words.json').exists()
    first = runs[0][0]['seed']; v.qwen_takes(None, spec, lines, [0], {0}, takes); assert runs[-1][0]['seed'] != first
    spec.VOICES['host'] = 'am_michael'
    try: v.qwen_takes(None, spec, lines, [0], {0}, takes); raise AssertionError('a Kokoro voice was accepted')
    except SystemExit as e: assert 'Ryan' in str(e)
    assert (takes / '00.wav').exists()

import numpy as np
from qwen_voice import cap_pauses
tone = np.full(1000, .5); x = np.concatenate([tone, np.zeros(3000), tone])
assert abs(len(cap_pauses(x, 1000)) - 2400) <= 25 and len(cap_pauses(np.concatenate([tone, np.zeros(300), tone]), 1000)) == 2300
`, scripts], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
});
