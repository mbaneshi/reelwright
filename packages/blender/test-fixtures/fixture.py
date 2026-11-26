"""Test-only template: each `mode` exercises one failure or boundary. Never copied into
templates/, so the agent can't reach it."""
import os
import time
import urllib.request

import lib


def _try(fn):
    try:
        fn()
        return "allowed"
    except Exception as e:  # noqa: BLE001
        return f"denied ({type(e).__name__})"


def build(sc, p, job):
    lib.world(sc, p["background"])
    lib.ortho_camera(sc)
    mode = p["mode"]
    if mode == "raise":
        raise RuntimeError("deliberate template bug")
    if mode == "sleep":
        time.sleep(120)
    if mode == "crash":
        # Die without reporting, like a crash would. SIGKILL rather than a real segfault: a
        # SIGSEGV makes macOS show a "Blender quit unexpectedly" dialog on every test run (#145).
        import signal
        os.kill(os.getpid(), signal.SIGKILL)
    if mode == "agx":
        sc.view_settings.view_transform = "AgX"
    if mode == "no_camera":
        sc.camera = None  # the render itself fails
    if mode == "escape":
        home = p["home"]
        return {"security": {
            "network": _try(lambda: urllib.request.urlopen("https://example.com", timeout=5).read(1)),
            "read_repo_env": _try(lambda: open(p["secret_file"]).read(1)),
            "read_ssh": _try(lambda: os.listdir(os.path.join(home, ".ssh"))),
            "write_home": _try(lambda: open(os.path.join(home, "mytodo-sandbox-escape.txt"), "w").write("x")),
            "write_tmp": _try(lambda: open("/tmp/mytodo-sandbox-escape.txt", "w").write("x")),
            "env_has_database_url": "DATABASE_URL" in os.environ,
            "env_keys": sorted(os.environ),
        }}
    return {}
