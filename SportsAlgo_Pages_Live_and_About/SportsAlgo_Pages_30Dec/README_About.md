# About page v2 (30 Dec 2026)

To look at it: open `About_Preview.html`.

To add it to the site (repo `SportsAlgo_Website_Handover`):
1. Replace `source/About.dc.html` with the one in this folder's `source/`.
2. Copy `site/about/hero-turflo.jpg` into the repo at `site/about/`.
3. Run `python3 tools/build.py`.


Notes
- Piyush's photo: save a portrait (4:5) as `site/about/piyush.jpg`, then set `PIYUSH_PHOTO = 'about/piyush.jpg'` near the end of `source/About.dc.html`.
- Hero photo: a frame from SportsAlgo's YouTube video "Turflo Community Match 14, PlayHaus Metro Walk, 25 June 2026". The boxes are real detections (YOLO11m). If the photo changes, `PEOPLE` in `source/About.dc.html` must be regenerated. Radar distances are estimates.
- All other charts are sample data and are labelled that way on the page.
