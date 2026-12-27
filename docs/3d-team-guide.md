# 3D team guide — from Blender / 3ds Max to clickable units (P9 week 31)

Simple step-by-step for the 3D team. Pictures are in `docs/guide-images/`.

## What you deliver per camera view
| Files | Name | Rules |
|---|---|---|
| Beauty renders (day) | `frame_001.jpg … frame_120.jpg` | same size for all frames (e.g. 3840×2160), numbered from 001 |
| Night renders (optional) | `night_001.jpg …` | same count + size as day |
| **ID pass** | `ID_001.png … ID_120.png` | same numbers as the renders, PNG, no anti-aliasing, no lights/shadows |
| Colour legend | `legend.csv` | one line per unit: `#E3A21F,A.1.01` |

## Step 1 — Make the ID pass
1. Give every unit (apartment / villa) its own flat colour material — **emission/unlit**, no reflections.
   - Blender: *Material → Emission, strength 1*, render with **Filter size 0 px** (Film), **Standard** view transform, 1 sample.
   - 3ds Max/V-Ray: *VRayMtlWrapper / Multimatte or Render ID*, anti-aliasing **off** for this pass.
2. Everything that is not a unit: **black** (`#000000`).
3. Render the ID pass with the **same camera and frame numbers** as the beauty renders.
4. Export the colour list as `legend.csv` (`colour,unit code`). Unit codes must match the admin panel (e.g. `A.1.01`).
   - No legend? Use the automatic colour of each code (same rule as the admin panel — ask the developer for the script).

## Step 2 — Upload renders
Admin → **Media → Camera views** → choose the view → upload all day frames (and night frames).
Wait until *Automation → Picture sizes* shows them all as **Ready** (small WebP/AVIF copies are made automatically).

![Picture sizes](guide-images/p9-images.jpg)

## Step 3 — Build all masks in one click
Admin → **Media → Mask pipeline**
1. **Camera view**: choose the view.
2. **Upload ID images**: select all `ID_xxx.png` (up to 40 at once is fine — select them all, it sends in batches).
3. **Choose legend**: `legend.csv`.
4. **Build all frames** → it runs in the background (see *Automation → Background jobs*).

![Mask pipeline](guide-images/p9-mask-pipeline.jpg)

## Step 4 — Read the QA report (same page, below)
- **Colours with no unit** → a colour in the picture is not in the legend (or the code is wrong). Fix the legend or the material.
- **Units not found** → the unit is not visible from this camera in that frame. Normal for the back side; a problem if it should be visible.
- **Units with no outline anywhere** → buyers can't click them in this view. Check them.
- Fix single frames by hand on **Media → Masks** (draw tool).

## Step 5 — Check on the website
Open the Masterplan, turn the building, hover units: each should light up in its status colour.

## Background jobs
Everything heavy (sizes, masks, PDFs, sync) shows up here with a progress bar. A failed job tries again by itself;
press **Run again** if it still fails.

![Background jobs](guide-images/p9-jobs.jpg)

## Never
- Don't upload client renders to GitHub or share them outside the team.
- Don't rename frames after uploading masks (the frame numbers link them).
