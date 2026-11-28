#!/usr/bin/env python3
"""VISTOON shot frame renderer.

Renders one deterministic PNG per shot from the timeline produced by the planner.
This is a *code-driven* renderer: no generative video model is involved. Each frame is
composed from the shot's text, the selected style palette and typography rules, then
encoded by FFmpeg. Swap this module out to bind a different engine through the adapter.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

FONT_REGULAR = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i: i + 2], 16) for i in (0, 2, 4))


def wrap(draw, text, fnt, max_w):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if draw.textlength(trial, font=fnt) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def render_shot(spec, out_path):
    W, H = spec["width"], spec["height"]
    bg = hex_rgb(spec["palette"][0])
    accent = hex_rgb(spec.get("accent", "#D97757"))
    ink = hex_rgb(spec.get("ink", "#262624"))
    img = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(img)

    margin = int(W * 0.085)
    # subtle geometric motif driven by shot index (deterministic)
    idx = spec["index"]
    r = int(W * 0.30)
    cx = W - int(W * 0.12)
    cy = int(H * 0.20) + (idx % 3) * int(H * 0.02)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=accent, width=max(2, W // 240))
    d.ellipse([cx - r // 2, cy - r // 2, cx + r // 2, cy + r // 2], outline=accent, width=max(1, W // 400))

    # shot badge
    badge_font = font(FONT_BOLD, max(16, W // 44))
    label = "%s · SHOT %02d" % (spec.get("styleName", "FRAMORA").upper(), idx + 1)
    d.text((margin, int(H * 0.08)), label, fill=accent, font=badge_font)

    # headline text
    size = int(W * 0.085)
    text = spec.get("text", "")
    lines = []
    while size > 18:
        fnt = font(FONT_BOLD, size)
        lines = wrap(d, text, fnt, W - margin * 2)
        total_h = len(lines) * int(size * 1.32)
        if total_h <= H * 0.46 and all(d.textlength(l, font=fnt) <= W - margin * 2 for l in lines):
            break
        size -= 3
    fnt = font(FONT_BOLD, size)
    y = int(H * 0.33)
    for line in lines:
        d.text((margin, y), line, fill=ink, font=fnt)
        y += int(size * 1.32)

    # rule + footer
    d.line([margin, int(H * 0.86), margin + int(W * 0.18), int(H * 0.86)], fill=accent, width=max(2, W // 300))
    meta_font = font(FONT_REGULAR, max(14, W // 52))
    d.text((margin, int(H * 0.885)), spec.get("beat", ""), fill=hex_rgb(spec.get("muted", "#77756F")), font=meta_font)
    d.text((margin, H - int(H * 0.048)), "%s  ·  %.1fs" % (spec.get("aspect", "9:16"), spec["duration"]), fill=hex_rgb(spec.get("muted", "#77756F")), font=meta_font)

    # progress dots
    dots = spec.get("totalShots", 1)
    rr = max(3, W // 200)
    for i in range(min(dots, 12)):
        x = W - margin - (min(dots, 12) - i) * (rr * 3)
        col = accent if i <= idx % 12 else (212, 207, 199)
        d.ellipse([x, H - int(H * 0.105), x + rr * 2, H - int(H * 0.105) + rr * 2], fill=col)
    img.save(out_path, "PNG")


def main():
    spec_path, out_dir = sys.argv[1], sys.argv[2]
    with open(spec_path, encoding="utf-8") as fh:
        payload = json.load(fh)
    os.makedirs(out_dir, exist_ok=True)
    for spec in payload["shots"]:
        render_shot(spec, os.path.join(out_dir, spec["file"]))
    with open(os.path.join(out_dir, "shots.json"), "w", encoding="utf-8") as fh:
        json.dump(payload["shots"], fh, indent=2)
    print(json.dumps({"ok": True, "shots": len(payload["shots"])}))


if __name__ == "__main__":
    main()
