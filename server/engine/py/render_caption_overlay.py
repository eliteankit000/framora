#!/usr/bin/env python3
"""Render clean transparent PNG caption banner overlays for FFmpeg compositing."""
import sys
from PIL import Image, ImageDraw, ImageFont

def load_font(size):
    for candidate in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "C:\\Windows\\Fonts\\arialbd.ttf",
        "C:\\Windows\\Fonts\\segoeui.ttf",
    ):
        try:
            return ImageFont.truetype(candidate, size)
        except Exception:
            continue
    return ImageFont.load_default()

def main():
    if len(sys.argv) < 5:
        raise SystemExit("Usage: render_caption_overlay.py <width> <height> <text> <out_png>")
    w = max(64, int(sys.argv[1]))
    h = max(64, int(sys.argv[2]))
    text = sys.argv[3].strip()[:120]
    out_png = sys.argv[4]

    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    if text:
        draw = ImageDraw.Draw(img)
        font_size = max(18, int(w * 0.042))
        font = load_font(font_size)
        bbox = draw.textbbox((0, 0), text, font=font)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
        pad_x = 18
        pad_y = 10
        box_w = min(int(w * 0.88), tw + pad_x * 2)
        box_h = th + pad_y * 2
        x0 = (w - box_w) // 2
        y0 = int(h * 0.78) - box_h // 2
        draw.rounded_rectangle([x0, y0, x0 + box_w, y0 + box_h], radius=12, fill=(20, 20, 19, 205))
        tx = x0 + (box_w - tw) // 2
        ty = y0 + pad_y - 2
        draw.text((tx, ty), text, font=font, fill=(250, 249, 246, 255))

    img.save(out_png, "PNG")

if __name__ == "__main__":
    main()
