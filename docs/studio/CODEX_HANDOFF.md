# Handoff: FavStash Studio v0

You are building **FavStash Studio**, a local app that turns this skills pack into a
production studio: a live, good-looking view of what Claude Code or Codex is making,
with a clear path to post through FavStash. Work on the local branch
`codex/favstash-studio`. Do not push or open a pull request until Ali asks.

## Product decisions (already made)

- **Everything is local.** The studio is a small Node server on `localhost:4800` that
  watches the videos folder. Claude opens it in the Claude app's browser to show
  progress and previews, so it must look right in a narrow embedded pane as well as
  a full browser, and at phone width.
- **The files are the database.** The studio stores nothing of its own. It reads
  `studio.json` files; the contract is in [studio-json.md](studio-json.md).
- **Agents stay free.** They may create any files and folders. Only what a
  `studio.json` declares is shown, kept or cleared. Everything else is never touched.
- **Brand › Project › Reel.** Brands are the accounts you post as (planets in the
  UI), projects are batches or campaigns (moons), reels are single videos. A brand
  is a label, never a folder, so existing work never has to move.
- **FavStash completes the loop.** Its connection status sits highlighted at the top
  right of every screen. When a reel is ready, the studio shows "Schedule with
  FavStash", "Preview" and "Later". The agent asks for a calendar slot, schedules
  only after approval and later checks analytics through FavStash, as the existing
  [publish-and-analyze](../../skills/4-publish-and-learn/publish-and-analyze/SKILL.md)
  skill already does. The studio itself never posts in v0; its buttons hand a ready
  prompt to the agent.
- **It has to be worth filming.** The look is a dark, sci-fi mission control: a
  starfield map with an agent core in the middle, reels in orbit with progress, brand
  planets with progress rings, flowing links and glass panels for stats. When a new
  project starts or an agent works on a reel, it animates: a ripple from the core, a
  card flying out to its brand, a toast, scan lines over reels being edited and
  counters that tick. It stays simple to navigate and honours
  `prefers-reduced-motion`.
- **In-app screens:** Mission control (all brands), Brand (its projects and reels),
  Reel (files, versions, `studio.json`, activity, agent usage, Post it), Storage
  (by brand, by declared folder, safe to free, dry run) and How it works. There is
  no install or conventions screen inside the app.

## Read first

1. [AGENTS.md](../../AGENTS.md): repo rules. Each skill must work alone, so skills
   may write `studio.json` but must never require the studio or its command.
2. [studio-json.md](studio-json.md): the contract.
3. `skills/3-editing/edit-video/lib/paths.mjs` and `scripts/new-edit.mjs`: the
   existing `.favstash-studio/edits/<runId>/` layout and run ids.
4. `skills/3-editing/edit-video/scripts/doctor.mjs`: the health check, with `--json`.
5. The private folder `.dev-private/studio/` in this worktree. It is git-ignored and
   must never be committed:
   - `mockups/`: the approved screens as Design Component files (`.dc.html`).
     Markup lives in `<x-dc>`, `{{name}}` holes are filled from the object that
     `renderVals()` returns, `<sc-for>` repeats and `<sc-if>` branches. Treat them as
     the visual spec for layout, colours, type, copy and animation keyframes.
     `/_blob/<id>` images map to files in `mockups/assets/` (see its README).
   - `machine-facts.md`: Ali's real folders and numbers, for read-only dry runs.

## Build in this order

**M1. Contract.** JSON Schemas for the four kinds in `studio/schema/`, a
dependency-free validator and tests. Invalid or half-written files must never crash
the app.

**M2. The `studio` command** (`studio/bin/studio.mjs`, Node 22, no dependencies):
- `init`: write the workspace `studio.json`
- `new <title> --brand <id> [--project <id>]`: make a reel folder and its `studio.json`
- `stage <stage> [--progress n] [--note text]`, `log <event>`, `select <file>`:
  atomic writes plus a log line
- `scan [--root path]`: **read-only** report of folders, inferred brand, project,
  stage and undeclared space. `scan --write` may add a sidecar `studio.json` only
  where none exists, after showing what it will write. It never edits or moves
  existing files.
- `check`: list files the reel's `studio.json` doesn't cover
- `open`: start the server and print the URL

**M3. Server and UI** (`studio/server/`, `studio/ui/`). Plain Node `http`,
server-sent events and `fs.watch` (with a polling fallback), with static HTML, CSS,
JS modules and SVG; no framework or build step unless you can justify one.
- **System stats:** CPU and load, memory, free disk from `fs.statfs`, and render
  workers. GPU load isn't readable on Apple silicon without admin rights, so don't
  fake it.
- **Agent usage:** read Claude Code logs (`~/.claude/projects/*/*.jsonl`) and Codex
  logs (`~/.codex/sessions/**/*.jsonl`) locally. Deduplicate by message id, cover
  the last 24 hours, show output, cache reads and replies, and match sessions to
  reels. Never send these anywhere.
- **Queue:** the studio's own queue, plus an optional read-only adapter for an
  existing lock directory set in `queue.lockDir`.
- **FavStash status:** detect the FavStash CLI and whether it's signed in (see the
  publish-and-analyze skill's `references/favstash-connection.md`). Never read,
  print or log tokens.
- Live updates reach the page within about a second of a file changing.

**M4. Pack integration.** `new-edit.mjs` also writes a reel `studio.json`.
`edit-video` and `publish-and-analyze` record stages and FavStash post ids in plain
JSON, not through the command. Add a short section to AGENTS.md describing the
contract.

## Rules

- Never delete, move or rename the creator's files. Cleanup in v0 is a dry run only.
- No network calls and no telemetry in v0.
- Works on macOS, Windows and Linux. Use the `path` module, and treat any
  platform-specific probe as optional.
- Keep creator footage, private research and Ali's real data out of Git. Test
  fixtures are synthetic.
- Run `npm test`, `npm run validate` and `git diff --check` before every commit.
  Commit to this branch only. `main` takes changes through a pull request with the
  `check` CI job, and only when Ali says.

## Done for v0

- The scan reads a fixture tree with free-form folders and writes nothing.
- `studio open` renders Mission control, Brand, Reel, Storage and How it works from
  fixtures, close to the mockups, and stays usable at 375 px.
- Changing a fixture's `studio.json` updates the page and plays the right animation.
- Tests cover schema validation, scanning, atomic writes and the event stream.
- One read-only dry run of `studio scan` against Ali's roots listed in
  `machine-facts.md`, with the report saved under `.dev-private/studio/`.

## Out of scope for v0

Real cleanup, posting or scheduling from the UI, syncing to FavStash AI Edit,
starting edits from a phone through Claude Code or Codex hooks, and any hosted
version.

## Open questions for Ali

- Is "FavStash Studio" the final name, and is port 4800 fine?
- Should brand rules live in this pack's workspace or in his studio repo's `brands/`
  files?
- Does the studio ship inside this repo (`npm run studio`) or as its own npm package?
