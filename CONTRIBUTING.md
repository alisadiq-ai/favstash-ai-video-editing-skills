# Contributing

Keep the pack to the creator loop: research, scripting, one editing base with a
few finished styles, and publishing. Improve judgment with concrete lessons from
real videos. Prefer a sharper rule in an existing skill over a new skill.

- **A new style** must be a distinct finished look, tested on real footage, with a
  preview image in `assets/previews/`. It lives on its shelf, `skills/3-styles-on-camera/`, `skills/3-styles-animated/` or `skills/3-styles-characters/`, in `<name>/`
  with its own builder and assets, and relies on `edit-video` for everything shared.
- **A new film look** is one `STYLE.md` in `skills/3-styles-animated/film-styles/styles/<group>/<name>/`,
  shaped like the others (both formats under `## Formats`, sections 1 onwards, a
  `Build` section). Run `npm run film-index` to add it to the index and the README.
- **Every skill works when installed alone.** Keep helpers, assets and Markdown
  links inside the skill's folder; refer to other skills by name. Root scripts are
  maintainer tools.
- **Don't duplicate FavStash's API.** The MCP tools describe their own parameters;
  skills say when FavStash helps, not how each call works.

```bash
npm test
npm run validate
git diff --check
```

Validation checks skill discovery, names, metadata, local links (including the
installed-alone rule) and bundled SFX. It doesn't establish editing quality: try
real footage, inspect the encoded cut and record remaining limitations. For a
change to a style builder, run its example build, `hyperframes check` and a short
render in a temporary workspace.

Working from a studio clone with your own `brands/`? The leak guard checks each
commit and push for your brands' names; `npm run leak-guard` audits every tracked
file. Lessons go upstream generic: the rule, not the account it came from.

Contribute only original or redistribution-compatible assets with source, license,
required attribution and checksums. Don't include creator footage (other than
approved preview images), private fonts, credentials, renders or libraries that
setup can install. Keep examples generic: no real creators' results presented as
facts. `.favstash-studio/` and `.dev-private/` stay ignored; required public
attribution belongs in [third-party notices](THIRD_PARTY_NOTICES.md).

## Pull requests and releases

`main` is protected: changes land through a pull request once CI passes. Every
merge to `main` is picked up by the Claude plugin directory and, after its checks,
reaches people who installed the plugin, so treat a merge as a release. For a
release, raise `version` in both `package.json` and `.claude-plugin/plugin.json`
(`npm run validate` fails if they differ).
