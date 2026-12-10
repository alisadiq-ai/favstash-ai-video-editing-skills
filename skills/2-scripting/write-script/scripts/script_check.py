#!/usr/bin/env python3
"""Check hooks and a script before filming. It gives flags, not a score.

  python3 script_check.py hooks hooks.txt [--pace 4] [--json]
  python3 script_check.py beats script.txt [--target 30] [--pace 4] [--json]

hooks   One hook per line; a leading "A:", "B)" or "- " label is ignored. For each
        hook: the seconds it takes to say, the formula it matches
        (references/hook-formulas.md) and these flags:
          long      over 3 s to say
          greeting  opens on a hello ("hey guys", "welcome back")
          preamble  setup before the point ("in this video", "today I'm going to")
          closed    a closed opener ("here's how to", "let me explain", "here are 5")
          vague     no number, amount, name or quote
beats   One spoken beat per line. Prints a timed beat sheet and flags a first beat
        over 3 s, any beat over 4 s, three or more beats in a row with nothing
        concrete, and a total more than 15% off --target.

--pace is spoken words per second: about 4 for explainer, tool and news reels and
2.5-3 for stories (the skill's pace numbers). Reading text alone catches weak
openings and slow beats; it can't say which of two good hooks will travel.
Use "-" as the file to read standard input.
"""

import argparse
import json
import re
import sys

