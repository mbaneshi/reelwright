"""Loop diagram (issue #282): THINK → TASK → ACT → return bar → OBSERVE → TASK, laps of a gold
pulse, then REPEAT → exit. Storyboard v2 (approved 2026-10-06) is the spec; the comments below
name its sections. Params are validated by loop.ts; colours there come from brand tokens v3.

Layout is authored in frame pixels (1080×1920, y down) and converted to scene units. The frame's
long side is 10 units (lib.VIEW), so 1 unit = 192 px."""
import math
import os

import bmesh
import bpy
from mathutils import Vector

import lib

PX = 192.0  # px per scene unit at 1080×1920 (VIEW = 10 units tall)
CAP = 0.7275  # Inter cap height / em


def X(px):
    return (px - 540) / PX


def Y(py):
    return 5 - py / PX


# ---- materials ---------------------------------------------------------------------------------

def lit(name, hex_color, roughness=0.55):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = lib.hex_to_linear(hex_color)
    p.inputs["Roughness"].default_value = roughness
    return m


def fade_glow(name, hex_color, ground_hex):
    """Opaque emission blending from the ground colour (factor 0) to `hex_color` (factor 1, exact);
    the returned socket is the keyframable factor. Polish 1: a strength-0 emission rendered black
    (a dark outline round every plate), and a transparent mix made Eevee's frames differ between
    two renders; so the rim is opaque, and hidden outright while its factor is 0 (see rim_visibility)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["Factor"].default_value = 0.0
    mix.inputs["A"].default_value = lib.hex_to_linear(ground_hex)
    mix.inputs["B"].default_value = lib.hex_to_linear(hex_color)
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs[1].default_value = 1.0
    nt.links.new(mix.outputs["Result"], em.inputs[0])
    nt.links.new(em.outputs[0], nt.nodes.new("ShaderNodeOutputMaterial").inputs[0])
    return m, mix.inputs["Factor"]


def rim_visibility(rim, material, frames):
    """Key the rim hidden on every frame where its factor is ~0 (constant keys)."""
    ad = material.node_tree.animation_data
    fcs = list(_fcurves(ad.action)) if ad and ad.action else []
    prev = None
    for f in range(1, frames + 1):
        v = fcs[0].evaluate(f) if fcs else 0.0
        hidden = v < 0.004
        if hidden != prev:
            rim.hide_render = hidden
            rim.keyframe_insert("hide_render", frame=f)
            prev = hidden


def glow(name, hex_color, strength):
    """Emission whose strength is keyframable (node socket default_value)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs[0].default_value = lib.hex_to_linear(hex_color)
    em.inputs[1].default_value = strength
    nt.links.new(em.outputs[0], nt.nodes.new("ShaderNodeOutputMaterial").inputs[0])
    return m, em.inputs[1]


# ---- keyframes ---------------------------------------------------------------------------------

def key(target, path, frame, value, interp="BEZIER", easing="AUTO", index=-1):
    setattr(target, path, value) if index < 0 else getattr(target, path).__setitem__(index, value)
    target.keyframe_insert(path, frame=frame, index=index)
    ad = target.id_data.animation_data if hasattr(target, "id_data") and target.id_data else target.animation_data
    _set_interp(ad, frame, interp, easing)


def _set_interp(ad, frame, interp, easing):
    if not ad or not ad.action:
        return
    for fc in _fcurves(ad.action):
        for kp in fc.keyframe_points:
            if abs(kp.co.x - frame) < 0.01:
                kp.interpolation = interp
                if interp != "CONSTANT":
                    kp.easing = easing


def _fcurves(action):
    # Blender 5.x: layered actions (slots → channelbags); older: action.fcurves.
    if hasattr(action, "layers") and action.layers:
        for layer in action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    yield from bag.fcurves
    elif hasattr(action, "fcurves"):
        yield from action.fcurves


def sock_key(sock, frame, value, interp="BEZIER", easing="AUTO"):
    sock.default_value = value
    sock.keyframe_insert("default_value", frame=frame)
    _set_interp(sock.id_data.animation_data, frame, interp, easing)


# ---- geometry ----------------------------------------------------------------------------------

def rounded_rect(w, h, r, seg=10):
    r = min(r, w / 2, h / 2)
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def plate(sc, name, w, h, depth, r, material):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    verts = [bm.verts.new((x, y, 0)) for x, y in rounded_rect(w, h, r)]
    face = bm.faces.new(verts)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    top = [e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=top, vec=(0, 0, depth))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(material)
    mod = ob.modifiers.new("bevel", "BEVEL")
    mod.width, mod.segments, mod.limit_method = 0.03, 4, "ANGLE"
    sc.collection.objects.link(ob)
    return ob


def poly_curve(sc, name, pts, depth, material, closed=False, z=0.0):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    sp = cu.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for p, (x, y) in zip(sp.points, pts):
        p.co = (x, y, z, 1)
    sp.use_cyclic_u = closed
    cu.bevel_depth = depth
    cu.bevel_resolution = 4
    cu.use_fill_caps = True
    cu.bevel_factor_mapping_end = "SPLINE"
    ob = bpy.data.objects.new(name, cu)
    if material:
        ob.data.materials.append(material)
    sc.collection.objects.link(ob)
    return ob


