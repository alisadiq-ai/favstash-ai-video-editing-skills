---
description: Open FavStash Studio for this folder in Claude's browser, to watch reels being edited and see the library.
argument-hint: "[workspace folder]"
---

Open FavStash Studio for the creator's workspace and show it in Claude's in-app browser.

1. **Workspace:** use `$ARGUMENTS` when it names a folder, otherwise the current working directory. Use its absolute path as `<workspace>`.
2. **Find the studio:** use `${CLAUDE_PLUGIN_ROOT}/studio/bin/studio.mjs` when that file exists. Otherwise try `<workspace>/.favstash-studio/skills-source/studio/bin/studio.mjs`, then the newest `~/.claude/plugins/cache/*/favstash-video-editing-skills/*/studio/bin/studio.mjs` (or, for an install from before the rename, `~/.claude/plugins/cache/*/favstash-creator-skills/*/studio/bin/studio.mjs`). If none exists, the installed skills predate the studio: say so in one line and offer to update the pack. Node 22 or newer is required.
3. **Start it in the background** (it keeps running), with real absolute paths:

   ```bash
   node "<studio.mjs>" open --workspace "<workspace>"
   ```

   It prints `FavStash Studio · http://localhost:<port>`. If port 4800 is taken it tries the next ones. Studio writes only inside `<workspace>/.favstash-studio/` (its settings and cached thumbnails).
4. **Show it:** open that URL in the in-app browser (the Browser pane in the Claude desktop app). If there is no in-app browser, give the user the URL.
5. **Tell the user in two lines** what they are looking at: **Now** shows reels being made and what needs them; **Library** lists every reel. For an empty workspace, offer the demo (`node "<studio.mjs>" demo`) or a first edit with `$edit-video`.

Studio is read-only for the user's existing folders. Add an old edits folder only when the user asks, with `library <folder>`, and never move, rename or write into it. Scheduling and analytics go through FavStash only after the user says yes.
