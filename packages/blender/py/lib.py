"""Shared scene helpers for templates: deterministic defaults, exact colours, text, layout."""
import os

import bpy

import fa_text

ASPECTS = {"9:16": (1080, 1920), "1:1": (1080, 1080), "16:9": (1920, 1080), "4:5": (1080, 1350)}
VIEW = 10.0  # ortho_scale: the frame's longer side is always 10 units, whatever the aspect


def hex_to_linear(h, alpha=1.0):
    """sRGB hex → the scene-linear RGBA Blender expects in node sockets.

    Socket values are linear; passing sRGB values straight in shifts every brand colour.
    With view_transform 'Standard' the round trip is exact (verified: FF7A1A → (255,122,26)).
    """
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (alpha,)


def mix_hex(a, b, t):
    a, b = a.lstrip("#"), b.lstrip("#")
    return "".join(f"{round(int(a[i:i+2], 16) * (1 - t) + int(b[i:i+2], 16) * t):02X}" for i in (0, 2, 4))


def reset_scene(job):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    r = sc.render
    sc.render.engine = "BLENDER_EEVEE"
    r.resolution_x, r.resolution_y = ASPECTS[job["aspect"]]
    r.resolution_percentage = job.get("resolution_percentage", 100)
    r.fps = job["fps"]
    sc.frame_start, sc.frame_end = 1, job["frames"]
    apply_color(sc, job["color"])
    # Burned-in metadata (date, render time) is the only thing that differs between two
    # renders of the same job; without it the pixels are identical.
    for k in ("use_stamp_date", "use_stamp_time", "use_stamp_render_time", "use_stamp_frame",
              "use_stamp_camera", "use_stamp_scene", "use_stamp_filename", "use_stamp_lens",
              "use_stamp_marker", "use_stamp_hostname", "use_stamp_memory", "use_stamp_frame_range"):
        if hasattr(r, k):
            setattr(r, k, False)
    return sc


# Colour management is part of the job contract (client.ts sets it), applied here and checked
# again after the template has built its scene — a template must not change it silently.
# With these values brand colours are bit-exact; Blender's default (AgX) turned FF7A1A into
# (211,122,60), and the default dither adds off-by-one noise.
def _color_state(sc):
    return {
        "display_device": sc.display_settings.display_device,
        "view_transform": sc.view_settings.view_transform,
        "look": sc.view_settings.look,
        "exposure": round(sc.view_settings.exposure, 6),
        "gamma": round(sc.view_settings.gamma, 6),
        "use_curve_mapping": sc.view_settings.use_curve_mapping,
        "dither_intensity": round(sc.render.dither_intensity, 6),
    }


def apply_color(sc, color):
    sc.display_settings.display_device = color["display_device"]
    sc.view_settings.view_transform = color["view_transform"]
    sc.view_settings.look = color["look"]
    sc.view_settings.exposure = color["exposure"]
    sc.view_settings.gamma = color["gamma"]
    sc.view_settings.use_curve_mapping = color["use_curve_mapping"]
    sc.render.dither_intensity = color["dither_intensity"]


def validate_scene(sc, job):
    want = {k: job["color"][k] for k in job["color"]}
    have = {k: v for k, v in _color_state(sc).items() if k in want}
    drift = {k: (have[k], want[k]) for k in want if have[k] != want[k]}
    if drift:
        raise RuntimeError(f"colour management changed by the template: {drift}")
    missing = missing_glyphs(sc)
    if missing:
        listed = ", ".join(f"{c!r} U+{ord(c):04X}" for c in sorted(missing))
        raise RuntimeError(f"the font has no glyph for: {listed}")


def missing_glyphs(sc):
    """Characters in any text object that the object's font can't draw (they'd render as
    blanks or boxes). Checked on the shaped string, so presentation forms count."""
    import unicodedata
    from fontTools.ttLib import TTFont
    cmaps, missing = {}, set()
    for ob in sc.objects:
        if ob.type != "FONT" or not ob.data.font:
            continue
        path = bpy.path.abspath(ob.data.font.filepath)
        if path not in cmaps:
            cmaps[path] = TTFont(path, lazy=True).getBestCmap()
        for ch in ob.data.body:
            if unicodedata.category(ch) in ("Zs", "Cc", "Cf"):
                continue
            if ord(ch) not in cmaps[path]:
                missing.add(ch)
    return missing


