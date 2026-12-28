"""Prepare web/app assets from the supplied MT_LUXE artwork without redrawing it."""
import sys
from pathlib import Path

from PIL import Image


def extract(image, box):
    crop = image.crop(box).convert("RGBA")
    pixels = []
    for red, green, blue, _ in crop.getdata():
        # The artwork is plum on near-white paper. Keep its original dark ink,
        # with a soft edge, while removing the photographed paper background.
        alpha = max(0, min(255, round((235 - min(red, green, blue)) * 255 / 80)))
        pixels.append((red, green, blue, alpha))
    crop.putdata(pixels)
    return crop


source = Image.open(sys.argv[1]).convert("RGB")
root = Path(__file__).resolve().parent.parent / "public"
brand = root / "brand"
brand.mkdir(exist_ok=True)
mark = extract(source, (400, 110, 750, 385))
lockup = extract(source, (282, 110, 794, 542))
mark.save(brand / "mt-luxe-monogram.png", optimize=True)
lockup.save(brand / "mt-luxe-logo.png", optimize=True)
for size in (192, 512):
    icon = Image.new("RGB", (size, size), "#fdf9fc")
    ink = mark.copy()
    ink.thumbnail((round(size * .67), round(size * .67)), Image.Resampling.LANCZOS)
    icon.paste(ink, ((size - ink.width) // 2, (size - ink.height) // 2), ink)
    icon.save(root / f"icon-{size}.png", optimize=True)
