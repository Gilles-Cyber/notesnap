"""Génère les icônes de la PWA à partir du logo (mêmes coordonnées que BrandLogo.vue, viewBox 40)."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "public" / "icons"
FOREST, EMERALD, GOLD, GOLD_DEEP, WHITE = "#123D2A", "#16A36A", "#F5C542", "#D9A520", "#FFFFFF"


def icon(size: int, logo_share: float) -> Image.Image:
    """Fond plein (compatible « maskable ») ; le logo occupe `logo_share` du côté, au centre."""
    ss = 4
    S = size * ss
    img = Image.new("RGB", (S, S), FOREST)
    d = ImageDraw.Draw(img)
    k = S * logo_share / 35.0  # le logo mesure 35 unités de large
    ox, oy = S / 2 - 20 * k, S / 2 - 19.5 * k  # centre du logo : (20, 19.5)
    p = lambda x, y: (ox + x * k, oy + y * k)
    d.rounded_rectangle([*p(4, 14), *p(36, 37)], radius=7 * k, fill=EMERALD)
    for r, c in ((7.5, WHITE), (4.5, FOREST)):
        d.ellipse([*p(20 - r, 26 - r), *p(20 + r, 26 + r)], fill=c)
    d.ellipse([*p(31 - 1.6, 19 - 1.6), *p(31 + 1.6, 19 + 1.6)], fill=GOLD)
    d.polygon([p(11, 11), p(11, 15.5), p(20, 18.5), p(29, 15.5), p(29, 11), p(20, 15)], fill=GOLD_DEEP)
    d.polygon([p(20, 2), p(2.5, 9), p(20, 16), p(37.5, 9)], fill=GOLD)
    return img.resize((size, size), Image.Resampling.LANCZOS)


for name, size, share in (("icon-192.png", 192, 0.62), ("icon-512.png", 512, 0.62), ("apple-touch-icon.png", 180, 0.68)):
    icon(size, share).save(OUT / name, optimize=True)
    print(name, (OUT / name).stat().st_size // 1024, "Ko")
