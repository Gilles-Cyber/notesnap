"""Génère public/exemple-bulletin.jpg : un bulletin fictif, photographié sur un bureau."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONTS = Path("C:/Windows/Fonts")
ROOT = Path(__file__).resolve().parent.parent
# `python scripts/make-sample.py difficile` : variante moins parfaite, réservée aux tests.
HARD = len(__import__("sys").argv) > 1 and __import__("sys").argv[1] == "difficile"
OUT = ROOT / "tests" / "fixtures" / "bulletin-difficile.jpg" if HARD else ROOT / "public" / "exemple-bulletin.jpg"
ANGLE, BLUR, SHADE = (-3.5, 1.2, 0.45) if HARD else (1.5, 0.7, 0.30)
W, H = 1320, 1010
INK = (28, 30, 38)


def font(name, size):
    return ImageFont.truetype(str(FONTS / name), size)


text, bold = font("arial.ttf", 31), font("arialbd.ttf", 31)
page = Image.new("RGB", (W, H), (250, 249, 244))
d = ImageDraw.Draw(page)
d.text((W / 2, 70), "BULLETIN EXEMPLE (fictif)", font=font("timesbd.ttf", 50), fill=INK, anchor="mm")
d.text((W / 2, 130), "1er trimestre", font=font("times.ttf", 38), fill=INK, anchor="mm")
d.text((70, 190), "Élève : Élève Exemple", font=text, fill=INK)
d.text((W - 70, 190), "Classe : Exemple", font=text, fill=INK, anchor="ra")

rows = [
    ("Matières", "Note/20", "Coef", "Note x Coef", "Appréciation"),
    ("Mathématiques", "16,5", "4", "66", "Très bien"),
    ("Physique", "15", "3", "45", "Bien"),
    ("SVT", "17", "2", "34", "Très bien"),
    ("Français", "14,5", "4", "58", "Bien"),
    ("Anglais", "17", "2", "34", "Très bien"),
    ("TOTAL", "", "15", "237", ""),
]
xs, top, rh = [70, 420, 600, 740, 970, W - 70], 260, 76
bottom = top + rh * len(rows)
d.rectangle((xs[0], top, xs[-1], top + rh), fill=(226, 229, 232))
for i, row in enumerate(rows):
    y = top + i * rh + rh / 2
    f = bold if i in (0, len(rows) - 1) else text
    for c, value in enumerate(row):
        if c in (0, 4):
            d.text((xs[c] + 20, y), value, font=f, fill=INK, anchor="lm")
        else:
            d.text(((xs[c] + xs[c + 1]) / 2, y), value, font=f, fill=INK, anchor="mm")
for i in range(len(rows) + 1):
    d.line((xs[0], top + i * rh, xs[-1], top + i * rh), fill=INK, width=2)
for x in xs:
    d.line((x, top, x, bottom), fill=INK, width=2)
d.text((70, bottom + 75), "Moyenne générale : 15,80/20", font=font("arialbd.ttf", 38), fill=INK, anchor="lm")

# Bureau sombre, ombre portée, légère rotation.
rng = np.random.default_rng(11 if HARD else 7)
SW, SH = 1500, 1180
grain = np.cumsum(rng.normal(0, 1, SH))
grain = (grain - grain.mean()) / grain.std() * 5
desk = np.ones((SH, SW, 3)) * np.array([112, 82, 58]) + grain[:, None, None]
scene = Image.fromarray(desk.clip(0, 255).astype("uint8"))
turn = {"expand": True, "resample": Image.Resampling.BICUBIC}
mask = Image.new("L", (W, H), 255).rotate(ANGLE, **turn)
sheet = page.rotate(ANGLE, **turn)
at = ((SW - sheet.width) // 2, (SH - sheet.height) // 2)
shadow = Image.new("L", (SW, SH), 0)
shadow.paste(mask.point(lambda v: v * 0.5), (at[0] + 10, at[1] + 14))
scene.paste((20, 14, 10), (0, 0, SW, SH), shadow.filter(ImageFilter.GaussianBlur(14)))
scene.paste(sheet, at, mask)

# Éclairage inégal, flou et bruit de capteur.
yy, xx = np.mgrid[0:SH, 0:SW]
light = 1.02 - SHADE * (xx / SW * 0.6 + yy / SH * 0.4)
pixels = np.asarray(scene.filter(ImageFilter.GaussianBlur(BLUR))).astype(float)
pixels = pixels * light[..., None] * np.array([1.0, 0.985, 0.95]) + rng.normal(0, 3, (SH, SW, 1))
Image.fromarray(pixels.clip(0, 255).astype("uint8")).save(OUT, quality=80, optimize=True)
print(OUT, OUT.stat().st_size // 1024, "Ko")
