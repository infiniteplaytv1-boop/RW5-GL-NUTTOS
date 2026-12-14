#!/usr/bin/env python3
"""Generate genuine Xiaomi Vela .rpk sample packages for testing and simulator import."""
import hashlib
import json
import os
import zipfile

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "rpk", "samples")
os.makedirs(OUT_DIR, exist_ok=True)

SAMPLES = [
    {
        "filename": "trail_compass_1.2.0.rpk",
        "manifest": {
            "package": "com.rw5.compass",
            "name": "Trail Compass",
            "versionName": "1.2.0",
            "versionCode": 12,
            "minAPILevel": 1,
            "deviceTypeList": ["watch"],
            "config": {"designWidth": 432},
            "router": {
                "entry": "pages/index",
                "pages": {"pages/index": {"component": "index"}}
            },
            "permissions": [
                {"name": "hapjs.permission.SENSOR"},
                {"name": "hapjs.permission.DEVICE_INFO"}
            ],
            "features": [{"name": "system.sensor"}, {"name": "system.router"}]
        },
        "ux": "<template><div class='root'><text>{{heading}}° N</text></div></template>\n<script>export default { data: { heading: 318 }, onInit() {} }</script>"
    },
    {
        "filename": "interval_hiit_2.0.1.rpk",
        "manifest": {
            "package": "com.rw5.hiit",
            "name": "HIIT Intervals",
            "versionName": "2.0.1",
            "versionCode": 21,
            "minAPILevel": 1,
            "deviceTypeList": ["watch"],
            "config": {"designWidth": 432},
            "router": {
                "entry": "pages/index",
                "pages": {"pages/index": {"component": "index"}}
            },
            "permissions": [
                {"name": "hapjs.permission.SENSOR"},
                {"name": "hapjs.permission.STORAGE"}
            ],
            "features": [{"name": "system.vibrator"}, {"name": "system.storage"}]
        },
        "ux": "<template><div class='root'><text>HIIT 40/20s</text></div></template>\n<script>export default { data: { round: 1, total: 8 }, onReady() {} }</script>"
    }
]

for item in SAMPLES:
    out_path = os.path.join(OUT_DIR, item["filename"])
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("manifest.json", json.dumps(item["manifest"], indent=2))
        zf.writestr("app.ux", "<script>export default { onCreate() {} }</script>")
        zf.writestr("pages/index/index.ux", item["ux"])
    with open(out_path, "rb") as f:
        sha = hashlib.sha256(f.read()).hexdigest()
    print(f"Built {out_path} (sha256={sha[:16]}...)")
