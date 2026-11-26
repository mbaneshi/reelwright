"""Device mockup: a screen recording playing on a phone, laptop or browser window, with a
camera move. The devices are built here from parameters (no external model files), so a change
to a device's geometry is a change to this file — and therefore to every render's identity.
Params are validated by device_mockup.ts; the recording arrives already trimmed to the job's
frame count (client.ts)."""
import math

import bpy
from bpy_extras.object_utils import world_to_camera_view

import lib

# Body colours: (base colour, metallic, roughness). Lit, so they shade — only the background and
# the screen content are colour-exact.
BODY = {"dark": ("1C1C1E", 0.55, 0.32), "light": ("E3E3E8", 0.35, 0.38)}
BEZEL = {"dark": "050506", "light": "0A0A0C"}


def rrect(w, h, r, seg=10):
    """Rounded rectangle outline, counter-clockwise, centred on the origin."""
    r = min(r, w / 2, h / 2)
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90),
                       (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def principled(name, hex_color, metallic, roughness):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lib.hex_to_linear(hex_color)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = roughness
    return m


def slab(sc, name, w, h, r, depth, material, bevel=0.012):
    """A rounded slab whose front face sits at z = depth/2."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "2D"
    cu.fill_mode = "BOTH"
    sp = cu.splines.new("POLY")
    pts = rrect(w, h, r)
    sp.points.add(len(pts) - 1)
    for p, (x, y) in zip(sp.points, pts):
        p.co = (x, y, 0, 1)
    sp.use_cyclic_u = True
    bevel = min(bevel, depth / 3)
    cu.extrude = depth / 2 - bevel
    cu.bevel_depth = bevel
    cu.bevel_resolution = 4
    ob = bpy.data.objects.new(name, cu)
    ob.data.materials.append(material)
    sc.collection.objects.link(ob)
    return ob


def flat_rrect(sc, name, w, h, r, material, z, uv=False):
    me = bpy.data.meshes.new(name)
    pts = rrect(w, h, r)
    me.from_pydata([(x, y, 0) for x, y in pts], [], [list(range(len(pts)))])
    if uv:
        layer = me.uv_layers.new()
        for loop in me.loops:
            x, y, _ = me.vertices[loop.vertex_index].co
            layer.data[loop.index].uv = (x / w + 0.5, y / h + 0.5)
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    ob.location.z = z
    sc.collection.objects.link(ob)
    return ob


def screen_material(path, frames):
    img = bpy.data.images.load(path)
    img.source = "MOVIE"
    m = bpy.data.materials.new("screen")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.image_user.frame_duration = frames
    tex.image_user.frame_start = 1
    tex.image_user.use_auto_refresh = True
    em = nt.nodes.new("ShaderNodeEmission")  # unlit: the recording's own colours, exactly
    nt.links.new(tex.outputs["Color"], em.inputs[0])
    nt.links.new(em.outputs[0], nt.nodes.new("ShaderNodeOutputMaterial").inputs[0])
    return m


def build_phone(sc, screen_mat, aspect, finish):
    sh = 2.0
    sw = sh * aspect
    bezel = 0.07
    body = slab(sc, "phone_body", sw + 2 * bezel, sh + 2 * bezel, 0.2, 0.1, principled("body", *BODY[finish]))
    flat_rrect(sc, "phone_bezel", sw + 0.04, sh + 0.04, 0.16, lib.flat_material("bezel", BEZEL[finish]), 0.0505)
    screen = flat_rrect(sc, "screen", sw, sh, 0.14, screen_mat, 0.051, uv=True)
    return [body], screen, (sw / 2 + bezel, sh / 2 + bezel), 0.0


def build_laptop(sc, screen_mat, aspect, finish):
    sw = 3.2
    sh = sw / aspect
    side, top, chin = 0.07, 0.07, 0.14
    lw, lh = sw + 2 * side, sh + top + chin
    mat = principled("body", *BODY[finish])
    lid = slab(sc, "laptop_lid", lw, lh, 0.08, 0.05, mat)
    flat_rrect(sc, "laptop_bezel", lw - 0.03, lh - 0.03, 0.065, lib.flat_material("bezel", BEZEL[finish]), 0.0255)
    screen = flat_rrect(sc, "screen", sw, sh, 0.02, screen_mat, 0.026, uv=True)
    screen.location.y = (chin - top) / 2
    # Base: a slab lying flat, hinged at the lid's bottom edge, reaching toward the camera.
    bw, bd = lw * 1.06, lh * 0.66
    base = slab(sc, "laptop_base", bw, bd, 0.08, 0.06, mat)
    base.rotation_euler.x = math.radians(-90)
    base.location = (0, -lh / 2 - 0.03, bd / 2 - 0.02)
    deck = flat_rrect(sc, "laptop_deck", bw * 0.86, bd * 0.5, 0.03, lib.flat_material("deck", BEZEL[finish]), 0)
    deck.rotation_euler.x = math.radians(-90)
    deck.location = (0, -lh / 2 + 0.0005, bd * 0.36)
    return [lid, base], screen, (bw / 2, lh / 2), bd


def build_browser(sc, screen_mat, aspect, finish, accent):
    sw = 3.2
    sh = sw / aspect
    bar = 0.17
    cw, ch = sw + 0.04, sh + bar + 0.02
    card = slab(sc, "browser_card", cw, ch, 0.07, 0.03, principled("body", *BODY[finish]), bevel=0.006)
    screen = flat_rrect(sc, "screen", sw, sh, 0.035, screen_mat, 0.0155, uv=True)
    screen.location.y = -(bar - 0.02) / 2
    top_y = ch / 2 - bar / 2 - 0.005
    for i, hex_color in enumerate(("FF5F57", "FEBC2E", "28C840")):
        dot = flat_rrect(sc, f"dot{i}", 0.06, 0.06, 0.03, lib.flat_material(f"dot{i}", hex_color), 0.0155)
        dot.location.x, dot.location.y = -cw / 2 + 0.1 + i * 0.085, top_y
    pill = "2C2C2E" if finish == "dark" else "FFFFFF"
    url = flat_rrect(sc, "address", cw * 0.5, 0.08, 0.04, lib.flat_material("address", pill), 0.0155)
    url.location.y = top_y
    return [card], screen, (cw / 2, ch / 2), 0.0


def lights(sc):
    """Soft three-point rig aimed at the origin."""
    aim = bpy.data.objects.new("_aim", None)
    sc.collection.objects.link(aim)
    for name, loc, energy, size in (("key", (-4, 5, 6), 700, 5), ("fill", (5, 1, 5), 250, 6), ("rim", (2, 6, -4), 500, 3)):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.size = size
        ob = bpy.data.objects.new(name, ld)
        ob.location = loc
        sc.collection.objects.link(ob)
        con = ob.constraints.new("TRACK_TO")
        con.target = aim
        con.track_axis = "TRACK_NEGATIVE_Z"
        con.up_axis = "UP_Y"


def neutral_world_light(sc, background):
    """The camera sees the exact background colour; the device is lit by neutral grey, so a navy
    background doesn't tint the hardware."""
    w = sc.world
    nt = w.node_tree
    bg = nt.nodes["Background"]
    neutral = nt.nodes.new("ShaderNodeBackground")
    neutral.inputs[0].default_value = (0.05, 0.05, 0.05, 1)
    path = nt.nodes.new("ShaderNodeLightPath")
    mix = nt.nodes.new("ShaderNodeMixShader")
    out = nt.nodes["World Output"]
    nt.links.new(path.outputs["Is Camera Ray"], mix.inputs[0])
    nt.links.new(neutral.outputs[0], mix.inputs[1])
    nt.links.new(bg.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])


