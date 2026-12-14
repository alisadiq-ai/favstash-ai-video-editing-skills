---
description: Set up FavStash Video Editing Skills on this computer, with the media tools, a test render and the FavStash connection.
argument-hint: "[workspace folder]"
---

Set up the video editing skills for the creator by following
`${CLAUDE_PLUGIN_ROOT}/INSTALL_FOR_AGENTS.md` on its **plugin route**.

1. **Folders.** `<pack>` is `${CLAUDE_PLUGIN_ROOT}`. `<workspace>` is `$ARGUMENTS` when
   it names a folder, otherwise the current working directory. Use real absolute
   paths. If the workspace is a home, system or unrelated project folder, suggest a
   folder made for videos (for example `~/favstash-videos`) and ask once.
2. **Ask once, up front**, in one message: which kinds of video they want first
   (their own footage, fully animated, a character, stream clips), so you install
   only the optional pieces those need (the Python styles, the free local voice,
   Blender). Anything they don't mention stays optional.
3. **Follow the guide's steps 2, 4, 5, 7 and 8.** Skip step 1 (the plugin is the
   pack) and step 3 (the plugin already provides all seventeen skills; installing
   copies with `npx skills` as well would duplicate them). Step 6 is for the studio
   clone: skip it unless they ask for brands, then explain that route.
4. **Hand over** with the guide's step 8 report, then ask what they'd like to make
   first, with two short examples that fit what they told you, such as
   *Make a 30-second reel in the Whiteboard style about how a credit score works*
   or *Edit these takes into a 40-second reel with breakout cards*.

This setup installs tools and checks the connection only. It never posts,
schedules or uploads anything.