def arrowhead(sc, name, tip, direction, material, z=0.0):
    """A small cone whose tip sits at `tip`, pointing along `direction` (2D)."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.085, radius2=0.0, depth=0.2)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(material)
    d = Vector((direction[0], direction[1], 0)).normalized()
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = d.to_track_quat("Z", "Y")
    ob.location = Vector((tip[0], tip[1], z)) - d * 0.1
    sc.collection.objects.link(ob)
    return ob


def sphere(sc, name, radius, material):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=radius)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(material)
    sc.collection.objects.link(ob)
    return ob


def path_lengths(pts, closed):
    seq = pts + ([pts[0]] if closed else [])
    seg = [(Vector(a) - Vector(b)).length for a, b in zip(seq, seq[1:])]
    return seg, sum(seg)


def frac_at(pts, closed, target):
    """Fraction along the path where it passes nearest `target` (on a vertical/horizontal run)."""
    seq = pts + ([pts[0]] if closed else [])
    segs, total = path_lengths(pts, closed)
    best, acc, at = 1e9, 0.0, 0.0
    for (a, b), L in zip(zip(seq, seq[1:]), segs):
        a, b = Vector(a), Vector(b)
        for i in range(21):
            p = a.lerp(b, i / 20)
            d = (p - Vector(target)).length
            if d < best:
                best, at = d, (acc + L * i / 20) / total
        acc += L
    return at


# ---- build -------------------------------------------------------------------------------------

def build(sc, p, job):
    fps = job["fps"]
    s = p["duration_s"] / 8.0  # storyboard times are for 8 s

    def F(t):
        return 1 + round(t * s * fps)

    eev = sc.eevee
    if hasattr(eev, "taa_render_samples"):
        eev.taa_render_samples = 32

    # §5 ground + wash: one opaque emission plane, ink plus additive brand glows. Corners stay
    # exactly ink (the glows fall to zero well inside the frame), which the output check samples.
    ink = lib.hex_to_linear(p["background"])
    wash_me = bpy.data.meshes.new("wash")
    wash_me.from_pydata([(-12, -12, 0), (12, -12, 0), (12, 12, 0), (-12, 12, 0)], [], [(0, 1, 2, 3)])
    wash = bpy.data.objects.new("wash", wash_me)
    wash.location.z = -1.0
    sc.collection.objects.link(wash)
    wm = bpy.data.materials.new("wash")
    wm.use_nodes = True
    nt = wm.node_tree
    nt.nodes.clear()
    coord = nt.nodes.new("ShaderNodeTexCoord")
    level = nt.nodes.new("ShaderNodeValue")  # global wash intensity, faded in
    level.outputs[0].default_value = 0.0
    color_sum = None
    centres = [(X(330), Y(1150), 2.7), (X(700), Y(700), 2.6)]  # gold low-left, purple high-right
    for (gx, gy, rad), g in zip(centres, p["wash"]):
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Location"].default_value = (-gx / rad, -gy / rad, 0)
        mp.inputs["Scale"].default_value = (1 / rad, 1 / rad, 1)
        nt.links.new(coord.outputs["Object"], mp.inputs["Vector"])
        gr = nt.nodes.new("ShaderNodeTexGradient")
        gr.gradient_type = "QUADRATIC_SPHERE"
        nt.links.new(mp.outputs[0], gr.inputs[0])
        lin = lib.hex_to_linear(g["hex"])
        tint = nt.nodes.new("ShaderNodeMix")
        tint.data_type = "RGBA"
        tint.blend_type = "MULTIPLY"
        tint.inputs["Factor"].default_value = 1.0
        nt.links.new(gr.outputs["Fac"], tint.inputs["A"])
        tint.inputs["B"].default_value = tuple(max(0.0, c - k) * g["alpha"] for c, k in zip(lin[:3], ink[:3])) + (1,)
        if color_sum is None:
            color_sum = tint.outputs["Result"]
        else:
            add = nt.nodes.new("ShaderNodeMix")
            add.data_type = "RGBA"
            add.blend_type = "ADD"
            add.inputs["Factor"].default_value = 1.0
            nt.links.new(color_sum, add.inputs["A"])
            nt.links.new(tint.outputs["Result"], add.inputs["B"])
            color_sum = add.outputs["Result"]
    scaled = nt.nodes.new("ShaderNodeMix")
    scaled.data_type = "RGBA"
    scaled.blend_type = "MULTIPLY"
    scaled.inputs["Factor"].default_value = 1.0
    nt.links.new(color_sum, scaled.inputs["A"])
    lvl_rgb = nt.nodes.new("ShaderNodeCombineColor")
    for i in range(3):
        nt.links.new(level.outputs[0], lvl_rgb.inputs[i])
    nt.links.new(lvl_rgb.outputs[0], scaled.inputs["B"])
    base = nt.nodes.new("ShaderNodeMix")
    base.data_type = "RGBA"
    base.blend_type = "ADD"
    base.inputs["Factor"].default_value = 1.0
    base.inputs["A"].default_value = ink
    nt.links.new(scaled.outputs["Result"], base.inputs["B"])
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs[1].default_value = 1.0
    nt.links.new(base.outputs["Result"], em.inputs[0])
    nt.links.new(em.outputs[0], nt.nodes.new("ShaderNodeOutputMaterial").inputs[0])
    wash.data.materials.append(wm)
    sock_key(level.outputs[0], F(0.0), 0.0)
    sock_key(level.outputs[0], F(0.5), 1.0, easing="EASE_OUT")
    lib.world(sc, p["background"])

    # §3 camera: orthographic, 6° tilt so the bevels read, slow 5% push-in.
    cam = lib.ortho_camera(sc)
    tilt = math.radians(6)
    cam.rotation_euler = (tilt, 0, 0)
    cam.location = (0, -20 * math.sin(tilt), 20 * math.cos(tilt))
    key(cam.data, "ortho_scale", F(0.0), lib.VIEW, easing="EASE_IN_OUT")
    key(cam.data, "ortho_scale", F(8.0), lib.VIEW * 0.95, easing="EASE_IN_OUT")

    # §4 lights: big soft warm key top-left, thin cool rim behind-right. No ground, no hard shadows.
    def area(name, loc, size, energy, rgb):
        ld = bpy.data.lights.new(name, "AREA")
        ld.size, ld.energy, ld.color = size, energy, rgb
        ob = bpy.data.objects.new(name, ld)
        ob.location = loc
        ob.rotation_mode = "QUATERNION"
        ob.rotation_quaternion = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y")
        sc.collection.objects.link(ob)
    area("key", (-5.0, 5.0, 7.0), 8.0, 1250.0, (1.0, 0.92, 0.84))  # polish 1: 1800 → 1250 so the ink2 cards keep their tone
    area("rim", (5.0, -2.0, 1.2), 3.0, 260.0, (0.86, 0.92, 1.0))


    # Fonts and materials.
    fdir = job["fonts_dir"]
    semibold = bpy.data.fonts.load(os.path.join(fdir, "Inter-w600.ttf"), check_existing=True)
    bold = bpy.data.fonts.load(os.path.join(fdir, "Inter-w700.ttf"), check_existing=True)
    # Polish 1 (§5): plates are the brand's dark cards (ink2) in a satin finish (roughness + specular),
    # so the key light leaves a soft tonal gradient and a sheen instead of flat white stickers.
    plate_mat = lit("plate", p["card"], roughness=0.42)
    pb = plate_mat.node_tree.nodes["Principled BSDF"]
    # No clear coat: with Coat Weight > 0 two Eevee renders of the same params differed in the
    # least-significant bits (verified 2026-10-06: coat 0.35 → posters differ; coat 0 → identical).
    for name, v in (("Specular IOR Level", 0.45),):
        if name in pb.inputs:
            pb.inputs[name].default_value = v
    label_mat = lib.flat_material("label_text", p["text"])
    idle_mat, _ = glow("idle", p["idle"], 1.0)
    gold_path, gold_path_strength = glow("gold_path", p["accent"], 1.0)
    gold_solid, _ = glow("gold_solid", p["accent"], 1.0)

    # The card-ring edge (site .card-ring): warm stops along the top, cool along the bottom, the
    # divider grey on the sides. Generated coords are 0–1 across each rim's own bounds, so one
    # material serves every plate.
    ring_mat = bpy.data.materials.new("card_ring")
    ring_mat.use_nodes = True
    nt = ring_mat.node_tree
    nt.nodes.clear()
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])

    def ramp(stops):
        r = nt.nodes.new("ShaderNodeValToRGB")
        els = r.color_ramp.elements
        while len(els) < len(stops):
            els.new(0.5)
        for i, h in enumerate(stops):
            els[i].position = i / (len(stops) - 1)
            els[i].color = lib.hex_to_linear(h)
        nt.links.new(sep.outputs["X"], r.inputs[0])
        return r

    warm, cool = ramp(p["ring_top"]), ramp(p["ring_bottom"])
    # side fade: 0 at mid-height, 1 at the top and bottom edges
    centred = nt.nodes.new("ShaderNodeMath")
    centred.operation = "SUBTRACT"
    centred.inputs[1].default_value = 0.5
    nt.links.new(sep.outputs["Y"], centred.inputs[0])
    absval = nt.nodes.new("ShaderNodeMath")
    absval.operation = "ABSOLUTE"
    nt.links.new(centred.outputs[0], absval.inputs[0])
    fade = nt.nodes.new("ShaderNodeMapRange")
    fade.inputs["From Min"].default_value = 0.18
    fade.inputs["From Max"].default_value = 0.5
    nt.links.new(absval.outputs[0], fade.inputs["Value"])
    top_or_bottom = nt.nodes.new("ShaderNodeMath")
    top_or_bottom.operation = "GREATER_THAN"
    top_or_bottom.inputs[1].default_value = 0.5
    nt.links.new(sep.outputs["Y"], top_or_bottom.inputs[0])
    hue = nt.nodes.new("ShaderNodeMix")
    hue.data_type = "RGBA"
    nt.links.new(top_or_bottom.outputs[0], hue.inputs["Factor"])
    nt.links.new(cool.outputs["Color"], hue.inputs["A"])
    nt.links.new(warm.outputs["Color"], hue.inputs["B"])
    edge = nt.nodes.new("ShaderNodeMix")
    edge.data_type = "RGBA"
    nt.links.new(fade.outputs["Result"], edge.inputs["Factor"])
    edge.inputs["A"].default_value = lib.hex_to_linear(p["divider"])
    nt.links.new(hue.outputs["Result"], edge.inputs["B"])
    ring_em = nt.nodes.new("ShaderNodeEmission")
    ring_em.inputs[1].default_value = 1.0
    nt.links.new(edge.outputs["Result"], ring_em.inputs[0])
    nt.links.new(ring_em.outputs[0], nt.nodes.new("ShaderNodeOutputMaterial").inputs[0])

    # §10: cap height ≥ 44 px on screen, measured from an "H" at size 1.
    probe = lib.text_object(sc, "_cap", "H", semibold, 1.0, label_mat)
    bpy.context.view_layer.update()
    cap_per_size = probe.dimensions.y
    bpy.data.objects.remove(probe)
    label_size = (44 / PX) / cap_per_size
    center_size = label_size * 1.4
    line_h = label_size * cap_per_size * 1.75  # baseline-to-baseline for two-line labels
    depth = 0.15
    ICON = 0.30  # icon box, scene units (≈58 px)
    PAD = 0.34  # horizontal padding inside a pill, both sides together (≈65 px)
    GAP = 0.12  # icon ↔ text (≈23 px)

    def measure_text(text, font, size):
        probe = lib.text_object(sc, "_m", text, font, size, label_mat)
        w = lib.measure(probe)
        bpy.data.objects.remove(probe)
        return w

    def lines_for(text, font, size, max_text_w):
        """One line if it fits, else the two-line split at a space with the narrower widest line."""
        if measure_text(text, font, size) <= max_text_w or " " not in text:
            return [text]
        words = text.split(" ")
        best = None
        for i in range(1, len(words)):
            a, b = " ".join(words[:i]), " ".join(words[i:])
            w = max(measure_text(a, font, size), measure_text(b, font, size))
            if best is None or w < best[0]:
                best = (w, [a, b])
        return best[1]

    # §11 icons: fixed line drawings (gold strokes), authored in a unit box (−1…1) and scaled.
    def circle(r, a0=0, a1=360, step=12, cx=0.0, cy=0.0):
        return [(cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a))) for a in range(a0, a1 + 1, step)]

    def icon_paths(kind):
        if kind == "search":  # gather context: a magnifier
            return [circle(0.55, cx=-0.15, cy=0.15, step=15), [(0.25, -0.25), (0.85, -0.85)]], [False, False]
        if kind == "gear":  # take action
            pts, teeth = [], 8
            for i in range(teeth * 4):
                a = 2 * math.pi * i / (teeth * 4)
                r = 0.82 if (i % 4) in (1, 2) else 0.62
                pts.append((r * math.cos(a), r * math.sin(a)))
            return [pts, circle(0.25, step=20)], [True, True]
        if kind == "eye":  # verify results
            up = [(x / 10, 0.55 * (1 - (x / 10) ** 2) ** 0.9) for x in range(-10, 11)]
            dn = [(x, -y) for x, y in reversed(up)]
            return [up + dn[1:], circle(0.24, step=20)], [True, True]
        if kind == "repeat":  # ↻
            arc = circle(0.7, 40, 320, 10)
            end = arc[-1]
            return [arc, [(end[0] - 0.32, end[1] - 0.02), end, (end[0] + 0.02, end[1] + 0.34)]], [False, False]
        if kind == "check":
            return [[(-0.7, 0.0), (-0.2, -0.5), (0.75, 0.55)]], [False]
        if kind == "terminal":
            win = rounded_rect(2.0, 1.4, 0.18, seg=4)
            return [win, [(-1.0, 0.38), (1.0, 0.38)], [(-0.55, 0.05), (-0.25, -0.2), (-0.55, -0.45)], [(-0.05, -0.45), (0.45, -0.45)]], [True, False, False, False]
        raise ValueError(kind)

    def icon(name, kind, size, parent, x, y, z):
        paths, closed = icon_paths(kind)
        holder = bpy.data.objects.new(f"{name}_icon", None)
        sc.collection.objects.link(holder)
        holder.parent = parent
        holder.location = (x, y, z)
        for i, (pts, cl) in enumerate(zip(paths, closed)):
            c = poly_curve(sc, f"{name}_icon{i}", [(px * size / 2, py * size / 2) for px, py in pts], 0.011, gold_solid, closed=cl)
            c.parent = holder
        return holder

    rims = {}
    rim_obs = []

    def pill(name, text, cx_px, cy_px, kind, font=None, size=None, min_w_px=280, h_px=88, max_w_px=None, hard=True):
        """A dark card with the brand edge, a gold line icon and a one- or two-line label."""
        font, size = font or semibold, size or label_size
        max_w = (max_w_px / PX) if max_w_px else 99.0
        lines = lines_for(text, font, size, max_w - PAD - ICON - GAP)
        tw = max(measure_text(t, font, size) for t in lines)
        w = max(min_w_px / PX, tw + PAD + ICON + GAP)
        if hard and w > max_w + 1e-6:
            raise ValueError(f"label {text!r} needs {w * PX:.0f} px, its slot allows {max_w * PX:.0f} px")
        h = max(h_px / PX, (len(lines) - 1) * line_h + h_px / PX)
        r = min(h / 2, 0.30) if h_px <= 100 else 0.22
        ob = plate(sc, name, w, h, depth, r, plate_mat)
        ob.location = (X(cx_px), Y(cy_px), 0)
        edge_rim = poly_curve(sc, f"{name}_edge", rounded_rect(w - 0.014, h - 0.014, r - 0.007), 0.008, ring_mat, closed=True, z=depth + 0.004)
        edge_rim.parent = ob
        # text block, left-aligned after the icon, the whole group centred in the pill
        x0 = -w / 2 + PAD / 2 + ICON + GAP
        for i, t in enumerate(lines):
            lab = lib.text_object(sc, f"{name}_label{i}", t, font, size, label_mat, extrude=0.01)
            lab.data.align_x = "LEFT"
            lab.data.space_character = 1.02
            lab.parent = ob
            lab.location = (x0, ((len(lines) - 1) / 2 - i) * line_h, depth + 0.006)
        ic = icon(name, kind, ICON, ob, -w / 2 + PAD / 2 + ICON / 2, 0, depth + 0.012)
        # §8 the gold rim: a thin emissive outline just outside the plate edge.
        rm, strength = fade_glow(f"{name}_rim", p["accent"], p["background"])
        rim = poly_curve(sc, f"{name}_rim", rounded_rect(w + 0.05, h + 0.05, r + 0.025), 0.016, rm, closed=True, z=depth * 0.5)
        rim.parent = ob
        rims[name] = strength
        rim_obs.append((rim, rm))
        return ob, w, h, ic

    CX = 510
    # px at rest. The 5% push-in scales about the frame centre (540, 960), so the right edge must
    # stay ≤ 929 here to land ≤ 950 (the right 12% band) on the last frame.
    LEFT_LIMIT, RIGHT_LIMIT, MID_GAP = 80, 925, 30
    TOP_Y, CEN_Y, COL_Y, BAR_Y, REP_Y, EXIT_Y = 515, 770, 1060, 1262, 1368, 1488

    # §2 objects. TASK: the hero card with a terminal icon above the word.
    center, cen_w, cen_h, _ = pill("center", p["center"], CX, CEN_Y, "terminal", font=bold, size=center_size, min_w_px=520, h_px=240)
    for ch in list(center.children):
        if ch.name == "center_label0":
            ch.data.align_x = "CENTER"
            ch.location = (0, -cen_h * 0.14, depth + 0.006)
        if ch.name == "center_icon":
            ch.location = (0, cen_h * 0.2, depth + 0.012)
            ch.scale = (1.25, 1.25, 1.0)
    top, _, top_h, _ = pill("top", p["top"], CX, TOP_Y, "search", max_w_px=RIGHT_LIMIT - LEFT_LIMIT)
    # the columns: each pill fits its half of the frame; its centre moves inward/outward as needed
    avail = RIGHT_LIMIT - LEFT_LIMIT
    half = (avail - MID_GAP) / 2  # a column label wraps when one line would exceed this
    left, lw, lh, _ = pill("left", p["left"], 0, COL_Y, "gear", max_w_px=half, hard=False)
    right, rw, rh, _ = pill("right", p["right"], 0, COL_Y, "eye", max_w_px=half, hard=False)
    lw_px, rw_px = lw * PX, rw * PX
    if lw_px + rw_px + MID_GAP > avail + 1e-6:
        raise ValueError(f"columns {p['left']!r} + {p['right']!r} need {lw_px + rw_px + MID_GAP:.0f} px, the frame allows {avail} px")
    # Prefer the storyboard's columns (CX ∓ 200); otherwise pack the pair, centred in the safe width.
    L_X, R_X = CX - 200, CX + 200
    if L_X - lw_px / 2 < LEFT_LIMIT or R_X + rw_px / 2 > RIGHT_LIMIT or (R_X - rw_px / 2) - (L_X + lw_px / 2) < MID_GAP:
        start = LEFT_LIMIT + (avail - (lw_px + rw_px + MID_GAP)) / 2
        L_X = start + lw_px / 2
        R_X = start + lw_px + MID_GAP + rw_px / 2
    left.location.x, right.location.x = X(L_X), X(R_X)
    repeat, _, rep_h, rep_icon = pill("repeat", p["repeat"], CX, REP_Y, "repeat", max_w_px=RIGHT_LIMIT - LEFT_LIMIT)
    exit_, exit_w, exit_h, _ = pill("exit", p["exit"], CX, EXIT_Y, "check", max_w_px=RIGHT_LIMIT - LEFT_LIMIT)
    col_h = max(lh, rh)

    # §6 connectors (idle, drawn on) + gold overlays (travelled).
    task_top = Y(CEN_Y) + cen_h / 2
    task_bot = Y(CEN_Y) - cen_h / 2
    l_top, l_bot = Y(COL_Y) + lh / 2, Y(COL_Y) - lh / 2
    r_top, r_bot = Y(COL_Y) + rh / 2, Y(COL_Y) - rh / 2
    top_bot = Y(TOP_Y) - top_h / 2
    bar = min(Y(BAR_Y), Y(COL_Y) - col_h / 2 - 0.22)
    rep_top = Y(REP_Y) + rep_h / 2
    rep_bot = Y(REP_Y) - rep_h / 2
    exit_top = Y(EXIT_Y) + exit_h / 2
    cx_ = X(CX)
    # Each column's line runs straight at one x, inside TASK's width (clear of its rounded corners)
    # and inside its own pill; when a pill was packed outward the line sits slightly off its centre.
    lx_ = max(X(L_X), cx_ - cen_w / 2 + 0.25)
    rx_ = min(X(R_X), cx_ + cen_w / 2 - 0.25)
    lx_task, rx_task = lx_, rx_
    zc = depth * 0.5
    conns = {
        "think_task": [(cx_, top_bot - 0.02), (cx_, task_top + 0.03)],
        "task_left": [(lx_task, task_bot - 0.02), (lx_task, (task_bot + l_top) / 2), (lx_, (task_bot + l_top) / 2), (lx_, l_top + 0.03)] if abs(lx_task - lx_) > 1e-3 else [(lx_, task_bot - 0.02), (lx_, l_top + 0.03)],
        "left_bar_right": [(lx_, l_bot - 0.02), (lx_, bar), (rx_, bar), (rx_, r_bot + 0.03)],
        "right_task": [(rx_, r_top + 0.02), (rx_, (task_bot + r_top) / 2), (rx_task, (task_bot + r_top) / 2), (rx_task, task_bot - 0.03)] if abs(rx_task - rx_) > 1e-3 else [(rx_, r_top + 0.02), (rx_, task_bot - 0.03)],
        "bar_repeat": [(cx_, bar - 0.02), (cx_, rep_top + 0.03)],
        "repeat_exit": [(cx_, rep_bot - 0.02), (cx_, exit_top + 0.03)],
    }
    idle, heads, gold = {}, {}, {}
    for name, pts in conns.items():
        idle[name] = poly_curve(sc, f"c_{name}", pts, 0.022, idle_mat, z=zc)
        a, b = pts[-2], pts[-1]
        heads[name] = arrowhead(sc, f"h_{name}", b, (b[0] - a[0], b[1] - a[1]), idle_mat, z=zc)
        heads[name].scale = (0.8, 0.8, 0.8)
        if name in ("task_left", "left_bar_right", "right_task", "bar_repeat", "repeat_exit"):
            gold[name] = poly_curve(sc, f"g_{name}", pts, 0.026, gold_path, z=zc + 0.004)

    # the loop path the pulse follows (closed; runs behind the plates)
    loop_pts = conns["task_left"][:-1] + [(lx_, bar), (rx_, bar)] + conns["right_task"][1:-1] + [(rx_task, task_bot + 0.1), (lx_task, task_bot + 0.1)]
    loop_pts[0] = (lx_task, task_bot + 0.1)
    loop = poly_curve(sc, "loop_path", loop_pts, 0.0, None, closed=True, z=zc)
    loop.hide_render = True
    loop.data.use_path = True
    loop.data.path_duration = 100
    exit_path = poly_curve(sc, "exit_path", [(cx_, bar), (cx_, rep_bot - 0.02), (cx_, exit_top)], 0.0, None, z=zc)
    exit_path.hide_render = True
    exit_path.data.use_path = True
    exit_path.data.path_duration = 100

    pulse_mat, _ = glow("pulse", p["accent"], 1.1)

    def follower(name, path, radius, mat):
        sp = sphere(sc, name, radius, mat)
        c = sp.constraints.new("FOLLOW_PATH")
        c.target = path
        c.use_fixed_location = True
        return sp, c

    pulse, pulse_c = follower("pulse", loop, 0.07, pulse_mat)
    exit_pulse, exit_c = follower("exit_pulse", exit_path, 0.07, pulse_mat)
    # Polish 1 (§6): a continuous comet streak behind the pulse instead of three dots: two copies of
    # the loop whose visible span [start, end] trails the pulse — a long dim tail and a short bright one.
    streaks = []
    for nm, length, radius, strength in (("streak_long", 0.16, 0.024, 0.65), ("streak_short", 0.05, 0.032, 1.05)):
        sm, _ = glow(nm, p["accent"], strength)
        st = poly_curve(sc, nm, loop_pts, radius, sm, closed=True, z=zc + 0.008)
        streaks.append((st, length))

    # ---- §7 timing ------------------------------------------------------------------------------
    def rise(ob, t0, t1, back=True):
        ob.scale = (0.001, 0.001, 0.001)
        ob.keyframe_insert("scale", frame=F(t0))
        _set_interp(ob.animation_data, F(t0), "BACK" if back else "CUBIC", "EASE_OUT")
        ob.scale = (1, 1, 1)
        ob.keyframe_insert("scale", frame=F(t1))

    def draw_on(curve_ob, t0, t1, easing="EASE_IN_OUT"):
        # Before its draw starts a curve would still render its end caps as a dot: keep it hidden.
        curve_ob.scale = (0.0, 0.0, 0.0)
        curve_ob.keyframe_insert("scale", frame=1)
        _set_interp(curve_ob.animation_data, 1, "CONSTANT", "AUTO")
        curve_ob.keyframe_insert("scale", frame=max(1, F(t0) - 1))
        _set_interp(curve_ob.animation_data, max(1, F(t0) - 1), "CONSTANT", "AUTO")
        curve_ob.scale = (1, 1, 1)
        curve_ob.keyframe_insert("scale", frame=F(t0))
        key(curve_ob.data, "bevel_factor_end", F(t0), 0.0, interp="CUBIC", easing=easing)
        key(curve_ob.data, "bevel_factor_end", F(t1), 1.0, interp="CUBIC", easing=easing)

    def head_on(h, t):
        s0 = h.scale.copy()
        h.scale = (0.001, 0.001, 0.001)
        h.keyframe_insert("scale", frame=F(t - 0.05))
        h.scale = s0
        h.keyframe_insert("scale", frame=F(t + 0.1))

    # 0.0–0.5 TASK rises (wash fades in above)
    rise(center, 0.0, 0.5)
    # 0.5–1.4 the top node appears, its arrow draws into TASK
    rise(top, 0.5, 0.9)
    draw_on(idle["think_task"], 0.75, 1.35, "EASE_OUT")
    head_on(heads["think_task"], 1.35)
    # 1.4–2.6 the columns rise 0.2 s apart; loop connectors draw on
    rise(left, 1.4, 1.8)
    rise(right, 1.6, 2.0)
    draw_on(idle["task_left"], 1.5, 1.9)
    head_on(heads["task_left"], 1.9)
    draw_on(idle["left_bar_right"], 1.8, 2.45)
    head_on(heads["left_bar_right"], 2.45)
    draw_on(idle["right_task"], 2.2, 2.6)
    head_on(heads["right_task"], 2.6)
    rise(repeat, 2.4, 2.8)
    for n in ("bar_repeat", "repeat_exit"):
        key(idle[n].data, "bevel_factor_end", 1, 0.0, interp="CONSTANT")
        s0 = heads[n].scale.copy()
        heads[n].scale = (0.001, 0.001, 0.001)
        heads[n].keyframe_insert("scale", frame=1)
        heads[n].scale = s0
    for g in gold.values():
        key(g.data, "bevel_factor_end", 1, 0.0, interp="CONSTANT")

    # 2.6–5.8 laps: the pulse and its streaks travel the loop; the REPEAT icon turns once per lap
    lap_starts = [2.6] + [4.6 + i * (1.2 / max(1, p["laps"] - 1)) for i in range(p["laps"] - 1)]
    lap_ends = lap_starts[1:] + [4.6 if p["laps"] == 1 else 5.8]
    pulse.scale = (0.001, 0.001, 0.001)
    pulse.keyframe_insert("scale", frame=1)
    pulse.keyframe_insert("scale", frame=F(2.6) - 1)
    pulse.scale = (1, 1, 1)
    pulse.keyframe_insert("scale", frame=F(2.6))
    for t0, t1 in zip(lap_starts, lap_ends):
        pulse_c.offset_factor = 0.0
        pulse_c.keyframe_insert("offset_factor", frame=F(t0))
        _set_interp(pulse.animation_data, F(t0), "LINEAR", "AUTO")
        pulse_c.offset_factor = 1.0
        pulse_c.keyframe_insert("offset_factor", frame=F(t1) - 1)
        _set_interp(pulse.animation_data, F(t1) - 1, "CONSTANT", "AUTO")
    pulse.keyframe_insert("scale", frame=F(lap_ends[-1]) - 1)
    pulse.scale = (0.001, 0.001, 0.001)
    pulse.keyframe_insert("scale", frame=F(lap_ends[-1]))
    for st, length in streaks:
        cu = st.data
        st.scale = (0.0, 0.0, 0.0)
        st.keyframe_insert("scale", frame=1)
        _set_interp(st.animation_data, 1, "CONSTANT", "AUTO")
        st.keyframe_insert("scale", frame=F(2.6) - 1)
        _set_interp(st.animation_data, F(2.6) - 1, "CONSTANT", "AUTO")
        st.scale = (1, 1, 1)
        st.keyframe_insert("scale", frame=F(2.6))
        _set_interp(st.animation_data, F(2.6), "CONSTANT", "AUTO")
        for t0, t1 in zip(lap_starts, lap_ends):
            f0, f1 = F(t0), F(t1) - 1
            lag = f0 + (f1 - f0) * length  # frame where the tail leaves the loop's start
            key(cu, "bevel_factor_end", f0, 0.0, interp="LINEAR")
            key(cu, "bevel_factor_end", f1, 1.0, interp="CONSTANT")
            key(cu, "bevel_factor_start", f0, 0.0, interp="CONSTANT")
            key(cu, "bevel_factor_start", round(lag), 0.0, interp="LINEAR")
            key(cu, "bevel_factor_start", f1, 1.0 - length, interp="CONSTANT")
        st.keyframe_insert("scale", frame=F(lap_ends[-1]) - 1)
        _set_interp(st.animation_data, F(lap_ends[-1]) - 1, "CONSTANT", "AUTO")
        st.scale = (0.0, 0.0, 0.0)
        st.keyframe_insert("scale", frame=F(lap_ends[-1]))
    rep_icon.rotation_euler = (0, 0, 0)
    rep_icon.keyframe_insert("rotation_euler", frame=F(2.6), index=2)
    rep_icon.rotation_euler = (0, 0, -2 * math.pi * p["laps"])
    rep_icon.keyframe_insert("rotation_euler", frame=F(lap_ends[-1]), index=2)

    # §8 gold: the travelled path draws in gold behind the pulse on lap 1; node rims flash as the
    # pulse passes; after the laps the path settles to half strength.
    l0, l1 = lap_starts[0], lap_ends[0]
    loop_frac = {
        "task_left": (frac_at(loop_pts, True, conns["task_left"][0]), frac_at(loop_pts, True, (lx_, l_top))),
        "left_bar_right": (frac_at(loop_pts, True, (lx_, l_bot)), frac_at(loop_pts, True, (rx_, r_bot))),
        "right_task": (frac_at(loop_pts, True, (rx_, r_top)), frac_at(loop_pts, True, conns["right_task"][-1])),
    }
    for name, (fa, fb) in loop_frac.items():
        draw_on(gold[name], l0 + (l1 - l0) * fa, l0 + (l1 - l0) * fb)
        for kp in (k for fc in _fcurves(gold[name].data.animation_data.action) for k in fc.keyframe_points):
            kp.interpolation = "LINEAR"
    sock_key(gold_path_strength, F(lap_ends[-1]), 1.0)
    sock_key(gold_path_strength, F(lap_ends[-1] + 0.4), 0.5, easing="EASE_OUT")

    def flash(name, t, settle=0.25):
        sk = rims[name]
        sock_key(sk, F(t) - 2, sk.default_value)
        sock_key(sk, F(t), 1.0, easing="EASE_OUT")
        sock_key(sk, F(t + 0.4), settle, easing="EASE_IN")

    node_frac = {
        "left": frac_at(loop_pts, True, (lx_, Y(COL_Y))),
        "right": frac_at(loop_pts, True, (rx_, Y(COL_Y))),
        "center": frac_at(loop_pts, True, ((lx_task + rx_task) / 2, task_bot + 0.1)),
    }
    for t0, t1 in zip(lap_starts, lap_ends):
        for name in ("left", "right", "center"):
            flash(name, t0 + (t1 - t0) * node_frac[name])

    # 5.8–6.6 exit: the pulse leaves the bar, REPEAT lights, the exit arrow draws (§9)
    e0 = lap_ends[-1]
    exit_pulse.scale = (0.001, 0.001, 0.001)
    exit_pulse.keyframe_insert("scale", frame=1)
    exit_pulse.keyframe_insert("scale", frame=F(e0) - 1)
    exit_pulse.scale = (1, 1, 1)
    exit_pulse.keyframe_insert("scale", frame=F(e0))
    exit_c.offset_factor = 0.0
    exit_c.keyframe_insert("offset_factor", frame=F(e0))
    exit_c.offset_factor = 1.0
    exit_c.keyframe_insert("offset_factor", frame=F(e0 + 1.0))
    exit_pulse.keyframe_insert("scale", frame=F(e0 + 1.0))
    exit_pulse.scale = (0.001, 0.001, 0.001)
    exit_pulse.keyframe_insert("scale", frame=F(e0 + 1.1))
    draw_on(idle["bar_repeat"], e0, e0 + 0.25, "EASE_OUT")
    head_on(heads["bar_repeat"], e0 + 0.25)
    draw_on(gold["bar_repeat"], e0, e0 + 0.25, "EASE_OUT")
    flash("repeat", e0 + 0.3, settle=0.0)
    draw_on(idle["repeat_exit"], e0 + 0.45, e0 + 0.8, "EASE_OUT")
    head_on(heads["repeat_exit"], e0 + 0.8)
    draw_on(gold["repeat_exit"], e0 + 0.45, e0 + 0.8, "EASE_OUT")
    # the earlier rims fade so the exit ends as the only fully gold element
    for name in ("left", "right", "center", "top"):
        sk = rims[name]
        sock_key(sk, F(e0 + 0.8), sk.default_value)
        sock_key(sk, F(e0 + 1.2), 0.0, easing="EASE_OUT")
    # 6.6–7.2 the exit rises, its check icon is part of the card; a soft gold settle
    rise(exit_, e0 + 0.8, e0 + 1.4)
    sk = rims["exit"]
    sock_key(sk, F(e0 + 1.2), 0.0)
    sock_key(sk, F(e0 + 1.45), 1.0, easing="EASE_OUT")
    sock_key(sk, F(e0 + 1.85), 0.85, easing="EASE_IN_OUT")

    for rim, rm in rim_obs:
        rim_visibility(rim, rm, sc.frame_end)

    return {
        "poster_frame": sc.frame_end,
        "layout_px": {"top": TOP_Y, "center": CEN_Y, "columns": COL_Y, "bar": round((5 - bar) * PX), "repeat": REP_Y, "exit": EXIT_Y,
                      "left_x": round(L_X), "right_x": round(R_X), "center_x": CX},
        "label_cap_px": 44,
        "label_lines": {"top": len([c for c in top.children if c.name.startswith("top_label")]),
                        "left": len([c for c in left.children if c.name.startswith("left_label")]),
                        "right": len([c for c in right.children if c.name.startswith("right_label")])},
        "lap_starts": lap_starts,
        "lap_ends": lap_ends,
    }
