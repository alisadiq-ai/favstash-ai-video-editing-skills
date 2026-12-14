<p align="center">
  <a href="https://www.favstash.app/?utm_source=github&utm_medium=referral&utm_campaign=creator-skills-global-q4&utm_content=readme-logo">
    <img src=".claude-plugin/icon.png" alt="FavStash" width="88" />
  </a>
</p>

<h1 align="center">FavStash Video Editing Skills</h1>

<p align="center">
  <strong>Turn Claude Code or Codex into a video studio.</strong><br />
  Tell your agent what you want, and it makes and posts the whole video on your machine:<br />
  Reels, TikToks, Shorts and YouTube explainers. Free and open source.
</p>

<p align="center">
  <a href="https://github.com/alisadiq-ai/favstash-ai-video-editing-skills/stargazers"><img src="https://img.shields.io/github/stars/alisadiq-ai/favstash-ai-video-editing-skills?style=flat&color=8b5cf6&label=stars" alt="GitHub stars" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-3b82f6" alt="License: Apache 2.0" /></a>
  <img src="https://img.shields.io/badge/skills-17-6366f1" alt="17 skills" />
  <img src="https://img.shields.io/badge/film%20looks-99-ec4899" alt="99 film looks" />
</p>

<p align="center">
  <br />
  <a href="#install"><img src="assets/readme/button-install.svg" alt="Install" height="56" /></a>
  &nbsp;
  <a href="skills/3-styles-animated/film-styles/styles/README.md"><img src="assets/readme/button-film-looks.svg" alt="Browse all 99 film looks" height="56" /></a>
  <br /><br />
</p>

<p align="center">
  <a href="https://alisadiq-ai.github.io/favstash-ai-video-editing-skills/">Website</a>
  ·
  <a href="#studio">Studio</a>
  ·
  <a href="#pick-a-style">Pick a style</a>
  ·
  <a href="#clip-a-stream">Clip a stream</a>
  ·
  <a href="#capture-a-style">Capture a style</a>
  ·
  <a href="#voices">Voices</a>
  ·
  <a href="#the-creator-loop">Creator loop</a>
  ·
  <a href="#privacy">Privacy</a>
  ·
  <a href="#faq">FAQ</a>
  ·
  <a href="https://www.favstash.app/?utm_source=github&utm_medium=referral&utm_campaign=creator-skills-global-q4&utm_content=readme-nav">FavStash</a>
</p>

<p align="center"><strong>Works with your agent:</strong></p>
<p align="center">
  <img src="https://img.shields.io/badge/Claude%20Code-D97757?style=for-the-badge&logo=claude&logoColor=white" alt="Claude Code" />
  <img src="https://img.shields.io/badge/Codex-111111?style=for-the-badge" alt="Codex" />
  <img src="https://img.shields.io/badge/Cursor-111111?style=for-the-badge&logo=cursor&logoColor=white" alt="Cursor" />
  <img src="https://img.shields.io/badge/any%20skills--aware%20agent-6b7280?style=for-the-badge" alt="Any skills-aware agent" />
</p>

<p align="center"><strong>Publish with <a href="https://www.favstash.app/?utm_source=github&utm_medium=referral&utm_campaign=creator-skills-global-q4&utm_content=readme-publish-row">FavStash</a> to:</strong></p>
<p align="center">
  <img src="https://img.shields.io/badge/Instagram-E4405F?style=for-the-badge&logo=instagram&logoColor=white" alt="Instagram" />
  <img src="https://img.shields.io/badge/TikTok-000000?style=for-the-badge&logo=tiktok&logoColor=white" alt="TikTok" />
  <img src="https://img.shields.io/badge/YouTube-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="YouTube" />
  <img src="https://img.shields.io/badge/LinkedIn-0A66C2?style=for-the-badge" alt="LinkedIn" />
</p>

<br />

<p align="center">
  <a href="#pick-a-style"><img src="assets/hero-styles.jpg" alt="Ten looks, every frame made by an agent in code: an animated explainer, a 3D Blender sitcom scene, 99 film looks, a cartoon of the pack's creator, a product ad, a 3D In this town story reel, a 16-bit pixel RPG battle, a Blender cartoon and two talking-head styles" /></a>
</p>

<a id="studio"></a>

## 🛰️ FavStash Studio UI

**See and manage every edit in one place.** Studio is a dashboard on your own
computer. It opens in the in-app browser of Claude Code or Codex and follows the
work live from your folders, from brief and script to edit, render and review.

<p align="center">
  <a href="docs/studio/FIRST_EDIT.md"><img src="assets/studio/favstash-studio-show-mode.webp" alt="FavStash Studio Show mode, a map of the studio on sample data: the studio in the middle, ten brands around it, each brand's projects, and every video on the outer ring with a ring that shows its stage" /></a>
  <br />
  <sub><b>Show mode</b>, on sample data: your studio in the middle, then each brand, its projects and every video.
  The ring round a video shows where it is: blue while it's being made, pink when it needs your review,
  green when it's done. The glowing ones are being edited by an agent right now.</sub>
</p>

<table>
  <tr>
    <td width="50%" valign="top"><img src="assets/studio/favstash-studio-now.webp" alt="FavStash Studio Now view: the latest reels in progress with their brand, project, stage, agent and progress" /><br /><b>Now</b>: every reel in the works, what the agent is doing and what needs you.</td>
    <td width="50%" valign="top"><img src="assets/studio/favstash-studio-reel-review.webp" alt="Reviewing a reel in FavStash Studio: the first cut, its stage, its versions and buttons to approve it or ask for changes" /><br /><b>Review</b>: watch the cut, then approve it or ask for changes.</td>
  </tr>
