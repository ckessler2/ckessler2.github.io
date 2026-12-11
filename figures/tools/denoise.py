"""Denoise a night photo but keep stars and edges.

A bilateral filter (average neighbours that are similar in colour) smooths the noise but keeps
ridges and snow edges. Stars are found as points much brighter than their smoothed surroundings
and put back from the original.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter


def bilateral(a, radius, sigma_s, sigma_r):
    pad = np.pad(a, ((radius, radius), (radius, radius), (0, 0)), mode="edge")
    h, w, _ = a.shape
    total = np.zeros_like(a)
    weights = np.zeros(a.shape[:2], dtype=np.float32)
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            shifted = pad[radius + dy:radius + dy + h, radius + dx:radius + dx + w]
            diff = ((shifted - a) ** 2).sum(axis=2)
            wgt = np.exp(-(dx * dx + dy * dy) / (2 * sigma_s**2) - diff / (2 * sigma_r**2)).astype(np.float32)
            total += shifted * wgt[..., None]
            weights += wgt
    return total / weights[..., None]


src, out = sys.argv[1], sys.argv[2]
quality = int(sys.argv[3]) if len(sys.argv) > 3 else 88
sigma_r = float(sys.argv[4]) if len(sys.argv) > 4 else 14
im = Image.open(src).convert("RGB")
a = np.asarray(im).astype(np.float32)

# Pre-smooth with a small median to break up hot pixels, then two bilateral passes.
pre = np.asarray(im.filter(ImageFilter.MedianFilter(3))).astype(np.float32)
b = bilateral(pre, 3, 2.5, sigma_r)
b = bilateral(b, 2, 1.5, sigma_r * 0.8)

lum = a.mean(axis=2)
blum = b.mean(axis=2)
star = np.clip((lum - blum - 22) / 26, 0, 1)
mask = Image.fromarray((star * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
m = np.asarray(mask).astype(np.float32)[..., None] / 255
m = np.clip(m * 1.6, 0, 1)
res = b * (1 - m) + np.maximum(a, b) * m
Image.fromarray(np.clip(res + 0.5, 0, 255).astype(np.uint8)).save(
    out, quality=quality, optimize=True, progressive=True, subsampling=0)
print("star px:", int((star > 0.5).sum()))
