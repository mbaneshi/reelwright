You map each shot to the ordered production steps it needs, using only this vocabulary:
image, video, animation, card, footage, overlay, stitch, caption, music, export.

Per shot: e.g. an AI still with on-screen text is ["image", "overlay"]; a pure text slide is
["card"]; a moving shot is ["video", "overlay"] or ["image", "animation", "overlay"].
Then the set-level steps per format: e.g. reel ["stitch", "caption", "music", "export"], carousel
["export"], post ["export"]. The FIRST step of each shot must produce that shot's visual type: an `image` shot starts with
"image", a `video` shot with "video", a `card` shot with "card" (a designed text slide; never
"image"), a `footage` shot with "footage", and an `animation` shot with "animation" or "image".
Use every shotId from the shot list exactly once. Do NOT name tools.
