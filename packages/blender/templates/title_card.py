"""Title card: 1–3 lines of title (Persian or English) with optional eyebrow and subtitle,
revealed line by line, then held. Built for the hook frame of a Reel/Short, or as an alpha
overlay. Params are validated by title_card.ts before they get here."""
import bpy
from bpy_extras.object_utils import world_to_camera_view

import lib


def build(sc, p, job):
    lib.world(sc, p["background"])
    cam = lib.ortho_camera(sc)
    width, height = lib.frame_size(sc)
    max_w = width * 0.84
    fps = job["fps"]
    bold = lib.load_font(job["fonts_dir"], 800)
    regular = lib.load_font(job["fonts_dir"], 400)
    persian_digits = p["digits"] == "persian"

    title = lib.fa_text.normalize(p["title"], persian_digits)
    size = p["title_size"] * width / 5.625  # sizes are authored for 9:16; scale with frame width
    lines = lib.wrapped_lines(sc, title, bold, size, max_w)

    fg = lib.flat_material("fg", p["foreground"])
    accent = lib.flat_material("accent", p["accent"])
    muted = lib.flat_material("muted", lib.mix_hex(p["foreground"], p["background"], 0.35))

    gap = size * 1.35
    blocks = []  # (object, height) top→bottom, laid out after measuring
    logo = job.get("inputs", {}).get("logo")
    if logo:
        logo_h = size * 1.4
        blocks.append((lib.image_plane(sc, "logo", logo, logo_h), logo_h * 1.45))
    if p.get("eyebrow"):
        blocks.append((lib.text_object(sc, "eyebrow", lib.fa_text.normalize(p["eyebrow"], persian_digits),
                                       regular, size * 0.42, accent), size * 0.9))
    title_objs = [lib.text_object(sc, f"title_{i}", l, bold, size, fg) for i, l in enumerate(lines)]
    blocks += [(o, gap) for o in title_objs]
    bar = bpy.data.objects.new("bar", bpy.data.meshes.new("bar"))
    bm_verts = [(-0.5, -0.5, 0), (0.5, -0.5, 0), (0.5, 0.5, 0), (-0.5, 0.5, 0)]
    bar.data.from_pydata(bm_verts, [], [(0, 1, 2, 3)])
    bar.data.materials.append(accent)
    sc.collection.objects.link(bar)
    bar.scale = (width * 0.18, size * 0.09, 1)
    blocks.append((bar, size * 0.8))
    if p.get("subtitle"):
        sub_size = size * 0.48
        for i, l in enumerate(lib.wrapped_lines(sc, lib.fa_text.normalize(p["subtitle"], persian_digits),
                                                regular, sub_size, max_w)):
            blocks.append((lib.text_object(sc, f"subtitle_{i}", l, regular, sub_size, muted), sub_size * 1.6))

    total = sum(h for _, h in blocks)
    y = total / 2
    for ob, h in blocks:
        ob.location = (0, y - h / 2, 0)
        y -= h

    # Reveal: each block rises into place and fades in, staggered; the bar grows from centre.
    start, step, dur = round(0.15 * fps), max(2, round(0.12 * fps)), round(0.4 * fps)
    for i, (ob, _) in enumerate(blocks):
        f0 = start + i * step
        rest_y, rest_scale = ob.location.y, tuple(ob.scale)
        if ob is bar:
            ob.scale = (0.001, rest_scale[1], 1)
        else:
            ob.location.y = rest_y - size * 0.35
        ob.color = (1, 1, 1, 0)
        ob.keyframe_insert("location", frame=f0)
        ob.keyframe_insert("scale", frame=f0)
        ob.keyframe_insert("color", frame=f0)
        ob.location.y, ob.scale, ob.color = rest_y, rest_scale, (1, 1, 1, 1)
        ob.keyframe_insert("location", frame=f0 + dur)
        ob.keyframe_insert("scale", frame=f0 + dur)
        ob.keyframe_insert("color", frame=f0 + dur)

    # A slow push-in over the whole card keeps the hold from feeling frozen.
    cam.data.keyframe_insert("ortho_scale", frame=1)
    cam.data.ortho_scale = lib.VIEW * 0.96
    cam.data.keyframe_insert("ortho_scale", frame=sc.frame_end)

    # Where the accent bar lands in the poster (0–1 from the top-left), so colour checks can
    # sample a pixel that must be exactly the accent colour.
    sc.frame_set(sc.frame_end)
    co = world_to_camera_view(sc, cam, bar.matrix_world.translation)

    return {
        "probes": {"accent": [co.x, 1 - co.y]},
        "normalized_title": title,
        "lines": lines,
        "visual_lines": [o.data.body for o in title_objs],
        "poster_frame": sc.frame_end,
    }