# Most specific first. Patterns adapted from instagram-agent-skill (MIT); see ../NOTICE.md.
FORMULAS = [
    (1, "Cost Confession", r"\$\s?\d[\d,]*\s+(?:is|was) what\b|\bcost (?:me|us|him|her|them)\b|\blost\b[^.!?]{0,20}\$\s?\d"),
    (23, "The Statistic", r"^\s*\d[\d,.]*\s?%|\b\d[\d,.]*\s?%\s+of\b"),
    (5, "Time Collapse", r"\bused to take\b|\bnow (?:it )?(?:only )?takes?\b|\btakes? (?:me )?\d+\s*(?:sec|second|min|minute|hour|hr)"),
    (4, "The Replacement", r"\breplaced?\b[^.!?]*\$\s?\d|\$\s?\d[^.!?]*\breplaced?\b|\binstead of (?:paying|hiring)\b"),
    (3, "Nobody Tells You", r"\b(?:nobody|no one)\s+(?:ever\s+)?(?:tells|told|talks|talked|says|said|mentions|teaches)\b|\bwhat (?:nobody|no one) (?:tells|says)\b"),
    (15, "The Flop Record", r"\bmy first\s+\d+\b|\bfirst\s+\d+\s+(?:reels?|videos?|posts?|clients?|months?)\b"),
    (20, "Permission", r"\byou (?:do not|don'?t|dont) need\b|\bstop (?:trying to|worrying about)\b"),
    (7, "Wrong Way, Right Way", r"\b(?:big(?:gest)?|common|the) mistake\b|\bmistake (?:that|people|i)\b|\byou'?(?:re| are) doing\b[^.!?]*\bwrong\b|\bdoing (?:it|this) wrong\b"),
    (9, "The Steal", r"^\s*steal\b|\bsteal (?:this|these|my)\b|^\s*(?:here'?s|this is) (?:the|my) (?:exact|literal)\b"),
    (26, "The Superlative", r"^\s*(?:the\s+)?(?:fastest|quickest|best|worst|biggest|greatest|easiest|hardest|only|number one|#1|most important)\s+\w+|\bthe (?:fastest|best|worst|biggest|greatest|only) way to\b"),
    (25, "Someone Else's Result", r"\bthere (?:was|is) (?:one|a|this)\b|\b(?:one|a) (?:guy|girl|creator|student|founder|kid|client|friend) (?:i know |who |that )(?:\w+ed|grew|made|built|went|took|got|hit)\b"),
    (24, "The Reveal", r"^\s*(?:so,?\s+)?(?:this|these|here) (?:is|are)\s+(?:the\s+)?(?:new|my new)\b|^\s*(?:so,?\s+)?this (?:new|tiny|little)\b"),
    (18, "Cold Open Demo", r"^\s*watch (?:what|this|me)\b|^\s*(?:let me|lemme) show you\b"),
    (17, "Head To Head", r"\b(?:vs\.?|versus)\b|\bdifferences? between\b"),
    (8, "Insider Leak", r"\bi (?:spent|worked|ran|was|have been)\b[^.!?]*\b\d+\s*\+?\s*years?\b|\bwe never (?:told|said|showed)\b"),
    (6, "The Receipt", r"\bi\s+\w+\s+[^.!?]{0,30}\bfor\s+\d+\s+(?:days?|weeks?|months?|years?)\b|\bhere (?:are|is) (?:the|my)\b[^.!?]*\bnumbers\b"),
    (16, "The Verbatim Question", r"^\s*[\"']?(?:how|what|what'?s|why|when|where|who|which|can|should|do|does|did|is|are|have you|would you)\b[^?]{3,110}\?"),
    (12, "The Objection", r"^\s*[\"'][^\"']{5,120}[\"'][,.]?\s*(?:fine|ok|okay|sure|right|here)"),
    (10, "If This, Then Watch", r"^\s*if (?:you|i|we|your|my|they)\b"),
    (2, "Negative Command", r"^\s*(?:stop|quit|never|don'?t|dont)\b|\bquit your\b"),
    (13, "Before And After", r"\b(?:this|that) was\b[^.!?]*[.!?]\s*(?:this|that) is\b|\bbefore\b[^.!?]*\bafter\b"),
    (19, "The Deadline", r"\bbefore (?:you|it|they|the)\b[^.!?]*\b(?:change|changes|end|ends|close|closes|expires|goes)\b|\bchanges on\b|\bby 20\d\d\b"),
    (21, "Mid-Sentence Start", r"^\s*(?:\.\.\.|…)|^\s*(?:and (?:that'?s|that is|then) when|so (?:he|she|they) (?:said|asked))\b"),
    (22, "Contrarian Flip", r"^\s*[a-z][\w' ]{2,34}\b(?:finish|finishes|win|wins|lose|loses|beats?|is|are)\s+(?:first|last|dead|wrong|right|better|overrated|underrated)\b"),
    (11, "Numbered, With A Favourite", r"^\s*(?:here are\s+)?\d+\s+\w+|\bnumber \d+\b|\b(?:three|four|five|seven|ten)\s+\w+\s+(?:every|that|you)\b"),
    (14, "The Callout", r"^\s*(?:every|all|any)\s+\w+|^\s*[a-z][\w ]{2,28}(?:ers|ists|ors|ants)\b\s*[,:]|^\s*(?:attention|listen up)\b"),
]
FORMULAS = [(number, name, re.compile(pattern, re.IGNORECASE)) for number, name, pattern in FORMULAS]

GREETING = re.compile(r"^\s*(?:hey|hi|hello|yo|what'?s up|welcome back|good (?:morning|evening))\b|\b(?:hey|hi) (?:guys|everyone|friends)\b", re.I)
PREAMBLE = re.compile(r"\bin (?:this|today'?s) video\b|\btoday (?:i'?m|i am|we'?re|we are) (?:going to|gonna)\b|\bi want to talk about\b|\blet'?s (?:dive|get) in(?:to)?\b|\bbefore we (?:start|begin)\b|^\s*(?:so|okay so|ok so|alright|um|uh)\b[,\s]", re.I)
CLOSED = re.compile(r"^\s*(?:here'?s|this is) how (?:to|you)\b|^\s*how to\b|^\s*let me (?:explain|walk you through|show you how)\b|^\s*here (?:are|is) (?:\d+|three|four|five|six|seven|ten) \w+", re.I)
NUMBER_WORDS = {"zero", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
                "fifteen", "twenty", "thirty", "forty", "fifty", "hundred", "thousand", "million", "billion", "half",
                "double", "twice", "triple", "dozen"}
