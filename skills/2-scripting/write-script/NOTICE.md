# Notice

`references/hook-formulas.md` and the formula patterns in `scripts/script_check.py`
are adapted from instagram-agent-skill:

```
MIT License

Copyright (c) 2026 Jake Schincariol

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Source: <https://github.com/Jakeschincariol/instagram-agent-skill> (`skills/ig-reel/hooks.json`).

What was adapted, and what changed:

- **Formulas:** the 26 names, their shapes, on-screen examples and failure notes,
  shortened and reworded, each mapped to one of this skill's hook levers.
- **Patterns:** the regular expressions that recognise each formula and the order
  they are tried in, with small fixes. The script around them (the length, closed
  opener and specificity flags and the beat sheet) is new and uses this skill's
  pace numbers; it gives flags, not a score.
