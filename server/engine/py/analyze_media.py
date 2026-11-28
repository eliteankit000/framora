#!/usr/bin/env python3
"""VISTOON media analysis worker (runs in an isolated job workspace).

Subcommands
  metrics   : compute real, measurable visual metrics + palette from sampled frames
  contact   : build a storyboard contact sheet from shot PNGs

Everything emitted here is measured from the actual pixels. Dimensions that cannot
be measured (character design intent, rights, typography) are reported as unknown
by the caller, never invented.
"""
import json
import os
import sys
from collections import Counter

from PIL import Image, ImageDraw, ImageFont

DEJAVU = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
DEJAVU_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def load_font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def quantize_palette(img, colors=6):
    small = img.convert("RGB").resize((160, 160))
    q = small.quantize(colors=colors, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette() or []
    counts = Counter(q.getdata())
    out = []
    total = sum(counts.values()) or 1
    for idx, cnt in counts.most_common(colors):
        r, g, b = pal[idx * 3: idx * 3 + 3]
        out.append({"hex": "#%02X%02X%02X" % (r, g, b), "share": round(cnt / total, 3)})
    return out


def metrics(frames_dir, out_path):
    files = sorted(f for f in os.listdir(frames_dir) if f.lower().endswith((".png", ".jpg", ".jpeg")))
    if not files:
        raise SystemExit("no frames found")
    brightness, contrast, saturation, edges = [], [], [], []
    palettes = []
    prev_gray = None
    diffs = []
    for i, f in enumerate(files):
        img = Image.open(os.path.join(frames_dir, f)).convert("RGB")
        px = list(img.resize((96, 96)).getdata())
        n = len(px)
        lum = [(0.2126 * r + 0.7152 * g + 0.0722 * b) for (r, g, b) in px]
        mean = sum(lum) / n
        var = sum((v - mean) ** 2 for v in lum) / n
        brightness.append(round(mean / 255, 4))
        contrast.append(round((var ** 0.5) / 255, 4))
        sat = []
        for (r, g, b) in px:
            mx, mn = max(r, g, b), min(r, g, b)
            sat.append(0 if mx == 0 else (mx - mn) / mx)
        saturation.append(round(sum(sat) / n, 4))
        gray = img.convert("L").resize((128, 128))
        gp = list(gray.getdata())
        w = 128
        e = 0
        for y in range(1, w - 1):
            for x in range(1, w - 1):
                idx = y * w + x
                gx = gp[idx + 1] - gp[idx - 1]
                gy = gp[idx + w] - gp[idx - w]
                e += abs(gx) + abs(gy)
        edges.append(round(e / (w * w * 2) / 255, 4))
        if prev_gray is not None:
            a = list(prev_gray.getdata())
            b = gp
            diffs.append(sum(abs(x - y) for x, y in zip(a, b)) / (len(b) * 255))
        prev_gray = gray
        if i % max(1, len(files) // 4) == 0:
            palettes.extend(quantize_palette(img))

    merged = Counter()
    for p in palettes:
        merged[p["hex"]] += p["share"]
    total = sum(merged.values()) or 1
    palette = [{"hex": h, "share": round(c / total, 3)} for h, c in merged.most_common(6)]

    def avg(xs):
        return round(sum(xs) / len(xs), 4) if xs else 0

    result = {
        "frameCount": len(files),
        "brightness": {"mean": avg(brightness), "min": min(brightness), "max": max(brightness)},
        "contrast": {"mean": avg(contrast)},
        "saturation": {"mean": avg(saturation)},
        "edgeDensity": {"mean": avg(edges)},
        "frameDifference": {"mean": round(sum(diffs) / len(diffs), 4) if diffs else 0.0, "max": round(max(diffs), 4) if diffs else 0.0},
        "palette": palette,
        "tone": "light" if avg(brightness) > 0.66 else "mid" if avg(brightness) > 0.38 else "dark",
        "complexity": "dense" if avg(edges) > 0.09 else "balanced" if avg(edges) > 0.035 else "minimal",
    }
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(result, fh, indent=2)
    print(json.dumps({"ok": True, "frames": len(files)}))


def contact(shots_dir, out_path, title, cols=4, thumb=(320, 569)):
    spec_path = os.path.join(shots_dir, "shots.json")
    with open(spec_path, encoding="utf-8") as fh:
        shots = json.load(fh)
    rows = (len(shots) + cols - 1) // cols
    pad = 16
    header = 64
    W = cols * thumb[0] + pad * (cols + 1)
    H = header + rows * (thumb[1] + 44) + pad * rows + pad
    sheet = Image.new("RGB", (W, H), (250, 249, 246))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 20), title, fill=(38, 38, 36), font=load_font(DEJAVU_BOLD, 22))
    for i, shot in enumerate(shots):
        r, c = divmod(i, cols)
        x = pad + c * (thumb[0] + pad)
        y = header + r * (thumb[1] + 44 + pad)
        p = os.path.join(shots_dir, shot["file"])
        if os.path.exists(p):
            im = Image.open(p).convert("RGB")
            im.thumbnail(thumb)
            sheet.paste(im, (x + (thumb[0] - im.width) // 2, y))
        draw.rectangle([x, y, x + thumb[0], y + thumb[1]], outline=(232, 230, 225))
        label = "%02d  %s" % (shot["index"], shot.get("beat", ""))
        draw.text((x + 2, y + thumb[1] + 6), label[:52], fill=(38, 38, 36), font=load_font(DEJAVU_BOLD, 13))
        draw.text((x + 2, y + thumb[1] + 23), "%ss · %s" % (shot.get("duration"), shot.get("shotType", "")), fill=(119, 117, 111), font=load_font(DEJAVU, 12))
    sheet.save(out_path, "PNG")
    print(json.dumps({"ok": True, "sheet": out_path, "shots": len(shots)}))


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "metrics":
        metrics(sys.argv[2], sys.argv[3])
    elif cmd == "contact":
        contact(sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else "Storyboard")
    else:
        raise SystemExit("unknown command " + cmd)
