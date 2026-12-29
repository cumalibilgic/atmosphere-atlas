"""Builds public/textures from the NASA based images shipped with the `three-globe` package.

Usage:  python scripts/prepare_textures.py        (needs Pillow and NumPy)
        python scripts/prepare_textures.py --clouds     (cloud layer only)

Outputs
  earth-day-{2k,4k}.webp    NASA Blue Marble, recompressed
  earth-night-{2k,4k}.webp  NASA Black Marble, reduced to a greyscale "city lights only" map
  earth-relief.webp         greyscale: 0 = water, 30..255 = land elevation
  earth-clouds.webp         original procedural cloud cover (decorative, not satellite data)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "node_modules/three-globe/example/img"
OUT = ROOT / "public/textures"
rng = np.random.default_rng(71)


def save(im, name, q):
    im.save(OUT / name, "WEBP", quality=q, method=5)
    print(name, im.size, (OUT / name).stat().st_size // 1024, "KB")


def surfaces():
    day = Image.open(SRC / "earth-blue-marble.jpg").convert("RGB")
    save(day, "earth-day-4k.webp", 80)
    save(day.resize((2048, 1024), Image.LANCZOS), "earth-day-2k.webp", 80)

    n = np.asarray(Image.open(SRC / "earth-night.jpg").convert("RGB")).astype(np.float32) / 255
    # The base map is blue; city lights are the only pixels where red catches up with blue.
    lights = np.clip((n[..., 0] - 0.30 * n[..., 2] - 0.02) * 2.1, 0, 1) ** 0.85
    night = Image.fromarray((lights * 255).astype(np.uint8))
    save(night, "earth-night-4k.webp", 72)
    save(night.resize((2048, 1024), Image.LANCZOS), "earth-night-2k.webp", 76)

    topo = np.asarray(Image.open(SRC / "earth-topology.png").convert("L")).astype(np.float32)
    water = Image.open(SRC / "earth-water.png").convert("L").resize((2048, 1024), Image.LANCZOS)
    land = 1 - np.asarray(water).astype(np.float32) / 255
    relief = land * (30 + topo / 255 * 225)
    save(Image.fromarray(relief.astype(np.uint8)), "earth-relief.webp", 84)


PERM = np.tile(rng.permutation(256), 3)
GRAD = rng.normal(size=(256, 3)).astype(np.float32)
GRAD /= np.linalg.norm(GRAD, axis=1, keepdims=True)


def noise(p):
    i = np.floor(p).astype(np.int32)
    f = (p - i).astype(np.float32)
    i &= 255
    u = f * f * f * (f * (f * 6 - 15) + 10)
    total = np.zeros(p.shape[0], np.float32)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = PERM[PERM[PERM[i[:, 0] + dx] + i[:, 1] + dy] + i[:, 2] + dz]
                g = GRAD[h]
                d = g[:, 0] * (f[:, 0] - dx) + g[:, 1] * (f[:, 1] - dy) + g[:, 2] * (f[:, 2] - dz)
                w = (u[:, 0] if dx else 1 - u[:, 0]) * (u[:, 1] if dy else 1 - u[:, 1]) * (u[:, 2] if dz else 1 - u[:, 2])
                total += w * d
    return total


def fbm(p, octaves, gain=0.52):
    s, a = 0, 1.0
    for o in range(octaves):
        s = s + a * noise(p * 2.03**o + o * 17.3)
        a *= gain
    return s


def rotate(p, axis, angle):
    ca, sa = np.cos(angle)[:, None], np.sin(angle)[:, None]
    return p * ca + np.cross(axis, p) * sa + axis * (p @ axis)[:, None] * (1 - ca)


def clouds(w=2048, h=1024):
    """Weather systems first (where clouds are), then broken texture (what they look like)."""
    lon = (np.arange(w) + 0.5) / w * 2 * np.pi
    lat = np.pi / 2 - (np.arange(h) + 0.5) / h * np.pi
    lon, lat = (a.ravel().astype(np.float32) for a in np.meshgrid(lon, lat))
    p = np.stack([np.cos(lat) * np.cos(lon), np.sin(lat), np.cos(lat) * np.sin(lon)], 1)
    fine_p = p.copy()

    # A few mid-latitude lows wind the large scale up into commas. The fine texture follows only
    # a little, otherwise it smears into brush strokes.
    for _ in range(13):
        sign = rng.choice([-1, 1])
        la = np.radians(sign * rng.uniform(38, 62))
        lo = rng.uniform(0, 2 * np.pi)
        c = np.array([np.cos(la) * np.cos(lo), np.sin(la), np.cos(la) * np.sin(lo)], np.float32)
        d = np.arccos(np.clip(p @ c, -1, 1))
        ang = sign * rng.uniform(1.3, 2.3) * np.exp(-((d / rng.uniform(0.13, 0.22)) ** 2))
        p = rotate(p, c, ang)
        fine_p = rotate(fine_p, c, ang * 0.45)

    deg = np.degrees(lat)
    wide = p * np.array([1, 1.5, 1], np.float32)
    warp = np.stack([fbm(wide * 2.1 + k * 9.1, 4) for k in range(3)], 1)
    systems = fbm(wide * 2.3 + warp * 1.1, 5)
    # Tropical convergence, storm tracks and the dry subtropics in between.
    band = (0.17 * np.exp(-(((deg - 6) / 8) ** 2)) + 0.20 * np.exp(-(((np.abs(deg) - 56) / 16) ** 2))
            - 0.20 * np.exp(-(((np.abs(deg) - 24) / 11) ** 2)))
    cover = np.clip((systems + band + 0.10) / 0.62, 0, 1)

    # Puffy cells: ridged noise eats holes into the cover, more so where the cover is thin.
    cells = 1 - np.abs(fbm(fine_p * 17 + warp * 1.6, 5, 0.56)) * 2.3
    grain = fbm(fine_p * 46 + warp * 2.0, 4, 0.6)
    wisps = fbm(fine_p * np.array([9, 22, 9], np.float32) + warp * 3.0, 5, 0.58)
    texture = 0.55 * cells + 0.55 * grain + 0.75 * wisps
    v = cover * (0.62 + 0.45 * cover) + (texture - 0.42) * (0.62 - 0.30 * cover) * np.clip(cover * 3.2, 0, 1)
    v = np.clip((v - 0.10) / 1.12 + 0.10 * (grain + wisps) * cover, 0, 1) ** 1.2
    save(Image.fromarray((v.reshape(h, w) * 255).astype(np.uint8)), "earth-clouds.webp", 72)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    if "--clouds" not in sys.argv:
        surfaces()
    clouds()
