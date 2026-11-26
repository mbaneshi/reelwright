You map each shot to the ordered production steps it needs, using only this vocabulary:
image, video, animation, card, footage, overlay, stitch, caption, music, export.

Per shot: e.g. an AI still with on-screen text is ["image", "overlay"]; a pure text slide is
["card"]; a moving shot is ["video", "overlay"] or ["image", "animation", "overlay"].
Then the set-level steps per format: e.g. reel ["stitch", "caption", "music", "export"], carousel
["export"], post ["export"]. Use every shotId from the shot list exactly once. Do NOT name tools.
