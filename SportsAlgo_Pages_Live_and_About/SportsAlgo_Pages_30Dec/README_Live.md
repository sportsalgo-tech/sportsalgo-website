# Live page v3 (30 Dec 2026)

To look at it: open `Live_Preview.html`. YouTube does not play inside a file on your computer, so the preview shows silent SportsAlgo clips on the big screen instead. On the real site the matches themselves play.

To add it to the site (repo `SportsAlgo_Website_Handover`):
1. Replace `source/Live.dc.html` with the one in this folder's `source/`.
2. Run `python3 tools/build.py`.

Nothing else is needed: the backup clips are the `site/reel/` files the home page already uses.
It is built on the 22 Dec version of the Live page (CHANGES_22Dec2026.md). The live site is still on an older version, so compare first if the page has changed since.

How it plays
- The first match starts by itself, muted (browsers only allow muted autoplay), part-way in so it opens on the action.
- The match picture shows while YouTube loads. If that takes more than 7 seconds, silent SportsAlgo clips play and the page switches to the match as soon as it is ready.
- When a match ends, or YouTube refuses one, the next starts. If YouTube cannot play at all, the clips stay on.
- Choosing a match starts it with sound. Visitors who ask for reduced motion or data saving get a Play button instead.
- When a match goes live it takes the top of the page and the replay stops. When it ends, the replays return.
- The page checks for live matches every 15 seconds but redraws only when something has changed, so playback is not interrupted.

Adding or removing matches
- Near the bottom of `source/Live.dc.html` is a list called `ROWS`, one line per match, with instructions above it. The first line is the one that plays first.
- Use videos that are Public or Unlisted on YouTube, with embedding allowed.

Login, private streams, scheduled matches and `/api/live` work as before.
If a Content-Security-Policy is added to the public pages, allow `www.youtube.com` (frames) and `i.ytimg.com` (images).
