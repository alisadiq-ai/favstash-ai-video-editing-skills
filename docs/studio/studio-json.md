# studio.json (draft 0.1)

FavStash Studio is a local app that shows what your agents are making. It never
stores anything of its own: it reads `studio.json` files from your videos folder.

**Agents are free.** Claude Code, Codex or any other agent may create whatever
files and folders it needs. The studio only reads `studio.json` files and the few
paths they point to. Anything a `studio.json` doesn't mention belongs to the agent:
the studio doesn't show it and cleanup never touches it.

There is one file name and four kinds: `workspace`, `brand`, `project` and `reel`.
Every file carries `"schema": "favstash-studio/0.1"`.

## Workspace

`<videos folder>/.favstash-studio/studio.json`, written once by setup.

```json
{
  "kind": "workspace",
  "schema": "favstash-studio/0.1",
  "name": "Edit bay",
  "roots": ["."],
  "brands": [
    {
      "id": "my-show",
      "name": "My Show",
      "color": "#A78BFA",
      "rules": "brands/my-show/brand.md",
      "favstash": { "channels": ["instagram:@myshow", "tiktok:@myshow"] }
    }
  ],
  "disk": { "minFreeGB": 12 },
  "queue": { "lockDir": null },
  "port": 4800
}
```

- `roots`: folders the studio scans for `studio.json` files, relative to the videos
  folder or absolute. Extra roots let existing work show up without moving it.
- `brands`: the accounts you post as. A brand is a label, not a folder: projects and
  reels name their brand by `id`. `rules` points to a Markdown file agents read
  before editing for that brand.
- `queue.lockDir`: optional adapter for an existing render queue. `null` means the
  studio shows its own queue only.
- `brands[].match`: optional words that place an existing folder under this brand
  when one of them appears as a whole word in the folder's name. Without it, the
  brand's `id` is the word.
- `library`: optional folders of edits made before Studio, shown read-only. Studio
  reads names, `README.md`, `edit.json`, `exports/`, `previews/` and
  `reports/publishing/scheduled.json`, guesses brand, project and stage, and never
  writes, moves or renames anything inside them. A missing poster is taken from the
  final video into Studio's own cache. `brand` is the default for folders no brand
  word matches, and `depth` (default 3) is how many folder levels it looks down.

```json
"library": [{ "path": "/Users/me/Videos/old-edits", "label": "Old edits", "brand": "me" }]
```

Add one without editing JSON: `npm run studio -- library <folder> --brand <id>`.

## Brand

A brand is an account the creator posts as. Its rules, saved styles and channels
live in `brands/<id>/` (the creator's own private repository, never the studio's),
made with `npm run brand -- new <id> --name <name>`:

```json
{
  "kind": "brand",
  "schema": "favstash-studio/0.1",
  "id": "my-show-backup",
  "name": "My Show backup",
  "extends": "my-show",
  "rules": "brand.md",
  "defaultStyle": "punchy-talker",
  "references": { "creators": ["@someone-to-learn-from"], "collections": ["Hooks"] },
  "favstash": { "account": "personal", "channels": ["instagram:@myshow_backup"] },
  "updatedAt": "2026-11-27T09:39:52Z"
}
```

- `extends`: inherit another brand's rules, styles, default style and FavStash
  login; this brand's own values win. Channels are never inherited.
- `favstash.account` / `teamId`: which login or shared team owns the channels, for
  a creator with more than one.
- Agents read `brand.md`, then the brands it extends, then `brands/_house/rules.md`
  (rules every brand shares); `npm run brand -- context <id>` lists them.

Studio shows folder brands next to the workspace's `brands` labels; a folder's
descendants inherit its brand ID when they have no explicit brand.

## Project

Any folder. A project groups reels with one goal: a batch, a series or a campaign.

```json
{
  "kind": "project",
  "schema": "favstash-studio/0.1",
  "id": "my-show-week-12",
  "title": "Week 12",
  "brand": "my-show",
  "goal": "Eight desk-series reels",
  "status": "active",
  "createdAt": "2026-11-27T08:00:00Z",
  "updatedAt": "2026-11-27T09:39:52Z"
}
```

`status`: `active`, `paused`, `done` or `archived`.

## Reel

Any folder, usually inside its project's folder. One finished video and its versions.

```json
{
  "kind": "reel",
  "schema": "favstash-studio/0.1",
  "id": "three-hooks",
  "title": "Three hooks for one demo",
  "brand": "my-show",
  "project": "my-show-week-12",
  "format": "9:16",
  "stage": "render",
  "progress": 0.62,
  "note": "frame 1302/2100",
  "poster": "previews/poster.jpg",
  "final": null,
  "versions": [
    { "file": "exports/v02.mp4", "note": "Hook drags, cut the first 0.8 s" }
  ],
  "agent": { "app": "claude-code", "session": "7c2e41f0" },
  "storage": {
    "keep": ["hf/", "script.md", "exports/final.mp4"],
    "clearable": ["work/", "renders/", "previews/"]
  },
  "favstash": {
    "status": "not-scheduled",
    "postIds": [],
    "scheduledFor": null,
    "channels": []
  },
  "updatedAt": "2026-11-27T09:39:52Z"
}
```

| Field | Rule |
| --- | --- |
| `stage` | `brief`, `script`, `storyboard`, `edit`, `render`, `review`, `ready`, `scheduled`, `posted` or `archived` |
| `progress` | 0 to 1 within the current stage |
| `poster`, `final`, `versions[].file`, `storage` | Paths relative to the reel folder; they must stay inside it |
| `storage.keep` | Never cleared. It wins when a path is in both lists |
| `storage.clearable` | May be cleared once `favstash.status` is `posted` and the creator confirms |
| `favstash.status` | `not-scheduled`, `scheduled` or `posted`, set by the agent after a FavStash call after confirmation (Studio reads the result locally) |
| `agent.session` | Lets the studio match token use from local Claude Code or Codex logs to this reel |

Who moves each stage: the agent writes `brief` to `review`; `ready` means the
creator approved a final; `scheduled` and `posted` come from FavStash.

## Hierarchy

The studio builds Brand › Project › Reel from the `brand` and `project` fields
first. When a field is missing, it inherits from the nearest parent folder that has
a `studio.json`. A reel with neither shows under "Unsorted".

## Activity log (optional)

Agents may append one JSON line per event to `studio.log.ndjson` next to a
`studio.json`. The studio uses it for the live feed and for the "new project" and
"agent working" animations.

```json
{"t":"2026-11-27T09:39:52Z","agent":"claude-code","session":"7c2e41f0","event":"progress","stage":"render","progress":0.62,"note":"frame 1302/2100"}
```

`event`: `created`, `stage`, `progress`, `version`, `approved`, `scheduled`, `posted` or `note`.

## Writing the files

- Write atomically: write a temporary file in the same folder, then rename it over
  `studio.json`. The studio keeps the last valid version when it reads a broken one.
- The contract must work without any tool: plain JSON plus an appended line. A
  `studio` command can make it easier, but skills must not depend on it, because
  each skill installs and works on its own.
- Never move or rename an agent's files to satisfy the studio; point to them instead.
