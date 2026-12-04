---
name: publish-and-analyze
description: "Take an approved cut to a scheduled post and back into the next idea: delivery export, a real-frame cover, hook variants that won't be held as duplicates, scheduling through FavStash after approval, an Auto DM for a comment-keyword reel, then comparing results. Use when asked to post, schedule, upload, pick a cover, run a hook test, send a resource to everyone who comments a keyword or review how recent shorts performed."
---

# Publish and analyze

The last step of the loop: an approved cut goes out, and its results choose the next
idea. **Nothing is uploaded or scheduled until the creator approves the exact files,
caption, account, settings and time.** Prepare everything, show one summary and wait
for "go".

FavStash does the posting and the analytics. For Codex and Claude Code, its CLI
bridge uploads local files; see
[connecting FavStash](references/favstash-connection.md). The FavStash tools describe
their own current parameters, so read them instead of guessing. What the platforms
reward and how to judge results: [platform rules](references/platform-rules.md).

## 1. Export once per platform, at the best quality it takes

Export a high-quality master (ProRes, or a 4K PNG sequence from a coded build),
then encode **one delivery file per platform** straight from it. Never upload a
review export or re-encode a file that is already compressed: each pass costs
detail the platform's own encode then loses again.

- **Instagram and TikTok** serve at most 1080p: 1080×1920 at high quality (the
  command below, or a lower CRF), staying under about 24 Mbps.
- **YouTube Shorts** gives 4K uploads its better encodes: when the master is 4K,
  upload native 2160×3840 at a high bitrate, as its own post rather than the
  Instagram file. Check the size limit of the upload route.

A tested starting point for 1080×1920, 30 fps, SDR Rec.709:

```bash
ffmpeg -i master.mov -c:v libx264 -preset slow -crf 16 -maxrate 24M -bufsize 48M \
  -profile:v high -pix_fmt yuv420p \
  -x264-params keyint=60:min-keyint=60:open-gop=0:colorprim=bt709:transfer=bt709:colormatrix=bt709 \
  -color_range tv -c:a aac -b:a 128k -ar 48000 -ac 2 \
  -use_editlist 0 -movflags +faststart+negative_cts_offsets delivery.mp4
```

Both streams must start at 0 (`ffprobe -show_entries stream=start_pts`), or lip
sync breaks. Fully decode the file, compare it with the master and match loudness
across hook variants so the test is fair.

## 2. The cover is a second hook

Many viewers see only the cover. Pick a real frame of each variant with a readable
promise, number, proof shot or strong reaction; never a neutral talking frame or a
transition blur. Check the 9:16, 3:4 and square crops at phone size and show the
creator each cover with its frame time. Their pick wins.

## 3. Hook variants without duplicate holds

Variants that share one body get held as "looks like something you shared before".
The platform compares the picture itself; spacing posts out, changing the upload
route or changing the audio doesn't prevent it.

- Post the strongest variant first and untouched; the first upload counts as the original.
- Give each other variant a different **whole-frame** treatment before posting:
  about an 8% punch-in anchored slightly high, a changed grade and its own cover.
  Treat the composited frame, not only the camera layer.
- A shared end card counts too; give each reel's card its own background.
- Check every file with the [duplicate check](references/duplicate-check.md) against
  the account's earlier posts and its siblings. Never re-upload a held file; only a
  treated file that checks clear may replace it.

Trial Reels let variants reach non-followers, but the connector's support flag isn't
proof: new accounts have refused them at publish time. On an account that hasn't
published one yet, let one go out before queueing more, or use regular reels.

For TikTok and YouTube Shorts, post the same final export directly. In testing,
TikTok recognized and credited a trend song baked into the video; check YouTube for
a copyright claim a few hours after posting. FavStash Auto DM runs on Instagram, so a
comment keyword belongs there, with the caption on the other platforms pointing
to it.

## 4. Caption and approval

Line one carries the promise (or the comment keyword for a gated reel), then the
payoff with real facts, a material catch if one exists and a few hashtags. Label
AI-generated main footage or a synthetic face or voice; editing assistance, captions
and motion graphics on real footage don't make a video AI-generated.

**Auto DM for a keyword reel.** When a reel asks viewers to comment a keyword,
FavStash Auto DM delivers what it promised: everyone who comments the keyword on
the Instagram post gets a public reply and a DM from the creator's own account,
with a button that sends the link. Use it to give away a guide or template, or to
sell with a discount code: the reel earns comments, and the creator sees who asked.

- Call `list_comment_automations` first: it says whether the Instagram account is
  ready (a professional account with message access) and this month's DM usage.
- Draft the automation with the post: the same keyword the reel and line one say,
  the DM, the button label and link, and optional public replies. Attach it with
  `scheduledPostId` to a post scheduled in FavStash so it starts when the reel goes
  live, or with `postUrl` to one already posted.
- Instagram allows a DM up to 7 days after a comment, so set it up with the post,
  not days later.

Show the package: files, covers, caption, accounts, settings, times, and the Auto DM
when there is one. Send it all, the automation included, after "go".

## 5. Upload, verify, learn

- Create one post per variant with its own stable request ID, then read each one
  back: media, cover, caption, settings and time. Once live, check its status and URL.
- Compare variants at equal ages, usually after two or three days, on rates:
  3-second skip, average watch time, likes and sends per reach, follows. If viewers
  leave in the first two or three seconds, rebuild the opening before touching the
  body. Judge a format on medians across five or more posts, trials with trials.
- For a keyword reel, read its automation with `get_comment_automation`: comments
  matched, DMs sent and seen, button taps. Taps per DM sent is how well the offer
  sold, separate from how well the reel held attention.
- Record one next test and hand it to `find-ideas`. Missing metrics are unknown,
  not zero; never promise reach from an edit alone.
- After everything is confirmed, delete regenerable scratch (test renders, frame
  dumps, unchosen covers). Keep masters, posted files, the project and reports.

## Reflect confirmed results in Studio

When a new managed reel already has a `studio.json`, update it only after
FavStash confirms the schedule or publication. Merge `favstash.status`,
`postIds`, `channels` and `scheduledFor` from the confirmed result, set the
corresponding `stage` (`scheduled` or `posted`), `progress: 1` and ISO
`updatedAt`, then replace the metadata atomically. Append one JSON line to
`studio.log.ndjson` with the same time as `t` and `event` set to the confirmed
stage. Keep other metadata and original media in place. A prepared caption,
draft, or pending operation does not advance the Studio stage.