CAMERAS = {
    # yaw degrees (start, end), pitch degrees, distance factor (start, end)
    "hero": ((-20, 6), 9, (1.04, 0.98)),
    "push_in": ((0, 0), 4, (1.12, 0.96)),
    "static": ((-12, -12), 7, (1.0, 1.0)),
}


def build(sc, p, job):
    lib.world(sc, p["background"])
    neutral_world_light(sc, p["background"])
    meta = job["input_meta"]["recording"]
    aspect = meta["width"] / meta["height"]
    device = p["device"]
    if device == "auto":
        device = "phone" if aspect < 1 else "laptop"
    frames = job["frames"]
    screen_mat = screen_material(job["inputs"]["recording"], frames)
    if device == "phone":
        parts, screen, (hw, hh), reach = build_phone(sc, screen_mat, aspect, p["finish"])
    elif device == "laptop":
        parts, screen, (hw, hh), reach = build_laptop(sc, screen_mat, aspect, p["finish"])
    else:
        parts, screen, (hw, hh), reach = build_browser(sc, screen_mat, aspect, p["finish"], p["accent"])
    lights(sc)

    # Optional title above the device.
    title_lines = []
    top = hh
    if p.get("title"):
        font = lib.load_font(job["fonts_dir"], 800)
        size = max(hw, hh) * 0.19
        title = lib.fa_text.normalize(p["title"], p["digits"] == "persian")
        title_lines = lib.wrapped_lines(sc, title, font, size, hw * 2.2)
        fg = lib.flat_material("title", p["foreground"])
        gap = size * 1.35
        y = hh + size * 1.2 + gap * (len(title_lines) - 1)
        for i, line in enumerate(title_lines):
            ob = lib.text_object(sc, f"title_{i}", line, font, size, fg)
            ob.location = (0, y - i * gap, reach * 0.5)
        top = y + size * 0.6

    # Camera: a pivot at the composition's centre; the camera sits on its local +Z and looks back.
    cy = (top + -hh) / 2
    pivot = bpy.data.objects.new("pivot", None)
    pivot.location = (0, cy, reach * 0.35)
    sc.collection.objects.link(pivot)
    cd = bpy.data.cameras.new("camera")
    cd.lens = 50
    cam = bpy.data.objects.new("camera", cd)
    cam.parent = pivot
    sc.collection.objects.link(cam)
    sc.camera = cam

    w, h = sc.render.resolution_x, sc.render.resolution_y
    half = math.atan(18 / cd.lens)  # sensor 36 mm on the longer side
    fov_x = 2 * (half if w >= h else math.atan(math.tan(half) * w / h))
    fov_y = 2 * (half if h > w else math.atan(math.tan(half) * h / w))
    half_w, half_h = max(hw, reach * 0.5), (top + hh) / 2
    fill = 0.78  # keeps the corners clear for the background-colour check
    dist = max(half_w / math.tan(fov_x / 2), half_h / math.tan(fov_y / 2)) / fill + reach * 0.5

    (yaw0, yaw1), pitch, (d0, d1) = CAMERAS[p["camera"]]
    end = sc.frame_end
    for f, yaw, d in ((1, yaw0, d0), (end, yaw1, d1)):
        pivot.rotation_euler = (math.radians(-pitch), math.radians(yaw), 0)
        cam.location = (0, 0, dist * d)
        pivot.keyframe_insert("rotation_euler", frame=f)
        cam.keyframe_insert("location", frame=f)

    # Gentle settle-in on the hardware during the first 0.4 s.
    settle = max(2, round(0.4 * job["fps"]))
    for ob in parts:
        ob.keyframe_insert("location", frame=settle)
        ob.location.y -= 0.08
        ob.keyframe_insert("location", frame=1)
        ob.location.y += 0.08

    poster = max(1, round(end * 0.6))
    sc.frame_set(poster)
    co = world_to_camera_view(sc, cam, screen.matrix_world.translation)
    return {
        "device": device,
        "camera": p["camera"],
        "lines": title_lines,
        "poster_frame": poster,
        "probes": {"screen_center": [co.x, 1 - co.y]},
    }
