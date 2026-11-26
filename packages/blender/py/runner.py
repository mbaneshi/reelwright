"""Headless entry point for every template (issue #111).

    blender -b --factory-startup --offline-mode --python-exit-code 1 \
        --python runner.py -- /abs/job.json

The job (written by client.ts) names a template file and carries already-validated params.
Templates are trusted repo code; the agent only ever supplies data. The last stdout line
starting with MARKER is the machine-readable result — success or the stage that failed. No
marker at all means Blender died (crash, kill) before it could report.
"""
import importlib.util
import json
import os
import sys
import time
import traceback

import bpy

MARKER = "__MYTODO_BLENDER_RESULT__"


class StageError(Exception):
    def __init__(self, stage, error):
        super().__init__(error)
        self.stage = stage


def report(payload):
    print(MARKER + json.dumps(payload, ensure_ascii=False), flush=True)


def stage(name, fn, *args):
    try:
        return fn(*args)
    except StageError:
        raise
    except Exception as e:  # noqa: BLE001 — everything becomes a reported stage failure
        raise StageError(name, f"{type(e).__name__}: {e}\n{traceback.format_exc(limit=6)}")


def render_video(sc, path, alpha):
    r = sc.render
    r.film_transparent = alpha
    ims = r.image_settings
    ims.media_type = "VIDEO"  # 5.x: must precede file_format
    ims.file_format = "FFMPEG"
    r.ffmpeg.format = "QUICKTIME"
    r.ffmpeg.codec = "PRORES"
    r.ffmpeg.ffmpeg_prores_profile = "4444"
    ims.color_mode = "RGBA" if alpha else "RGB"  # only valid after the codec is set
    r.filepath = path
    bpy.ops.render.render(animation=True)


def render_still(sc, path, frame, alpha):
    r = sc.render
    r.film_transparent = alpha
    ims = r.image_settings
    ims.media_type = "IMAGE"
    ims.file_format = "PNG"
    ims.color_mode = "RGBA" if alpha else "RGB"
    sc.frame_set(frame)
    r.filepath = path
    bpy.ops.render.render(write_still=True)


def setup(job):
    sys.path[:0] = [job["pydeps"], os.path.dirname(os.path.abspath(__file__))]
    import lib  # imports the shaping libs: a missing dependency fails here, by name
    return lib


def load_template(path):
    spec = importlib.util.spec_from_file_location("template", path)
    template = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(template)
    return template


def main():
    job = json.load(open(sys.argv[sys.argv.index("--") + 1]))
    t = {}
    mark = time.time()

    def lap(name):
        nonlocal mark
        now = time.time()
        t[name] = round(now - mark, 3)
        mark = now

    try:
        lib = stage("setup", setup, job)
        template = stage("load_template", load_template, job["template_path"])
        sc = stage("setup", lib.reset_scene, job)
        lap("setup")
        info = stage("build", template.build, sc, job["params"], job) or {}
        lap("build")
        stage("validate_scene", lib.validate_scene, sc, job)
        lap("validate_scene")
        out = job["outputs"]
        stage("render_still", render_still, sc, out["poster"], info.get("poster_frame", sc.frame_end), job["alpha"])
        lap("render_still")
        if out.get("master"):
            stage("render_video", render_video, sc, out["master"], job["alpha"])
            lap("render_video")
    except StageError as e:
        report({"ok": False, "stage": e.stage, "error": str(e), "timings": t})
        sys.exit(1)
    report({
        "ok": True,
        "blender": bpy.app.version_string,
        "frames": sc.frame_end,
        "timings": t,
        "info": info,
    })


main()
