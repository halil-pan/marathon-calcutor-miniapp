"""Inventory uploadable source bytes, NOT DevTools/server packaged size."""
import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "miniprogram"
files = [
    {"path": str(p.relative_to(root)), "bytes": p.stat().st_size,
     "sha256": hashlib.sha256(p.read_bytes()).hexdigest()}
    for p in sorted(root.rglob("*")) if p.is_file()
]
print(json.dumps({"sourceRoot": "native-wechat/miniprogram", "sourceBytes": sum(f["bytes"] for f in files),
                  "packagedBytes": None, "scope": "source inventory only; no compiled/server/device size evidence", "files": files}, indent=2))