</table>

- **Show mode** puts that map on a second screen. Hover a brand or project to follow its branch, or open any video from it.
- **Library** keeps every reel you've made, by brand and status. **Storage** shows what can be cleared once a post is live.
- **Private**: it runs on localhost, only reads your folders and never deletes anything itself.

Try the demo in your checkout (Node.js 22+):

```bash
npm run studio -- demo
```

### Make it your studio

The [plugin](#install) is the quick start. To run several brands, clone this repository once
and work inside it instead: it becomes your studio. It keeps
getting new skills, styles and fixes (`npm run update`), and it syncs with
[FavStash](https://www.favstash.app/?utm_source=github&utm_medium=referral&utm_campaign=creator-skills-global-q4&utm_content=readme-studio)
for saved ideas, scheduling and results. Don't fork it or copy the skills out: a
fork or a copy stops getting updates.

Your own material lives in `brands/`, a private repository of yours inside the
studio. Updates never touch it, and a leak guard keeps its names out of anything
you contribute back.

```text
brands/
  _house/rules.md        rules all your brands share
  my-show/brand.md       one account's voice, look, publishing rules and lessons
  my-show/studio.json    its channels and the FavStash login that posts them
  my-show/styles/        styles you saved with capture-style
```

A brand's rules win over your house rules, which win over the studio's.

Open the checkout in Claude Code or Codex and paste:

> Set up FavStash Studio from this checkout following docs/studio/FIRST_EDIT.md. Open it in your in-app browser and help me make my first reel.

See the [first-edit guide](docs/studio/FIRST_EDIT.md) for setup.

## ✨ What you get

No camera, no video model, no stock footage and no extra subscription: it runs on the Claude Code or Codex plan you already have.

- 🎬 **99 film looks**: whiteboard, stick figures, cel anime, manga, newsreel, 3D maps, tilt-shift, risograph and more. Each is a full style guide: layout, type, motion, camera, sound and the first frame.
- 📺 **Reels and YouTube**: every look comes as a 9:16 reel and a 16:9 explainer in chapters.
- 🧸 **Characters**: a chibi 3D kid, a Blender sitcom your agent directs from a script, or a lip-synced cartoon of you made from a few photos.
- 🎙️ **Free voices**: your own recording, a free local voice, or ElevenLabs, with every word timed.
- ✂️ **Clip your streams**: hand it a four-hour VOD or a live link; it finds the best moments and cuts them into 9:16 clips.
- 🎯 **Your own styles**: show it a few reels or a channel you like; it saves their editing style under a name and edits your footage that way.
- 🛰️ **Watch it happen**: [FavStash Studio](#studio) shows every reel your agents are making, live on your computer.
- 🔁 **The whole loop**: find proven ideas, write the script, edit, then publish and learn with [FavStash](https://www.favstash.app/?utm_source=github&utm_medium=referral&utm_campaign=creator-skills-global-q4&utm_content=readme-features).

<a id="install"></a>

## ⚡ Install

**Claude Code: two commands.** In your terminal:

```bash
claude plugin marketplace add alisadiq-ai/favstash-ai-video-editing-skills
claude plugin install favstash-video-editing-skills@favstash
```

Restart Claude Code in a folder for your videos and type `/favstash-video-editing-skills:setup`.
It installs the media tools your videos need, renders a test video and connects FavStash; you only
sign in. Then ask for a video in one sentence:

> Make a 30-second reel in the **Whiteboard** style about how a credit score works.

<details>
<summary>Update or uninstall</summary>

Update, then restart Claude Code:

```bash
claude plugin marketplace update favstash && claude plugin update favstash-video-editing-skills@favstash
```

To update by itself: in Claude Code, type `/plugin`, open **Marketplaces**, pick **favstash** and turn on
auto-update (marketplaces other than Anthropic's don't update on their own until you do).

Uninstall:

```bash
claude plugin uninstall favstash-video-editing-skills@favstash
```

Your videos, brands and `.favstash-studio/` folders stay where they are.

</details>

**Codex, Cursor or another agent: one prompt.** Paste this into your coding agent. It clones the
studio, installs all seventeen skills and the media tools they need, renders a test video and
connects FavStash. You only sign in.

```text
Set up FavStash Studio for my short-form workflow.
Clone https://github.com/alisadiq-ai/favstash-ai-video-editing-skills into a
folder I'll keep as my studio, and follow:
https://raw.githubusercontent.com/alisadiq-ai/favstash-ai-video-editing-skills/main/INSTALL_FOR_AGENTS.md

Install all seventeen skills and the local media tools they need in my workspace.
Check whether FavStash is connected; if not, connect it with the FavStash CLI
(Codex or Claude Code) or guide me through sign-in. Verify the setup, then tell
me how to start my first reel.
```

<sub>Already on FavStash? **AI Edit** in the app has this setup prompt too, then shows each of your computers: ready to edit, or what's missing.<br />Prefer to do it yourself? See [other ways to install](#other-ways-to-install): `npx skills`, and more about the plugin.</sub>

<a id="pick-a-style"></a>

## 🎬 Pick a style

[`edit-video`](skills/3-editing/edit-video/SKILL.md) is the base for every edit: the cut, captions, voice, sound and review. Add one style on top. The styles sit on three shelves.

### No camera: fully animated

<table><tr>
<td width="33%" valign="top" align="center"><a href="skills/3-styles-animated/film-styles/SKILL.md"><img src="assets/previews/tiles/film-styles.jpg" width="100%" alt="Film styles: a sampler of whiteboard, chalkboard, newsreel, pixel RPG, risograph, blueprint and more"></a><br><b><a href="skills/3-styles-animated/film-styles/SKILL.md">film-styles</a></b><br><sub>99 film looks for reels and YouTube. Name one, bring a story.</sub></td>
<td width="33%" valign="top" align="center"><a href="skills/3-styles-animated/animated-explainer/SKILL.md"><img src="assets/previews/tiles/animated-explainer.jpg" width="100%" alt="Animated explainer: one hero card per beat with the spoken line lit word by word"></a><br><b><a href="skills/3-styles-animated/animated-explainer/SKILL.md">animated-explainer</a></b><br><sub>A reel keyed to the voice, one hero card per beat.</sub></td>
<td width="33%" valign="top" align="center"><a href="skills/3-styles-animated/product-motion-ads/SKILL.md"><img src="assets/previews/tiles/product-motion-ads.jpg" width="100%" alt="Product motion ads: a hook over the product's phone screen"></a><br><b><a href="skills/3-styles-animated/product-motion-ads/SKILL.md">product-motion-ads</a></b><br><sub>A motion ad built from your own product.</sub></td>
</tr></table>

### Characters: a presenter for any reel

<table><tr>
<td width="33%" valign="top" align="center"><a href="skills/3-styles-characters/cartoon-character/SKILL.md"><img src="assets/previews/tiles/cartoon-character.jpg" width="100%" alt="Cartoon character: a cartoon of Ali, who made this pack"></a><br><b><a href="skills/3-styles-characters/cartoon-character/SKILL.md">cartoon-character</a></b><br><sub>A lip-synced cartoon of you, made from a few photos.</sub></td>
<td width="33%" valign="top" align="center"><a href="skills/3-styles-characters/3d-character/SKILL.md"><img src="assets/previews/tiles/3d-character.jpg" width="100%" alt="3D character: a chibi girl waving on a pastel stage"></a><br><b><a href="skills/3-styles-characters/3d-character/SKILL.md">3d-character</a></b><br><sub>A chibi 3D presenter, camera cuts on the words.</sub></td>
<td width="33%" valign="top" align="center"><a href="skills/3-styles-characters/blender-director/SKILL.md"><img src="assets/previews/tiles/blender-director.jpg" width="100%" alt="Blender director: two characters at a night desk lit by a lamp and the city"></a><br><b><a href="skills/3-styles-characters/blender-director/SKILL.md">blender-director</a></b><br><sub>A narrated 3D episode built in Blender from code.</sub></td>
</tr></table>

### On camera: you, or your footage

<table><tr>
<td width="20%" valign="top" align="center"><a href="skills/3-styles-on-camera/breakout-card/SKILL.md"><img src="assets/previews/tiles/breakout-card.jpg" width="100%" alt="Breakout card: a dark card with a one-word caption above the speaker"></a><br><b><a href="skills/3-styles-on-camera/breakout-card/SKILL.md">breakout-card</a></b><br><sub>Your head breaks out of a card.</sub></td>
<td width="20%" valign="top" align="center"><a href="skills/3-styles-on-camera/paper-grid/SKILL.md"><img src="assets/previews/tiles/paper-grid.jpg" width="100%" alt="Paper grid: a white grid pane with an animated UI card above the speaker"></a><br><b><a href="skills/3-styles-on-camera/paper-grid/SKILL.md">paper-grid</a></b><br><sub>One animated UI per line.</sub></td>
<td width="20%" valign="top" align="center"><a href="skills/3-styles-on-camera/adaptive-glass/SKILL.md"><img src="assets/previews/tiles/adaptive-glass.jpg" width="100%" alt="Adaptive glass: glass panels with real proof above the speaker"></a><br><b><a href="skills/3-styles-on-camera/adaptive-glass/SKILL.md">adaptive-glass</a></b><br><sub>Proof in glass panels.</sub></td>
<td width="20%" valign="top" align="center"><a href="skills/3-styles-on-camera/motion-effects/SKILL.md"><img src="assets/previews/tiles/motion-effects.jpg" width="100%" alt="Motion effects: a kinetic hook behind the speaker"></a><br><b><a href="skills/3-styles-on-camera/motion-effects/SKILL.md">motion-effects</a></b><br><sub>33 named effects.</sub></td>
<td width="20%" valign="top" align="center"><a href="skills/3-styles-on-camera/text-over-footage/SKILL.md"><img src="assets/previews/tiles/text-over-footage.jpg" width="100%" alt="Text over footage: one line of text over matching B-roll"></a><br><b><a href="skills/3-styles-on-camera/text-over-footage/SKILL.md">text-over-footage</a></b><br><sub>One line over B-roll.</sub></td>
</tr></table>

<a id="film-looks"></a>

## 🎞️ 99 film looks, for Reels and YouTube

[![The same looks in 16:9 for YouTube: a stick-figure explainer, a tablet sketch, a 3D map explainer, an isometric infographic, a sketchnote and a line-art cutaway](assets/previews/youtube-explainers.jpg)](skills/3-styles-animated/film-styles/SKILL.md)

Every look makes a 9:16 reel and a 16:9 YouTube explainer: 2–8 minutes in chapters, a hook in the first ten seconds, a re-hook every half minute and a thumbnail frame. For YouTube, start with Whiteboard, Stick-figure, Tablet Sketch, Sketchnote, Scale Zoom, 3D Map Explainer, Isometric Infographic, Line-Art Cutaway or Data Storytelling. The [style index](skills/3-styles-animated/film-styles/styles/README.md) says what each look is good for.

<details>
<summary><b>See all 99 looks by group</b></summary>

<!-- film-looks:start -->
| Group | Looks |
| --- | --- |
| Edit & documentary | [1920s Newsreel](skills/3-styles-animated/film-styles/styles/01-edit-documentary/newsreel/STYLE.md), [Broadcast News Package](skills/3-styles-animated/film-styles/styles/01-edit-documentary/news-package/STYLE.md), [Caption News](skills/3-styles-animated/film-styles/styles/01-edit-documentary/caption-news/STYLE.md), [Constructivist Montage](skills/3-styles-animated/film-styles/styles/01-edit-documentary/kino-montage/STYLE.md), [Live Countdown Split-screen](skills/3-styles-animated/film-styles/styles/01-edit-documentary/countdown/STYLE.md), [Sports Telestrator](skills/3-styles-animated/film-styles/styles/01-edit-documentary/telestrator/STYLE.md), [Time-lapse Symphony](skills/3-styles-animated/film-styles/styles/01-edit-documentary/city-symphony/STYLE.md), [Visual Investigation](skills/3-styles-animated/film-styles/styles/01-edit-documentary/visual-investigation/STYLE.md) |
| Painting & illustration | [Colored-Pencil Science Illustration](skills/3-styles-animated/film-styles/styles/02-painting/colored-pencil/STYLE.md), [Crayon Picture Book](skills/3-styles-animated/film-styles/styles/02-painting/crayon-book/STYLE.md), [Impasto Oil Painting](skills/3-styles-animated/film-styles/styles/02-painting/impasto/STYLE.md), [Urban Sketch · Pen & Wash](skills/3-styles-animated/film-styles/styles/02-painting/urban-sketch/STYLE.md), [Watercolor Brush](skills/3-styles-animated/film-styles/styles/02-painting/watercolor/STYLE.md) |
| Sketch & board | [Chalkboard](skills/3-styles-animated/film-styles/styles/03-sketch-board/chalkboard/STYLE.md), [Marker on Paper](skills/3-styles-animated/film-styles/styles/03-sketch-board/marker-paper/STYLE.md), [One-line Drawing](skills/3-styles-animated/film-styles/styles/03-sketch-board/one-line/STYLE.md), [Sketchnote](skills/3-styles-animated/film-styles/styles/03-sketch-board/sketchnote/STYLE.md), [Stick-figure Explainer](skills/3-styles-animated/film-styles/styles/03-sketch-board/stick-explainer/STYLE.md), [Tablet Sketch Explainer](skills/3-styles-animated/film-styles/styles/03-sketch-board/ipad-sketch/STYLE.md), [Whiteboard Explainer](skills/3-styles-animated/film-styles/styles/03-sketch-board/whiteboard/STYLE.md) |
| Traditional crafts | [Chinese Ink Wash](skills/3-styles-animated/film-styles/styles/04-traditional-crafts/ink-wash/STYLE.md), [Gilded Illumination](skills/3-styles-animated/film-styles/styles/04-traditional-crafts/gilded-illumination/STYLE.md), [Paper-cut Lightbox](skills/3-styles-animated/film-styles/styles/04-traditional-crafts/paper-lantern/STYLE.md), [Red Paper-cut](skills/3-styles-animated/film-styles/styles/04-traditional-crafts/papercut-red/STYLE.md), [Shadow Puppetry](skills/3-styles-animated/film-styles/styles/04-traditional-crafts/shadow-puppet/STYLE.md), [Stained Glass](skills/3-styles-animated/film-styles/styles/04-traditional-crafts/stained-glass/STYLE.md), [Ukiyo-e](skills/3-styles-animated/film-styles/styles/04-traditional-crafts/ukiyoe/STYLE.md) |
| Print | [Copperplate Engraving](skills/3-styles-animated/film-styles/styles/05-print/engraving/STYLE.md), [Halftone Dossier](skills/3-styles-animated/film-styles/styles/05-print/halftone-dossier/STYLE.md), [Pop Art](skills/3-styles-animated/film-styles/styles/05-print/pop-art/STYLE.md), [Printed Long Take](skills/3-styles-animated/film-styles/styles/05-print/printed-long-take/STYLE.md), [Risograph Print](skills/3-styles-animated/film-styles/styles/05-print/risograph/STYLE.md), [Silkscreen Travel Poster](skills/3-styles-animated/film-styles/styles/05-print/silkscreen-poster/STYLE.md), [Vintage Engraving Collage](skills/3-styles-animated/film-styles/styles/05-print/vintage-collage/STYLE.md), [Woodcut Print](skills/3-styles-animated/film-styles/styles/05-print/woodcut/STYLE.md) |
| Graphic & type | [60s Spy Title Sequence](skills/3-styles-animated/film-styles/styles/06-graphic-type/spy-titles/STYLE.md), [Art Deco](skills/3-styles-animated/film-styles/styles/06-graphic-type/art-deco/STYLE.md), [Bauhaus Shapes](skills/3-styles-animated/film-styles/styles/06-graphic-type/bauhaus-shapes/STYLE.md), [Pictogram Motion](skills/3-styles-animated/film-styles/styles/06-graphic-type/pictogram-motion/STYLE.md), [Scale Zoom Explainer](skills/3-styles-animated/film-styles/styles/06-graphic-type/flat-space-explainer/STYLE.md), [Silhouette Rhythm](skills/3-styles-animated/film-styles/styles/06-graphic-type/silhouette-rhythm/STYLE.md), [Swiss Motion Graphics](skills/3-styles-animated/film-styles/styles/06-graphic-type/swiss-motion/STYLE.md), [Text Flash Cuts](skills/3-styles-animated/film-styles/styles/06-graphic-type/text-flash-cuts/STYLE.md) |
| Line diagrams | [Assembly-Line Diagram](skills/3-styles-animated/film-styles/styles/07-line-diagrams/assembly-line-diagram/STYLE.md), [Blueprint](skills/3-styles-animated/film-styles/styles/07-line-diagrams/blueprint/STYLE.md), [Color-Coded Mechanism](skills/3-styles-animated/film-styles/styles/07-line-diagrams/precise-mechanism/STYLE.md), [Exploded Teardown](skills/3-styles-animated/film-styles/styles/07-line-diagrams/teardown/STYLE.md), [Instruction Manual Art](skills/3-styles-animated/film-styles/styles/07-line-diagrams/instruction-manual/STYLE.md), [Isometric Infographic](skills/3-styles-animated/film-styles/styles/07-line-diagrams/iso-infographic/STYLE.md), [Line-Art Cutaway](skills/3-styles-animated/film-styles/styles/07-line-diagrams/hardcore-info/STYLE.md), [Pen Plotter](skills/3-styles-animated/film-styles/styles/07-line-diagrams/pen-plotter/STYLE.md) |
| Cartoons | [1930s Rubber Hose Cartoon](skills/3-styles-animated/film-styles/styles/08-cartoons/rubber-hose/STYLE.md), [80s Cel Anime](skills/3-styles-animated/film-styles/styles/08-cartoons/cel-anime-80s/STYLE.md), [Comic History Cartoon](skills/3-styles-animated/film-styles/styles/08-cartoons/comic-history/STYLE.md), [Manga Panels](skills/3-styles-animated/film-styles/styles/08-cartoons/manga-panels/STYLE.md), [Mid-century Cartoon](skills/3-styles-animated/film-styles/styles/08-cartoons/midcentury-toon/STYLE.md), [Sci-Fi Sitcom Toon](skills/3-styles-animated/film-styles/styles/08-cartoons/scifi-toon/STYLE.md) |
| Games | [16-bit Pixel RPG](skills/3-styles-animated/film-styles/styles/09-games/pixel-rpg/STYLE.md), [Game Show Flat](skills/3-styles-animated/film-styles/styles/09-games/game-show/STYLE.md), [HD-2D](skills/3-styles-animated/film-styles/styles/09-games/hd-2d/STYLE.md), [Microgame Frenzy](skills/3-styles-animated/film-styles/styles/09-games/microgame/STYLE.md) |
| Film & tape | [1920s Silent Film](skills/3-styles-animated/film-styles/styles/10-film-tape/silent-film/STYLE.md), [ASCII / CRT Terminal](skills/3-styles-animated/film-styles/styles/10-film-tape/ascii-crt/STYLE.md), [Double Exposure](skills/3-styles-animated/film-styles/styles/10-film-tape/double-exposure/STYLE.md), [Liminal Found Footage](skills/3-styles-animated/film-styles/styles/10-film-tape/backrooms/STYLE.md), [Scratch Film](skills/3-styles-animated/film-styles/styles/10-film-tape/scratch-film/STYLE.md) |
| Screens & interfaces | [1-bit Dither](skills/3-styles-animated/film-styles/styles/11-screens/one-bit-dither/STYLE.md), [Dark Tech Keynote](skills/3-styles-animated/film-styles/styles/11-screens/dark-keynote/STYLE.md), [Desktop Flythrough](skills/3-styles-animated/film-styles/styles/11-screens/desktop-flythrough/STYLE.md), [Living Screencast](skills/3-styles-animated/film-styles/styles/11-screens/living-screencast/STYLE.md), [Sci-fi Hologram HUD](skills/3-styles-animated/film-styles/styles/11-screens/hologram-hud/STYLE.md), [Spreadsheet Film](skills/3-styles-animated/film-styles/styles/11-screens/spreadsheet/STYLE.md) |
| Light & lines | [Circuit Board](skills/3-styles-animated/film-styles/styles/12-light-lines/circuit-board/STYLE.md), [Firefly Pointillism](skills/3-styles-animated/film-styles/styles/12-light-lines/firefly-pointillism/STYLE.md), [Flow-field Wind Lines](skills/3-styles-animated/film-styles/styles/12-light-lines/flow-field/STYLE.md), [Neon Tubes](skills/3-styles-animated/film-styles/styles/12-light-lines/neon-tubes/STYLE.md), [Oscilloscope Math](skills/3-styles-animated/film-styles/styles/12-light-lines/oscilloscope-math/STYLE.md) |
| 3D & miniature | [Brick Toy](skills/3-styles-animated/film-styles/styles/13-3d-miniature/brick-toy/STYLE.md), [Crayon World 3D](skills/3-styles-animated/film-styles/styles/13-3d-miniature/crayon-world/STYLE.md), [Glass Product Render](skills/3-styles-animated/film-styles/styles/13-3d-miniature/glass-product/STYLE.md), [Isometric Picture Book](skills/3-styles-animated/film-styles/styles/13-3d-miniature/isometric-picture-book/STYLE.md), [Low-poly Isometric Island](skills/3-styles-animated/film-styles/styles/13-3d-miniature/lowpoly-island/STYLE.md), [Memphis Diorama](skills/3-styles-animated/film-styles/styles/13-3d-miniature/memphis-diorama/STYLE.md), [Paper Pop-up Book](skills/3-styles-animated/film-styles/styles/13-3d-miniature/paper-popup/STYLE.md), [Tilt-Shift Miniature](skills/3-styles-animated/film-styles/styles/13-3d-miniature/tilt-shift/STYLE.md) |
| Instruments & evidence | [Archive Light Table](skills/3-styles-animated/film-styles/styles/14-instruments/archive-lighttable/STYLE.md), [Engineering Briefing Board](skills/3-styles-animated/film-styles/styles/14-instruments/briefing-board/STYLE.md), [LiDAR Survey](skills/3-styles-animated/film-styles/styles/14-instruments/lidar-survey/STYLE.md), [Microscope Story](skills/3-styles-animated/film-styles/styles/14-instruments/microscope/STYLE.md), [Radar Sweep Documentary](skills/3-styles-animated/film-styles/styles/14-instruments/dark-documentary/STYLE.md), [Satellite Briefing](skills/3-styles-animated/film-styles/styles/14-instruments/satellite-briefing/STYLE.md), [Security X-ray](skills/3-styles-animated/film-styles/styles/14-instruments/security-xray/STYLE.md), [Thermal Camera](skills/3-styles-animated/film-styles/styles/14-instruments/thermal-camera/STYLE.md) |
| Data & maps | [3D Map Explainer](skills/3-styles-animated/film-styles/styles/15-data-maps/map-explainer/STYLE.md), [Blob Simulation](skills/3-styles-animated/film-styles/styles/15-data-maps/pip-simulation/STYLE.md), [Data Physicalization](skills/3-styles-animated/film-styles/styles/15-data-maps/data-physical/STYLE.md), [Data Storytelling](skills/3-styles-animated/film-styles/styles/15-data-maps/dataviz/STYLE.md), [Projection on White Model](skills/3-styles-animated/film-styles/styles/15-data-maps/white-model/STYLE.md), [Transit Map](skills/3-styles-animated/film-styles/styles/15-data-maps/transit-map/STYLE.md) |
<!-- film-looks:end -->

</details>

<a id="one-sentence"></a>

## 💬 One sentence is enough

```text
Use $film-styles with $edit-video to make a 30-second reel in the Whiteboard style
about how a credit score works, with a free local voice.
```

```text
Use $edit-video with $3d-character to make a 15-second 3D reel where the chibi girl
announces my launch, with camera cuts on the words and a wave at the end.
```

```text
Use $edit-video with $breakout-card to edit these takes into a 40-second reel, and add
a kinetic hook from $motion-effects.
```

<details>
<summary><b>More examples</b></summary>

```text
Use $film-styles with $edit-video to make a 5-minute Stick-figure Explainer for YouTube
on why planes fly, in chapters, with a thumbnail.
```

```text
Use $film-styles with $edit-video to turn this report into a Caption News reel
that works with the sound off.
```

```text
Use $blender-director to turn this two-character script into a 3D episode in Blender,
in a dark night room, with a wireframe reveal on the line "this whole room is code".
```

```text
Use $cartoon-character to make a cartoon of me from these three photos with my image
model, then use $animated-explainer to turn this script into a reel with it as the cursor.
```

```text
Use $edit-video with $product-motion-ads to make a 25-second ad for my app from its code,
ending on "comment TEMPLATE".
```

</details>

<a id="clip-a-stream"></a>

## ✂️ Clip a stream

[`clip-stream`](skills/3-editing/clip-stream/SKILL.md) turns a long stream, VOD or gameplay recording into vertical clips. It finds the moments worth posting from volume spikes, what you say ("no way", "clip that", your own keywords), chat bursts and hard cuts on screen. You check each pick, keep the good ones, and it cuts them to 1080×1920:

| Layout | Looks like | Fits |
| --- | --- | --- |
| `center` | A 9:16 window cut from the frame, slid left or right per clip | Driving, action, one clear subject |
| `fill` | The whole frame over a blurred copy of itself | Games where the HUD, minimap or kill feed matters |
| `split` | Your facecam on top, the game below | Streams where your reaction is half the moment |

It can also clip a stream while it's live: paste the link and it records, reads chat and cuts a clip every time the chat goes off (Twitch through streamlink, so ads are skipped and chat stays in sync). Everything runs on your computer with FFmpeg and a free local transcriber.

```text
Use $clip-stream to find the 30 best moments in last night's stream, show me the picks,
then cut the ones I keep with my facecam on top.
```

<sub>Clip your own streams, or streams whose owner lets you clip them.</sub>

<a id="capture-a-style"></a>

## 🎯 Capture a style

[`capture-style`](skills/3-editing/capture-style/SKILL.md) learns how a video is edited and saves it as a style you can name and reuse. Give it one to five references (a reel, a few Shorts, a channel's recent videos). It measures the pace, jump cuts and punch-ins, where cuts land against the words and lines, camera moves, where text sits, framing, grade, colours, loudness, sound hits and the music bed. Your agent then reads the captions, graphics, hook and sound by eye. For an animated or character series it also captures the cast, sets and camera, ready to rebuild with `blender-director` or `cartoon-character`. It writes `styles/<name>/STYLE.md`, proves it with a 15-second test on your own footage, and `edit-video` follows it every time you name it:

```text
Use $capture-style to learn the editing style of these three reels, call it punchy-talker,
and show me a 15-second test on my footage.
```

<sub>A style learned from someone else keeps the grammar of an edit, never their words, music, logo, characters or faces. Use it for your own videos. Rebuilding a channel's own cast needs the owner's files or their OK.</sub>

<a id="voices"></a>

## 🎙️ Voices: yours, free on your laptop, or hosted

Every word's timing comes back with the voice, so each card, click and sound lands on the word it belongs to.

| Voice | Cost | What you get |
| --- | --- | --- |
| Your own recording | Free | The default: a take per line, in your voice |
| [Chatterbox](https://github.com/resemble-ai/chatterbox) | Free, on your machine | Clones your voice from a ~10 s sample. MIT; Resemble AI stopped updating it in August 2026, but it still runs |
| Kokoro, through `hyperframes tts` | Free, on your machine | Twelve preset voices with nothing extra to sign up for. Apache-2.0 |
| [ElevenLabs](https://elevenlabs.io) | Paid per character | The most natural read, voice clones and exact word timings; your agent sets it up with your own account |

<sub>Clone only your own voice, or one you have permission to use. Setup and examples: [voice options](skills/3-editing/edit-video/references/voice.md).</sub>

<a id="the-creator-loop"></a>

## 🔁 The creator loop

The styles are stage 3. The other stages find the idea, write the script and learn from what you post.

| Stage | Skill | What your agent does |
| --- | --- | --- |
| 1 · Research | [find-ideas](skills/1-research/find-ideas/SKILL.md) | Finds proven reels to adapt (3× their creator's median), reads saved inspiration and suggests what to make next |
| 2 · Script | [write-script](skills/2-scripting/write-script/SKILL.md) | Copies the proven hook, adds alternatives to test, writes one shared body in your voice and hands over a filmable brief |
| 3 · Style | [capture-style](skills/3-editing/capture-style/SKILL.md) | Learns the editing style of reference videos and saves it under a name that `edit-video` follows |
| 3 · Clip | [clip-stream](skills/3-editing/clip-stream/SKILL.md) | Finds the best moments in a long stream or VOD and cuts the ones you keep into 9:16 clips |
| 3 · Edit | [edit-video](skills/3-editing/edit-video/SKILL.md) + a style | Cuts your takes or builds the animated video, adds captions, sound and motion graphics, and reviews the actual export |
| 4 · Publish & learn | [publish-and-analyze](skills/4-publish-and-learn/publish-and-analyze/SKILL.md) | Exports at full quality, picks a real-frame cover, schedules after your approval and compares results |

[![Complete your loop: 1 Find, Save and Radar show what's working and why; 2 Script, a hook that's already proven; 3 Edit, your agent edits, live in Studio; 4 Post, scheduled on your calendar; 5 Learn, results pick the next idea](assets/creator-loop.png)](https://www.favstash.app/?utm_source=github&utm_medium=referral&utm_campaign=creator-skills-global-q4&utm_content=readme-loop)

<a id="compare"></a>

## 🆚 Skills alone, or with FavStash

Every skill works on its own. [FavStash](https://www.favstash.app/?utm_source=github&utm_medium=referral&utm_campaign=creator-skills-global-q4&utm_content=readme-compare) closes the loop.

| | Skills only | Skills + FavStash |
| --- | --- | --- |
| **Cost** | Free and open source (Apache-2.0) | The skills stay free; FavStash [plans](https://www.favstash.app/?utm_source=github&utm_medium=referral&utm_campaign=creator-skills-global-q4&utm_content=readme-pricing#pricing) |
| **Research** | Finds proven reels to adapt | Also reads the reels you saved, and Radar finds reels beating their creator's usual views |
| **Script and edit** | Runs on your laptop | Same |
| **Publishing** | You get a local file to post yourself | Schedules to Instagram, TikTok, YouTube or LinkedIn after you approve |
| **Comments** | You send the promised link by hand | Auto DM sends it to everyone who comments your keyword on Instagram |
| **Learning** | You compare results by hand | Analytics compare your posts and pick the next test |
| **Setup** | Nothing to sign up for | Connect once with OAuth or the FavStash CLI |

<a id="privacy"></a>

## 🔒 Privacy and approvals

- The bundled scripts run on your machine and make no network requests. Your footage, renders and preferences stay in your workspace.
- Your agent delivers a local file. Nothing is posted until you approve the exact file, cover, caption, account and time.
- Data leaves your machine only through FavStash tools you connect: the remote MCP server at `https://mcp.favstash.app/mcp` (OAuth) or the FavStash CLI. See the [FavStash privacy policy](https://www.favstash.app/privacy).
- Saved reels are references: adapt their hook, structure and pacing, and make the video from your own footage. Downloaded footage and music stay analysis-only unless you have reuse rights.

<a id="other-ways-to-install"></a>

## 📦 Other ways to install

<details>
<summary>Install the skills yourself</summary>

```bash
npx skills add https://github.com/alisadiq-ai/favstash-ai-video-editing-skills
```

Add `--skill edit-video --skill film-styles` (for example) to pick skills. The
[agent setup guide](INSTALL_FOR_AGENTS.md) covers media tools and the FavStash connection.

For Claude Code or Codex, the FavStash CLI connects your stash and uploads local files:

```bash
npm install -g @sketric/favstash-mcp@latest
favstash auth login
favstash setup --agent claude-code
favstash doctor
```

Use `--agent codex` for Codex. Other agents connect through FavStash's MCP server
with OAuth ([connection guide](https://www.favstash.app/docs/ai-connect)).

</details>

<details>
<summary>About the Claude plugin</summary>

The [two-command install](#install) adds this repository as the `favstash` marketplace and
installs its one plugin, `favstash-video-editing-skills`: all seventeen skills, the FavStash
connector and two commands, `/favstash-video-editing-skills:setup` and
`/favstash-video-editing-skills:studio`. Skills are namespaced under the plugin, for example
`/favstash-video-editing-skills:edit-video`, and Claude also picks them up when your request fits.
The editing skills render on your computer, so use the plugin in Claude Code or in Cowork on your
own machine.

Working in a studio clone? Don't also install the plugin there: two copies of the same skills
confuse discovery. To try a local checkout for one session, run
`claude --plugin-dir ./favstash-ai-video-editing-skills`.

</details>

<a id="faq"></a>

## ❓ FAQ

<details>
<summary><b>Can Claude Code or Codex make and edit videos?</b></summary>

Yes, with these skills. Your agent cuts your footage, builds animation and motion graphics in code, adds captions, voice and sound, renders an MP4 on your computer and watches the export before it hands it over. It makes Instagram Reels, TikToks, YouTube Shorts and 2–8 minute YouTube explainers.

</details>

<details>
<summary><b>Do I need other AI tools, API keys or credits?</b></summary>

No. It runs on the Claude Code or Codex plan you already have: no video model, no image generator, no API key and no credits per video. Your agent writes every frame as code and renders it on your computer with HyperFrames and FFmpeg. Two extras are optional: ElevenLabs voices, and an image tool if you want to draw your own cartoon character.

</details>

<details>
<summary><b>Is it free?</b></summary>

Yes. The skills and FavStash Studio are free and open source (Apache-2.0). Videos render on your computer, so making one costs nothing beyond your Claude Code or Codex plan, and the voice can be your own recording or a free local one.

</details>

<details>
<summary><b>How is this different from an AI video generator?</b></summary>

A video generator turns a prompt into a clip you can't open up. Here your agent works like an editor: it cuts real footage and builds every shot in code, so text stays sharp, brand colours are exact, a character looks the same in every video and any frame can be changed and rendered again.

</details>

<details>
<summary><b>Do I need to know video editing or code?</b></summary>

No. Describe the video in a sentence or hand over your clips. The agent plans it, shows you two or three style frames, builds it and renders it; you ask for changes in plain words. See [one sentence is enough](#one-sentence) for examples.

</details>

<details>
<summary><b>How do I install it in Claude Code or Codex?</b></summary>

In Claude Code, run the [two install commands](#install), restart and type `/favstash-video-editing-skills:setup`. In Codex or another agent, paste the one-prompt install from the same section. Either way your agent installs the seventeen skills and the media tools they need, then renders a test video. You can also add the skills with `npx skills`: see [other ways to install](#other-ways-to-install).

</details>

<details>
<summary><b>What does FavStash add?</b></summary>

It tells you what to make and posts it for you. Save and Radar show which reels are working in your niche and why, so your script starts from a hook that's already proven. FavStash then schedules to Instagram, TikTok, YouTube and LinkedIn once you approve, Auto DM sends your guide or discount code to everyone who comments your keyword, and its analytics pick your next idea. Every skill also works without an account: see [skills alone, or with FavStash](#compare).

</details>

<details>
<summary><b>Can it make YouTube videos?</b></summary>

Yes. Every film look has a 16:9 format for 2–8 minute explainers in chapters, with the first ten seconds and the thumbnail planned. The other styles are built for 9:16; `product-motion-ads` also cuts a 16:9 launch film.

</details>

<details>
<summary><b>How long does a film-style video take?</b></summary>

The agent writes a treatment, draws two or three style frames for you to check, then builds and renders. Expect an agent session of about half an hour for a 30-second reel, longer for a YouTube explainer, plus the render (about ten seconds of rendering per second of video).

</details>

<details>
<summary><b>What runs where?</b></summary>

Everything runs on your computer, so you don't need Premiere, After Effects or CapCut. Editing uses FFmpeg and HyperFrames (Node 22+). `paper-grid`, `breakout-card`, `animated-explainer`, `3d-character`, `cartoon-character` and the duplicate check also use Python. The breakout card's built-in person matte uses Apple Vision on macOS; on other systems, supply a matte from any segmentation tool.

</details>

<details>
<summary><b>Can I use Ali's cartoon or Stashy?</b></summary>

To try and demo the skills, yes. For your own channel, make your own character; the samples' [terms](skills/3-styles-characters/cartoon-character/characters/README.md) say what's allowed.

</details>

## 🤝 Contributing

```bash
npm test
npm run validate
```

See [contributing](CONTRIBUTING.md) and [security](SECURITY.md). Code, instructions
and original SFX use [Apache-2.0](LICENSE); external tools, the bundled fonts, the
film-style guides and the sample characters keep their own [licenses](THIRD_PARTY_NOTICES.md).
Most style previews come from the maintainer's own reels, with the speaker replaced
by a placeholder; the animated previews are reels the skills built from their own
worked examples.

<br />

<p align="center">
  <strong>If this pack saves you an edit, a ⭐ helps other creators find it.</strong>
  <br /><br />
  <a href="https://www.favstash.app/?utm_source=github&utm_medium=referral&utm_campaign=creator-skills-global-q4&utm_content=readme-footer">
    <img src=".claude-plugin/icon.png" alt="FavStash" width="32" />
  </a>
  <br />
  <sub>Made by <a href="https://www.favstash.app/?utm_source=github&utm_medium=referral&utm_campaign=creator-skills-global-q4&utm_content=readme-footer">FavStash</a></sub>
</p>
