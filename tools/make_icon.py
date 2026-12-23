from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
ASSETS.mkdir(parents=True, exist_ok=True)


def create_icon() -> None:
    size = 512
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Rounded indigo gradient-like background card
    draw.rounded_rectangle([24, 24, size - 24, size - 24], radius=112, fill=(79, 70, 229, 255))
    # Subtle warm highlight rim
    draw.rounded_rectangle([32, 32, size - 32, size - 32], radius=104, outline=(165, 180, 252, 110), width=6)

    # Toolbox body (warm ivory cream)
    box_left, box_top, box_right, box_bottom = 104, 176, 408, 384
    draw.rounded_rectangle([box_left, box_top, box_right, box_bottom], radius=36, fill=(252, 250, 246, 255))

    # Toolbox handle
    draw.rounded_rectangle([190, 122, 322, 194], radius=24, outline=(252, 250, 246, 255), width=22)

    # Lid seam & clasp
    draw.rectangle([box_left, 248, box_right, 260], fill=(224, 231, 255, 255))
    draw.rounded_rectangle([224, 226, 288, 286], radius=16, fill=(79, 70, 229, 255))
    draw.rounded_rectangle([240, 242, 272, 270], radius=8, fill=(252, 250, 246, 255))

    # 3 colorful micro-app dots (BookMG Indigo, MusicMG Blue, Douban Green)
    dots = [
        (166, 328, (79, 70, 229, 255)),
        (256, 328, (0, 113, 227, 255)),
        (346, 328, (46, 139, 87, 255)),
    ]
    for cx, cy, col in dots:
        draw.ellipse([cx - 22, cy - 22, cx + 22, cy + 22], fill=col)

    png_path = ASSETS / "myappmg.png"
    ico_path = ASSETS / "myappmg.ico"
    img.save(png_path, format="PNG")
    img.save(
        ico_path,
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    print(f"Generated {png_path} and {ico_path}")


if __name__ == "__main__":
    create_icon()
