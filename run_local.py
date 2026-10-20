"""Start the Vue/Vite frontend from PyCharm Run (no Python dependencies)."""
import os
import sys
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)
node = shutil.which("node") or "/usr/local/bin/node"
vite = ROOT / "node_modules/vite/bin/vite.js"
if not Path(node).is_file():
    raise SystemExit("Node.js not found. Install Node.js 22.12+.")
if not vite.is_file():
    raise SystemExit("Dependencies missing. Run npm ci in the project terminal.")
print("MAJLIS: http://127.0.0.1:5173 — stop with the PyCharm Stop button", flush=True)
args = [node, str(vite), "--host", "127.0.0.1", "--port", "5173", "--strictPort"]
if "--api" in sys.argv:
    args += ["--mode", "api"]
os.execv(node, args)
