#!/usr/bin/env python3
"""Conservatively count all generated files; this does not upload or publish."""
import hashlib
import json
from pathlib import Path
import sys

root = Path(sys.argv[1] if len(sys.argv) > 1 else "dist/releases/miniprogram/wechat")
manifest = json.loads((root / "app.json").read_text())
subroots = [p["root"] for p in manifest.get("subPackages", [])]
sizes = {"main": 0, **dict.fromkeys(subroots, 0)}
wasm = []
for path in sorted(root.rglob("*")):
    if not path.is_file():
        continue
    relative = path.relative_to(root).as_posix()
    package = next((p for p in subroots if relative.startswith(p + "/")), "main")
    sizes[package] += path.stat().st_size
    if path.name.endswith(".wasm.br"):
        wasm.append({"path": relative, "bytes": path.stat().st_size,
                     "sha256": hashlib.sha256(path.read_bytes()).hexdigest()})

limit = 2 * 1024 * 1024
result = {"artifact": str(root), "package_limit_bytes": limit,
          "packages_bytes": sizes, "compressed_wasm": wasm,
          "within_limit": all(n <= limit for n in sizes.values()),
          "evidence_scope": "local file sizes, not WeChat upload/device acceptance"}
print(json.dumps(result, ensure_ascii=False, indent=2))
sys.exit(0 if result["within_limit"] else 1)
