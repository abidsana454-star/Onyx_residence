#!/usr/bin/env python3
"""
Pilot import helper (roadmap day 117 — pipeline fix for real renders).

Real client renders (D5 / V-Ray / Lumion) often come as JPG and without the meta.json that tools/render-frames writes.
tools/masks/build_masks.py needs  frame_###.png + id_###.png + meta.json.  This makes a scratch folder in that shape:
  - beauty frames → PNG (JPG/WebP converted; transparency kept when present)
  - ID frames copied
  - meta.json: frames = number of pairs, floors = highest floor colour found in the ID pass (red = floor × 8)

Usage: python3 tools/pilot/prep_frames.py <framesDir> <scratchDir> [--floors N] [--id-step 8]
Prints the meta as JSON on the last line.
"""
import json, re, sys
from pathlib import Path
import numpy as np
from PIL import Image

def main():
    src, dst = Path(sys.argv[1]), Path(sys.argv[2])
    args = sys.argv[3:]
    step = int(args[args.index("--id-step") + 1]) if "--id-step" in args else 8
    floors_arg = int(args[args.index("--floors") + 1]) if "--floors" in args else 0
    dst.mkdir(parents=True, exist_ok=True)
    beauty = {m.group(1): f for f in src.iterdir() if (m := re.match(r"frame_(\d{3})\.(png|jpe?g|webp)$", f.name, re.I))}
    ids = {m.group(1): f for f in src.iterdir() if (m := re.match(r"id_(\d{3})\.png$", f.name, re.I))}
    nums = sorted(set(beauty) & set(ids))
    if not nums:
        print("no frame_###/id_### pairs found", file=sys.stderr); sys.exit(1)
    max_floor = 0
    for i, n in enumerate(nums):  # renumber 000… so gaps in the client's numbering don't break the turntable
        Image.open(beauty[n]).convert("RGBA").save(dst / f"frame_{i:03d}.png")
        idimg = Image.open(ids[n]).convert("RGB")
        idimg.save(dst / f"id_{i:03d}.png")
        a = np.asarray(idimg)
        mask = a[..., 2] > 200  # blue = 255 marks building pixels
        if mask.any():
            max_floor = max(max_floor, int(round(a[..., 0][mask].max() / step)))
    meta = {"frames": len(nums), "floors": floors_arg or max_floor, "idStep": step}
    (dst / "meta.json").write_text(json.dumps(meta))
    print(json.dumps(meta))

if __name__ == "__main__":
    main()
