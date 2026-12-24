# Install FavStash creator skills

Use this guide when the user asks to set up this pack. Install the seventeen skills,
prepare the local editing tools and connect FavStash. Reuse what already works;
ask the user only for a needed workspace choice, system permission or account
sign-in. This setup does not authorize publishing, scheduling or uploads.

Repository: [alisadiq-ai/favstash-ai-video-editing-skills](https://github.com/alisadiq-ai/favstash-ai-video-editing-skills).

## 1. Clone the studio

Detect the current agent, operating system and available package manager. If you
only have hosted chat access, hand these instructions to a local coding agent; do
not report local installation as complete. There are two routes; recommend the
first and explain it that way:

- **The studio (recommended).** Clone once into a lasting folder the user picks
  (for example `~/favstash-studio`) and work inside it: the clone is both `<pack>`
  and `<workspace>`. It stays current with `npm run update` and syncs with
  FavStash; the user's brands live in `brands/`, their own private repository
  (step 6). Never suggest a fork or a one-time copy: both stop getting updates.
  When the user opened you in an empty folder made for this, such as the
  **FavStash videos** folder from FavStash's AI Edit page, that folder is the
  studio: clone into it, so checks run there find the skills.
- **Skills inside an existing project.** When the user wants to keep working in an
  existing creator folder, use `<workspace>/.favstash-studio/skills-source` as
  `<pack>` and install the skills into the project (step 3). Installed copies
  don't update themselves: after `git pull` in `<pack>`, repeat step 3.

Do not use a temporary directory as the lasting installation. Substitute real
absolute paths for `<workspace>` and `<pack>` below. Run commands separately and
inspect failures before continuing.

```bash
git clone https://github.com/alisadiq-ai/favstash-ai-video-editing-skills.git "<pack>"
```

Create the parent directory first. If this repository is already checked out,
reuse that verified checkout instead. If the destination exists, inspect its
remote and working tree; never overwrite an unrelated folder or discard edits.
An inaccessible repository is an access problem: use the user's authorized
checkout/credentials or report the blocker without creating a replacement repo.

## 2. Prepare the local tools

Check Git, Node.js, npm, FFmpeg, FFprobe and yt-dlp before installing anything.
Node must be **22 or newer**. Keep an already-working installation.

Use the existing trusted package manager for missing tools. On macOS with
Homebrew, install only the missing entries from `git`, `node`, `ffmpeg`, `yt-dlp`.
On Linux or Windows, use the system's supported packages or the official
[Node.js](https://nodejs.org/en/download), [FFmpeg](https://ffmpeg.org/download.html)
and [yt-dlp](https://github.com/yt-dlp/yt-dlp#installation) installation routes.
Check the resulting Node version; a distribution's default may be too old.
Request system elevation only if the chosen installation actually requires it.

Run the pack's setup to install its pinned HyperFrames runtime and GSAP locally:

```bash
node "<pack>/skills/3-editing/edit-video/scripts/init-workspace.mjs" --workspace "<workspace>" --install
```

This prepares `.favstash-studio/runtime/`, a B-roll inbox and optional preferences.
It preserves existing preferences and existing HyperFrames or GSAP versions. Keep
this runtime separate from the creator application's dependencies. Use the
official renderer package; no global renderer install or extra style pack is
necessary. The runtime also provides local transcription (`hyperframes
transcribe`), which downloads a Whisper model on first use.
HyperFrames also publishes its own agent skills for composition mechanics, which
`product-motion-ads` reads when present. With the user's OK, install them with
`.favstash-studio/runtime/node_modules/.bin/hyperframes skills`; they install for
the user's AI tools globally, so skip them if the user prefers a project-only setup.

The `paper-grid` and `breakout-card` styles and the duplicate check also use
Python 3. When the creator wants them, install the packages into a virtual
environment or the user's own Python (not system-wide with elevation):
`numpy opencv-python` for breakout-card plates, `pdqhash scipy numpy` for the
duplicate check and, optionally, `playwright` for paper-grid page captures. The
breakout card's built-in person matte compiles with `swiftc` on macOS; elsewhere
it takes a matte video from another tool. `animated-explainer` and
`cartoon-character` need `numpy` for the voice and lip-sync steps, and
`opencv-python` to build a new character. For `capture-style`, install its
[requirements](skills/3-editing/capture-style/requirements.txt) into the same
Python environment so it uses OpenCV 4.x. Skip these when the creator only
needs the other styles.

**The free local voices** are for `animated-explainer`, `film-styles`,
`3d-character` and any reel without the creator's own recording. Don't ask about
voices during setup: the agent asks once, with the brief of the first reel that
needs one, and saves the choice. Install a voice now only when the creator already
wants it. Kokoro, through `hyperframes tts`, needs `numpy kokoro-onnx soundfile`.
Install them into the workspace venv, which `voice.py` and the doctor find on their
own (no environment variable needed):

```bash
python3 -m venv "<workspace>/.favstash-studio/venv"
"<workspace>/.favstash-studio/venv/bin/pip" install numpy kokoro-onnx soundfile
```

On Windows the venv's pip is `.favstash-studio\venv\Scripts\pip.exe`. The first
`hyperframes tts` call downloads the Kokoro model.

Qwen3-TTS takes directions for a more acted read. It is large (4 to 11 GB with its
model, depending on the computer), so install it only when the creator picks it. It goes
into the same venv (Python 3.11 or newer; create it as above if it isn't there):

```bash
"<workspace>/.favstash-studio/venv/bin/python" -m pip install --upgrade pip
"<workspace>/.favstash-studio/venv/bin/python" -m pip install -r "<pack>/skills/3-editing/edit-video/qwen-requirements.txt"
```

The extra step for NVIDIA cards on Windows, and how to choose, direct and hear the
voices, are in `edit-video`'s [voice options](skills/3-editing/edit-video/references/voice.md).

`blender-director` renders in [Blender](https://www.blender.org/download/) 4.2 or newer
(free). Install it only when the creator wants that style; the skill runs it headless
(`blender -b --python …`).

## 3. Install the skills for the current agent

**Studio route:** from the clone, run `npm run brand -- link`. It makes all
seventeen skills, and later the brands' own, discoverable to Claude Code
(`.claude/skills`) and Codex (`.agents/skills`) as links into the clone, so updates
apply in place. Don't also install the plugin or copies for the same folder:
duplicate skills confuse discovery. On Windows without symlink rights, use the
project route's command with the clone as the workspace.

**Project route:** run the [Agent Skills CLI](https://github.com/vercel-labs/skills) **from the creator
workspace**, using the clone as its source. Choose the actual host identifier
(for example `codex`, `claude-code` or `cursor`); inspect CLI help for other hosts.

```bash
npx --yes skills add "<pack>" --agent <agent-id> --skill find-ideas --skill write-script --skill edit-video --skill adaptive-glass --skill paper-grid --skill breakout-card --skill product-motion-ads --skill text-over-footage --skill animated-explainer --skill 3d-character --skill film-styles --skill cartoon-character --skill blender-director --skill motion-effects --skill clip-stream --skill capture-style --skill publish-and-analyze --copy --yes
```

Install for this project by default. Use global scope only if the user asks for
availability across projects. Do not target every installed agent. Verify that
all seventeen skills were installed with their scripts, references and assets
(`edit-video`'s SFX, each style's builder, the fonts, the sample characters). Check `npx skills list --agent <agent-id>` from the same
workspace. If the host needs a reload for discovery, tell the user exactly what
to reload.

## 4. Verify local editing

```bash
node "<pack>/skills/3-editing/edit-video/scripts/doctor.mjs" --workspace "<workspace>" --json --strict
```

Check the report, not just the exit code: Node, npm, FFmpeg, FFprobe, yt-dlp,
HyperFrames and GSAP must each be available for the complete setup (`renderReady`,
`glassReady` and `productMotionAdsReady`). A missing downloader can leave local editing usable but
reference-URL analysis pending. `paperGridReady`, `breakoutCardReady` and
`duplicateCheckReady` report the optional Python pieces. `freeVoiceReady` reports
the free local voice; when the creator wants it and it is false, set up the
workspace venv from step 2.

`qwenVoiceReady` reports Qwen3-TTS the same way. Neither voice is required, so false is
not a problem to fix.

A CLI version check alone does not verify rendering. Use the installed
`.favstash-studio/runtime/node_modules/.bin/hyperframes` executable (on Windows,
its `.cmd` entry). Inspect its `--help` and `render --help`, then render a tiny
local test composition in `.favstash-studio/setup-check/`. Avoid scaffolding
commands that automatically install another library of agent skills. If Chromium
is missing, use the installed renderer's documented browser setup. Keep the
smoke test local and free of personal footage or remote assets.

Probe and fully decode the resulting MP4 with FFprobe/FFmpeg, and inspect its
frames. Report a rendering failure separately from a successful skill install;
do not call the whole setup ready when only packages installed successfully.

## 5. Connect FavStash

First check whether FavStash already works. Discover FavStash tools in the current
session. If present, make a small, authenticated read-only request using their
current schema, such as `get_stash_summary` with no filters. A successful empty
result is valid. Do not import content, create a post or upload a video as a
connection test. If the call succeeds, keep the existing connection and skip to
the account check below. Do not reinstall a configured server merely because this
session has not loaded its tools; distinguish a missing entry, expired sign-in,
pending reload and a service error.

**For Codex and Claude Code, prefer the FavStash CLI.** It signs in through the
browser and includes a local bridge that can upload files from the workspace.
Check `npm view @sketric/favstash-mcp version` first; the commands below need
0.4.0 or newer.

```bash
npm install -g @sketric/favstash-mcp@latest
favstash auth login
favstash setup --agent codex
favstash doctor
```

Use `--agent claude-code` for Claude Code, and `--dry-run` to preview the change.
Install globally, not from a temporary npx cache: setup pins the bridge to the
installed Node and script paths. The user completes sign-in and consent in the
browser; never ask for tokens or passwords in chat. Setup adds only the
`favstash` entry and preserves other servers. `doctor` verifies the authenticated
handshake; the host still needs its own read-only call after a reload. For SSH,
containers and other headless cases, follow the [CLI guide](https://www.favstash.app/cli.md).

Once the media tools from step 4 work, run
`favstash doctor --editing --workspace "<workspace>" --pack "<pack>"` (CLI 0.7.0
or newer). It shows this computer on the user's **AI Edit** page in FavStash,
ready to edit or what's missing, and sends only availability and version
numbers: never paths, names or error text.

**For other hosts,** follow [FavStash's agent install guide](https://www.favstash.app/INSTALL_FOR_AGENTS.md)
and its host-specific remote MCP and OAuth steps. Do not guess one configuration
format for every agent or build a local MCP server. If a host truly requires an
API key, have the user store it in local secret storage, not in chat, the
repository or preferences.

After configuration, reload if needed and repeat the read-only call. If the user
must restart the host, report **configured, awaiting reload** and name the
verification still needed. If the service is unavailable, report that result
without repeatedly changing settings. If the user declines, finish local editing
setup and record the connection as skipped only in local notes.

When the connection works, check `list_connected_social_accounts`. No connected
social account is different from a broken connection: stash access may work while
publishing or analytics needs an account. Show the returned secure setup link
when needed; the user connects providers inside FavStash. Never claim all
platforms are ready from one successful call.

## 6. Set up the creator's brands (studio route)

Run `npm run brand -- init`. It makes `brands/` its own Git repository, ignored by
the studio, and turns on the leak guard. Add a brand for each account the creator
posts as, ideally from `list_connected_social_accounts`:

```bash
npm run brand -- new <id> --name "<display name>" --channels "instagram:@handle,tiktok:@handle"
```

Use `--extends <id>` for a backup or sister account that shares another brand's
rules, and `--account` or `--team` when another FavStash login or a team owns the
channels. Fill each `brand.md` from the creator's answers and recent videos; put
rules all their brands share in `brands/_house/rules.md` and terms that must stay
private in `brands/_house/private-patterns.txt`. Offer a private remote for
`brands/` (for example `<github-name>-studio-brands`) so it's backed up; create it
only with the user's OK.

## 7. Open FavStash Studio

Studio is a local page in this pack that shows what the agent is editing, keeps a
library of every reel and hands finished reels to FavStash. It runs on
`localhost`, makes no network requests and needs nothing beyond Node.

When the agent is Claude Code or Codex, offer to open it. In Claude Code with the
plugin installed, that is `/favstash-creator-skills:studio`. Otherwise start it in
the background and open the printed URL in the in-app browser (or give the user
the URL):

```bash
node "<pack>/studio/bin/studio.mjs" open --workspace "<workspace>"
```

An empty workspace shows a short welcome; `node "<pack>/studio/bin/studio.mjs" demo`
shows reels moving on their own. Studio writes only inside
`<workspace>/.favstash-studio/`. If the user wants to see edits made before
Studio, add each folder read-only with `library <folder>`; never move, rename or
write into those folders. `summary --json` prints counts only.

## 8. Hand off a ready workspace

Report briefly:

- the route (studio clone or project install), where the skills and workspace
  live, and for the studio how it updates (`npm run update`) and where brands live;
- dependency versions and the smoke-render result;
- whether FavStash is verified, pending sign-in/reload, unavailable or skipped,
  and through which route (CLI bridge or remote MCP);
- which free voices are installed, if any, and that the creator picks a voice when
  their first reel without a camera starts;
- whether social accounts are connected, or the exact remaining connection step.
- the FavStash Studio URL, if the user opened it.

Then offer concrete first prompts:

```text
Use $find-ideas to find three proven reels in my niche, then $write-script to
turn the best one into a few hooks to test and a shared body in my voice.
```

```text
Use $edit-video to turn these takes into a reel in the style that fits
(adaptive-glass, paper-grid, breakout-card, product-motion-ads, text-over-footage,
animated-explainer or 3d-character), and show me
the reviewed export before any publishing step.
```

Keep setup separate from creative approval. Do not publish, schedule, upload
creator media or modify remote content during installation.