WORD = re.compile(r"[A-Za-z0-9$%'’.,-]*[A-Za-z0-9][A-Za-z0-9$%'’-]*")
LABEL = re.compile(r"^\s*(?:[-*•]\s+|\(?[A-Za-z]\)?[:.)]\s+|\d+[.)]\s+)")


def tidy(line):
    return line.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"').strip()


def words(text):
    return WORD.findall(text)


def concrete(text):
    if re.search(r"\d|[$€£%]|\"[^\"]{2,}\"", text):
        return True
    if any(token.lower() in NUMBER_WORDS for token in words(text)):
        return True
    # A capitalised word inside a sentence is usually a name, a product or a place.
    for sentence in re.split(r"[.!?:;]\s+", text):
        if any(re.match(r"[A-Z][a-z]{2,}", token) for token in words(sentence)[1:]):
            return True
    return False


def formula(text):
    for number, name, pattern in FORMULAS:
        if pattern.search(text):
            return {"number": number, "name": name}
    return None


def check_hook(line, pace):
    text = tidy(LABEL.sub("", line, count=1))
    seconds = round(len(words(text)) / pace, 1)
    flags = []
    if seconds > 3:
        flags.append("long")
    if GREETING.search(text):
        flags.append("greeting")
    if PREAMBLE.search(text):
        flags.append("preamble")
    if CLOSED.search(text):
        flags.append("closed")
    if not concrete(text):
        flags.append("vague")
    return {"hook": text, "seconds": seconds, "formula": formula(text), "flags": flags}


def beat_sheet(lines, pace, target):
    beats, clock, run = [], 0.0, []
    for line in lines:
        text = tidy(line)
        seconds = round(len(words(text)) / pace, 1)
        beat = {"start": round(clock, 1), "end": round(clock + seconds, 1), "seconds": seconds, "text": text, "flags": []}
        clock += seconds
        if not beats and seconds > 3:
            beat["flags"].append("hook over 3 s: cut it down")
        elif seconds > 4:
            beat["flags"].append("over 4 s: split it, or plan a visual change inside it")
        run = run + [beat] if not concrete(text) else []
        if len(run) == 3:
            run[0]["flags"].append("starts three or more beats in a row with nothing concrete")
        beats.append(beat)
    total = round(clock, 1)
    summary = {"total": total, "beats": len(beats), "pace": pace, "flags": []}
    if target and abs(total - target) > 0.15 * target:
        summary["flags"].append(f"{total} s against a {target:g} s target")
    return beats, summary


def read_lines(path):
    stream = sys.stdin if path == "-" else open(path, encoding="utf-8")
    with stream:
        return [line.rstrip("\n") for line in stream if line.strip() and not line.lstrip().startswith("#")]


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("mode", choices=["hooks", "beats"])
    parser.add_argument("file")
    parser.add_argument("--pace", type=float, default=4.0, help="spoken words per second (default 4)")
    parser.add_argument("--target", type=float, help="beats: intended length in seconds")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args(argv)
    if args.pace <= 0:
        parser.error("--pace must be above 0")
    lines = read_lines(args.file)

    if args.mode == "hooks":
        results = [check_hook(line, args.pace) for line in lines]
        if args.json:
            print(json.dumps(results, indent=2, ensure_ascii=False))
            return 0
        for result in results:
            name = result["formula"]["name"] if result["formula"] else "no formula matched"
            print(f"{result['seconds']:>4}s  {name:<27} {result['hook']}")
            print(f"       flags: {', '.join(result['flags']) or 'none'}")
        return 0

    beats, summary = beat_sheet(lines, args.pace, args.target)
    if args.json:
        print(json.dumps({"beats": beats, "summary": summary}, indent=2, ensure_ascii=False))
        return 0
    for beat in beats:
        print(f"{beat['start']:>5.1f}-{beat['end']:<5.1f} {beat['text']}")
        for flag in beat["flags"]:
            print(f"             ! {flag}")
    print(f"total {summary['total']} s over {summary['beats']} beats at {summary['pace']:g} words/s")
    for flag in summary["flags"]:
        print(f"! {flag}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
