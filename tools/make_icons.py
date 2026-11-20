"""One-off asset generator: square favicon + per-site avatar crops.

Run from repo root:  .\\.venv\\Scripts\\python.exe tools\\make_icons.py
"""
from pathlib import Path

from PIL import Image

STATIC_IMG = Path(__file__).resolve().parent.parent / "static" / "img"
SOURCE = STATIC_IMG / "logo.jpg"


def _square(img: Image.Image, size: int) -> Image.Image:
    """Center-crop to a square, then resize down with high-quality filtering."""
    side = min(img.size)
    left = (img.width - side) // 2
    top = (img.height - side) // 2
    return img.crop((left, top, left + side, top + side)).resize(
        (size, size), Image.LANCZOS
    )


def main() -> None:
    src = Image.open(SOURCE).convert("RGB")

    # Favicon: 32px and 16px corners matter more than detail.
    _square(src, 32).save(STATIC_IMG / "favicon-32.png", optimize=True)

    # Apple touch icon wants 180px and no transparency.
    _square(src, 180).save(STATIC_IMG / "apple-touch-icon.png", optimize=True)

    # Multi-resolution .ico for browsers that ignore PNG favicons.
    ico_source = _square(src, 64)
    ico_source.save(
        STATIC_IMG / "favicon.ico",
        sizes=[(16, 16), (32, 32), (48, 48)],
    )

    # Avatar used in the downloader header and on the auth screens.
    _square(src, 128).save(STATIC_IMG / "avatar.png", optimize=True)

    for name in (
        "favicon-32.png",
        "apple-touch-icon.png",
        "favicon.ico",
        "avatar.png",
    ):
        size = (STATIC_IMG / name).stat().st_size
        print(f"{name}: {size} bytes")


if __name__ == "__main__":
    main()
