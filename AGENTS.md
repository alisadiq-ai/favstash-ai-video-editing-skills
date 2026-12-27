# FavStash creator skills

Eighteen skills in four stages of the short-form loop. For a user-requested
installation, follow [INSTALL_FOR_AGENTS.md](INSTALL_FOR_AGENTS.md).

| Stage | Skill | Use it to |
| --- | --- | --- |
| 1 · Research | [find-ideas](skills/1-research/find-ideas/SKILL.md) | Find proven references and choose the next idea |
| 2 · Script | [write-script](skills/2-scripting/write-script/SKILL.md) | Write one or more hooks to test, one shared body and the editor brief |
| 3 · Edit | [edit-video](skills/3-editing/edit-video/SKILL.md) | Cut, caption, sound, motion graphics, safe areas and review: the base for every edit |
| 3 · Edit | [capture-style](skills/3-editing/capture-style/SKILL.md) | Turn reference videos (a reel, a few Shorts, a channel) into a named style `edit-video` can reuse |
| 3 · Edit | [clip-stream](skills/3-editing/clip-stream/SKILL.md) | Find a long stream's or VOD's best moments and cut the kept ones into 9:16 clips for `edit-video` |
| 3 · Style, on camera | [breakout-card](skills/3-styles-on-camera/breakout-card/SKILL.md), [paper-grid](skills/3-styles-on-camera/paper-grid/SKILL.md), [adaptive-glass](skills/3-styles-on-camera/adaptive-glass/SKILL.md), [text-over-footage](skills/3-styles-on-camera/text-over-footage/SKILL.md) | Add exactly one finished look to a reel with the creator or their footage |
| 3 · Style, on camera | [motion-effects](skills/3-styles-on-camera/motion-effects/SKILL.md) | Add named motion effects (kinetic hook, gravity drop, orbit, vertigo, rewind and 28 more) to any edit |
| 3 · Style, animated | [cinematic-3d](skills/3-styles-animated/cinematic-3d/SKILL.md), [animated-explainer](skills/3-styles-animated/animated-explainer/SKILL.md), [product-motion-ads](skills/3-styles-animated/product-motion-ads/SKILL.md) | Make a whole reel with no camera: a 3D scene, a voice-keyed explainer or a product ad |
| 3 · Style, animated | [film-styles](skills/3-styles-animated/film-styles/SKILL.md) | Make a whole reel or a 16:9 YouTube explainer in one of 99 film looks (whiteboard, stick figures, cel anime, newsreel, 3D maps, tilt-shift…) |
| 3 · Style, characters | [cartoon-character](skills/3-styles-characters/cartoon-character/SKILL.md), [3d-character](skills/3-styles-characters/3d-character/SKILL.md), [blender-director](skills/3-styles-characters/blender-director/SKILL.md) | Add a presenter: a lip-synced 2D cartoon (a sample, or the creator's own made with AI), a cute 3D kid, or a Blender 3D sitcom directed from a script |
| 4 · Publish & learn | [publish-and-analyze](skills/4-publish-and-learn/publish-and-analyze/SKILL.md) | Export, cover, variants, scheduling after approval and results |

Each skill installs as its own folder, so it must work alone: keep its helpers,
assets and links inside its own folder and name other skills instead of linking
into them. Styles carry only their look and its builder; everything shared belongs
in `edit-video`. FavStash tools describe their own parameters; don't copy API
details into the skills.

Run `npm test`, `npm run validate` and `git diff --check` after changes.

Keep creator footage, credentials, renders and private research out of Git.
Preserve existing edit folders and source media. Publishing requires approval
for the exact export, caption, destination and time; editing alone does not
authorize it.

## The studio and the creator's brands

This repository is cloned once per machine and kept current, never forked or
copied: `npm run update` pulls new skills and fixes and relinks them, and FavStash
adds saved ideas, scheduling and analytics. Explain it to a person that way. The
creator's own material lives in `brands/`, their private repository inside the
clone, which this repository ignores:

- `brands/<id>/`: one account's rules (`brand.md`), saved styles, own skills and
  channels (`studio.json`). `brands/_house/`: rules every brand shares.
- Precedence, most specific first: the brand, the brands it extends, `_house`, then
  these skills. `npm run brand -- context <id>` lists the files to read.
- **Never edit tracked files for one creator.** A lesson about one account goes in
  its `brand.md`; one that holds for all their brands goes in `_house/rules.md`; one
  that would help anyone becomes a pull request here, without names or numbers.
  `npm run doctor` flags tracked files changed locally.
- `npm run brand -- init` makes `brands/` its own Git repository and turns on the
  leak guard, which blocks commits and pushes carrying a brand's names, handles or
  `private-patterns.txt` terms. `npm run brand -- new <id> --name <name>` adds a
  brand; `npm run brand -- link` makes the studio's and the brands' skills
  discoverable in `.claude/skills` and `.agents/skills`.

## FavStash Studio

For setup and a first edit, follow [First edit](docs/studio/FIRST_EDIT.md).
Use the same local workspace from Claude Code or Codex and open the URL printed
by `npm run studio -- open --workspace <workspace>` in the in-app browser when
available. Studio reads the [studio.json contract](docs/studio/studio-json.md).
Create new runs with the standalone `edit-video` entry point and update its reel
manifest as the work advances. Treat an existing edit with no manifest as
read-only. Record only confirmed FavStash scheduling and publishing outcomes.