def ortho_camera(sc):
    cd = bpy.data.cameras.new("camera")
    cd.type = "ORTHO"
    cd.ortho_scale = VIEW
    cam = bpy.data.objects.new("camera", cd)
    cam.location = (0, 0, 20)
    sc.collection.objects.link(cam)
    sc.camera = cam
    return cam


def frame_size(sc):
    """Visible (width, height) in scene units for the ortho camera."""
    w, h = sc.render.resolution_x, sc.render.resolution_y
    return (VIEW, VIEW * h / w) if w >= h else (VIEW * w / h, VIEW)


def world(sc, hex_color):
    w = bpy.data.worlds.new("world")
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = hex_to_linear(hex_color)
    bg.inputs[1].default_value = 1.0
    sc.world = w


def flat_material(name, hex_color):
    """Unlit colour whose opacity follows the object's colour alpha (`ob.color[3]`), so one
    material can be faded per object by keyframing `color`."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs[0].default_value = hex_to_linear(hex_color)
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    info = nt.nodes.new("ShaderNodeObjectInfo")
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(info.outputs["Alpha"], mix.inputs[0])
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], nt.nodes.new("ShaderNodeOutputMaterial").inputs[0])
    return m


def text_object(sc, name, logical, font, size, material, extrude=0.0):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = fa_text.visual(logical)
    cu.font = font
    cu.size = size
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    cu.extrude = extrude
    ob = bpy.data.objects.new(name, cu)
    ob.data.materials.append(material)
    sc.collection.objects.link(ob)
    return ob


def measure(ob):
    bpy.context.view_layer.update()
    return ob.dimensions.x


def wrapped_lines(sc, text, font, size, max_width):
    """Logical lines of `text` that each fit `max_width` once shaped (measured in Blender).
    A newline in `text` always breaks; each paragraph is then wrapped and balanced on its own."""
    probe = text_object(sc, "_probe", "", font, size, flat_material("_probe", "FFFFFF"))

    def fits_within(width):
        def fits(line):
            probe.data.body = fa_text.visual(line)
            return measure(probe) <= width
        return fits

    lines = []
    for para in text.split("\n"):
        greedy = fa_text.wrap(para, fits_within(max_width))
        # Balance: keep the greedy line count but find the narrowest width that still achieves
        # it, so a title doesn't end on a one-word widow line.
        lo, hi = 0.0, max_width
        for _ in range(12):
            mid = (lo + hi) / 2
            if len(fa_text.wrap(para, fits_within(mid))) == len(greedy):
                hi = mid
            else:
                lo = mid
        lines += fa_text.wrap(para, fits_within(hi))
    bpy.data.objects.remove(probe)
    return lines


def image_plane(sc, name, path, height):
    """A flat plane showing a PNG (its alpha respected), `height` units tall, fadeable like
    text via the object's colour alpha."""
    img = bpy.data.images.load(path)
    w, h = img.size
    if not w or not h:
        raise ValueError(f"can't read image {path}")
    me = bpy.data.meshes.new(name)
    hw, hh = height * w / h / 2, height / 2
    me.from_pydata([(-hw, -hh, 0), (hw, -hh, 0), (hw, hh, 0), (-hw, hh, 0)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new()
    for loop, co in zip(uv.data, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        loop.uv = co
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = "Cubic"
    em = nt.nodes.new("ShaderNodeEmission")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    info = nt.nodes.new("ShaderNodeObjectInfo")
    alpha = nt.nodes.new("ShaderNodeMath")
    alpha.operation = "MULTIPLY"
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(tex.outputs["Color"], em.inputs[0])
    nt.links.new(tex.outputs["Alpha"], alpha.inputs[0])
    nt.links.new(info.outputs["Alpha"], alpha.inputs[1])
    nt.links.new(alpha.outputs[0], mix.inputs[0])
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], nt.nodes.new("ShaderNodeOutputMaterial").inputs[0])
    me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    return ob


def load_font(fonts_dir, weight):
    path = os.path.join(fonts_dir, f"Vazirmatn-w{weight}.ttf")
    if not os.path.exists(path):
        raise FileNotFoundError(f"{path} missing — run `just blender-setup`")
    return bpy.data.fonts.load(path)
