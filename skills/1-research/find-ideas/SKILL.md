---
name: find-ideas
description: "Find what to make next: proven reels to adapt, outliers in a niche (with FavStash Radar, any public creator's posts scored against their usual views, and trending posts), saved inspiration and the creator's own results. Use before scripting, when asked what to post, to judge whether a reference is proven, or to turn saved reels into a short list of ideas."
---

# Find ideas

Start every reel from evidence: a reference that already worked for someone with a
similar audience, or a result from the creator's own posts. The output is a short
list of ideas, each with its reference, why it's worth copying and the angle that's
true for this creator. Hand the chosen one to `write-script`.

## Where ideas come from

- **References the creator supplies:** a reel URL, a saved post or a screen recording.
- **The creator's saved inspiration:** with FavStash connected, search the stash by
  topic, hook pattern or audience problem, and read saved transcripts and on-screen
  text instead of guessing them. Saving a new URL keeps it with the rest.
- **Niches and competitors:** recent posts from creators the audience already follows.
  Compare each post with that creator's own baseline, not with other accounts.
  FavStash Radar does this for you (below).
- **The creator's results:** with FavStash analytics, their own outliers and their
  weakest openings are the best guide to the next test.

Without FavStash, work from supplied URLs and transcripts; everything below still applies.

## With FavStash Radar

Radar scores public Instagram, TikTok and YouTube Shorts posts against their own
creator's usual views: **score = views ÷ that creator's median views**. It is in
early access, so its tools appear only for accounts where it's on. Follow the tool
descriptions the connection returns over the summary here.

| Tool | Use it for | Cost |
| --- | --- | --- |
| `get_radar` | Posts beating their usual views among the creators the account watches, or the weekly leaderboard of who is rising | Free |
| `find_creator_outliers` | Any public creator (profile link, or handle and platform) or one post: which posts beat their usual views, plus a breakdown of the reel or the top outlier (transcript, hook, summary) | 1 lookup; a new breakdown also uses an enrichment |
| `find_trending_posts` | Recent posts on one platform by keyword, hashtag or what's trending, ranked by raw views | 1 lookup |
| `update_radar_watchlist` | Watch or drop creators, up to 100 links or handles at once | 1 lookup for each creator Radar has to fetch |

1. Start with `get_radar`: it costs nothing. The brand's `references` name the
   creators worth watching; offer to add the missing ones, and add them only after
   the creator agrees.
2. Look up a creator or post with `find_creator_outliers`, and use its breakdown's
   transcript and hook instead of transcribing again.
3. `find_trending_posts` ranks raw views, so a trending post is a format reference
   until `find_creator_outliers` puts it against its creator's median.
4. Lookups are limited per day and results report `lookupsLeft`; the same lookup
   within six hours is free. Say how many are left before a batch.
5. Save a chosen post with `save_content_url` so `write-script` can read it later.

Name each outlier's hook with `write-script`'s hook formulas
(`references/hook-formulas.md` in that skill) when it is installed: the formulas
that keep winning in a niche are the ones to test next.

## Is the reference proven?

Call a reference **proven** only against its own creator's baseline: views at least
3× the median of a comparable recent sample of their posts. A Radar score of 3× or
more meets this; 2× is a breakout worth a look. Record the views, publish date,
capture date and sample size. Without a baseline it is a **format reference**:
useful for structure, not proof that the hook works.

- A high comment count on a comment-to-DM post shows the gate converted, not that
  the hook earned reach.
- Performance shows association. Topic, timing and distribution stay confounded.
- Saved content is taste and structure, never factual proof for the creator's claims.

## What to record for each idea

```text
Idea: one line, in the viewer's words
Reference: URL, creator, views vs their median or Radar score (proven | format | original)
Why it worked: the hook formula and lever, the first frame, the payoff
True for this creator: what they can honestly say or show; what must change
Proof available: footage, screen capture, real numbers (or what's missing)
```

Look at the reference itself when the treatment matters: the first frame, the cuts,
the captions and where sounds land. A transcript alone doesn't show the edit;
`edit-video`'s reference helper samples frames from a URL into an analysis copy.

Give the creator three to five ideas, strongest first, and say which one you'd make.
Rights don't transfer with an idea: adapt the hook, structure and pacing, and make
the video from the creator's own footage.
