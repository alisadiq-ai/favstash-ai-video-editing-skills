# Set up FavStash Studio and make a first reel

Paste this into Claude Code or Codex from the video editing skills checkout.

> Set up FavStash Studio from this checkout following docs/studio/FIRST_EDIT.md. Open it in your in-app browser and help me make my first reel.

## For the agent

1. **Locate the pack and workspace.** Verify the checkout and read its
   [AGENTS.md](../../AGENTS.md). The checkout itself is the studio workspace
   unless the user already works in another creator folder. Ask in one message
   what footage to use, which account it's for and what the first reel should
   communicate. For a reel without a camera, ask in the same message whose voice
   it should have, from `edit-video`'s
   [voice options](../../skills/3-editing/edit-video/references/voice.md). Make that account a brand (`npm run brand -- init`, then
   `npm run brand -- new <id> --name <name> --channels instagram:@handle`) and
   fill its `brand.md` from what the user tells you. Keep source footage in
   place and allocate a new reel for the edit.
2. **Reuse the tools already installed.** Follow [Install the skills](../../INSTALL_FOR_AGENTS.md)
   for project-scoped skill installation and local editing prerequisites.
   Studio itself needs Node.js 22+ and ships with the checkout. Run the existing
   setup script with `--install` to get the pinned HyperFrames and GSAP runtime
   in the selected workspace. Check the existing doctor and run the local
   render smoke test in the install guide. Install optional style tools only
   when the first edit needs them.
3. **Start Studio and make it visible.** From the checkout run the commands
   below, substituting the absolute creator workspace. Run the server in a
   persistent local terminal and verify its printed URL responds. Open that
   URL in the user's in-app browser or preview when the host exposes one,
   otherwise give the localhost link. If port 4800 is in use, `open` moves to
   the next free port (unless you pass `--port`); first check whether a running
   studio already serves this workspace. In Claude Code with the plugin
   installed, `/favstash-creator-skills:studio` does this step. To tour with synthetic data first, run `npm run studio -- demo`
   and stop it before starting the live workspace on the same port.

   ```sh
   npm run studio -- init --workspace "<workspace>"
   npm run studio -- open --workspace "<workspace>"
   ```

4. **Create the first reel.** Use `npm run studio -- new "Reel title" --workspace
   "<workspace>"` once. The printed folder is the edit run. For an existing
   brand or project add `--brand <id>` or `--project <id>`. If the exact session
   ID is available, add `--agent codex` or `--agent claude-code` with
   `--session <id>`. Read the [edit-video skill](../../skills/3-editing/edit-video/SKILL.md)
   and use the requested style. Use the newly created run and write the
   [manifest](studio-json.md) at real milestones. Declare a poster and preview
   export when available. The reel detail opens directly from Show mode
   and plays local previews.
5. **Review the first cut.** Verify the file decodes and follow the edit skill's
   review gates before asking for sign-off. Mark it ready after approval.
   If asked to connect or schedule with FavStash, follow the existing
   [connection guide](../../skills/4-publish-and-learn/publish-and-analyze/references/favstash-connection.md)
   and confirm the export, caption, account, platform and time in the agent
   chat before making any scheduling call.

## How projects are organized

Each account is a brand folder in `brands/` (see the
[contract](studio-json.md#brand)); Studio shows them with their reels. A label in
the workspace's `brands` list still works for matching old folders by name. For a new series or batch, create a project
manifest in a fresh project folder as described in the contract and use its
`id` in each reel. The folder layout remains up to the agent. For a standalone
edit, skip the project field. Use `npm run studio -- scan --root <path>` to
survey existing folders read-only. Studio's Storage screen also runs a dry
scan of declared files. `npm run studio -- summary --json` prints counts only (in progress,
review, ready, scheduled, posted); it reads nothing outside an initialized
workspace.
