# Brands

This folder is yours, not the studio's. Keep it in its own private Git
repository (for example `<your-github-name>-studio-brands`); studio updates never
touch it, and the studio's leak guard keeps its names out of public commits.
The default `.gitignore` keeps each reel's `input/`, `previews/` and `exports/`
folders out of the private backup. Reel manifests and notes can still be tracked.

```text
brands/
  _house/rules.md               rules every brand shares
  _house/private-patterns.txt   words that must never reach a public commit
  _house/styles/<name>/         saved styles any brand may use
  <brand>/studio.json           name, channels, FavStash login, default style
  <brand>/brand.md              voice, look, publishing and lessons
  <brand>/styles/<name>/        the brand's saved styles (capture-style)
  <brand>/skills/<name>/        the brand's own skills (made discoverable by `brand link`)
```

Precedence, most specific first: the brand, the brands it `extends`, `_house`,
then the studio's skills. See which files apply with
`npm run brand -- context <brand>`.
