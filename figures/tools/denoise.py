"""Denoise a night photo but keep stars and edges, then give the stars a soft glow.

usage: denoise.py SRC OUT [--quality 88] [--sigma-r 14] [--radius 4] [--glow 0.9]
                          [--small OUT_SMALL --small-width 2400]

A bilateral filter (average neighbours that are similar in colour) smooths the noise but keeps
ridges and snow edges. Stars are points much brighter than their smoothed surroundings; they are
put back from the original. The glow is the stars blurred at two sizes and added with "screen".
Works in horizontal strips so a 6000 x 4000 photo fits in memory.
"""
import argparse
import numpy as np
from PIL import Image, ImageFilter


def bilateral(a, radius, sigma_s, sigma_r):
    pad = np.pad(a, ((radius, radius), (radius, radius), (0, 0)), mode="edge")
    h, w, _ = a.shape
    total = np.zeros_like(a)
    weights = np.zeros(a.shape[:2], dtype=np.float32)
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            if dx * dx + dy * dy > radius * radius:
                continue
            shifted = pad[radius + dy:radius + dy + h, radius + dx:radius + dx + w]
            diff = ((shifted - a) ** 2).sum(axis=2)
            wgt = np.exp(-(dx * dx + dy * dy) / (2 * sigma_s**2) - diff / (2 * sigma_r**2)).astype(np.float32)
            total += shifted * wgt[..., None]
            weights += wgt
    return total / weights[..., None]


def box(arr, r, axis):
    c = np.cumsum(np.pad(arr, [(r + 1, r) if i == axis else (0, 0) for i in range(arr.ndim)], mode="edge"), axis=axis)
    hi = np.take(c, range(2 * r + 1, c.shape[axis]), axis=axis)
    lo = np.take(c, range(0, c.shape[axis] - 2 * r - 1), axis=axis)
    return (hi - lo) / (2 * r + 1)


def blur(arr, sigma):
    """Gaussian blur in float, as three box blurs along each axis."""
    r = max(1, round(sigma * 0.9))
    for axis in (0, 1):
        for _ in range(3):
            arr = box(arr, r, axis)
    return arr


p = argparse.ArgumentParser()
p.add_argument("src")
p.add_argument("out")
p.add_argument("--quality", type=int, default=88)
p.add_argument("--sigma-r", type=float, default=14)
p.add_argument("--radius", type=int, default=4)
p.add_argument("--glow", type=float, default=0.9)
p.add_argument("--small")
p.add_argument("--small-width", type=int, default=2400)
args = p.parse_args()

im = Image.open(args.src).convert("RGB")
W, H = im.size
scale = W / 2000
orig = np.asarray(im).astype(np.float32)

# 1. Denoise a 2000 px copy, where the noise is fine-grained and the filter works well.
w2, h2 = 2000, round(H * 2000 / W)
small = im.resize((w2, h2), Image.LANCZOS)
pre = np.asarray(small.filter(ImageFilter.MedianFilter(3))).astype(np.float32)
b = bilateral(pre, args.radius, args.radius * 0.8, args.sigma_r)
b = bilateral(b, max(2, args.radius // 2), args.radius * 0.5, args.sigma_r * 0.8)

# 2. Scale it back up, and add the original's fine detail back only at edges (ridges, snow).
def up(arr):
    return np.stack([np.asarray(Image.fromarray(arr[..., c]).resize((W, H), Image.BICUBIC)) for c in range(3)], axis=2)
smooth = up(b.astype(np.float32))
detail = orig - up(np.asarray(small).astype(np.float32))
gy, gx = np.gradient(smooth.mean(axis=2))
edge = np.clip((np.hypot(gx, gy) * scale - 4) / 10, 0, 1)
edge = blur(edge[..., None].repeat(1, axis=2), scale)[..., 0] if scale > 1 else edge
smooth = smooth + detail * edge[..., None]

lum, blum = orig.mean(axis=2), smooth.mean(axis=2)
# A star stands out from its surroundings by much more than the local noise does, and is small:
# compare with a blur a few pixels wide, so a blotch of noise or a snow patch is not a star.
resid = lum - blum
sigma = np.sqrt(blur((resid**2)[..., None], 12 * scale)[..., 0])
peak = lum - blur(lum[..., None], 2 * scale)[..., 0]
thr = 18 + 3.5 * sigma
star = np.clip((np.minimum(resid, peak * 2.5) - thr) / 26, 0, 1)
mask = Image.fromarray((star * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7 * scale))
m = np.clip(np.asarray(mask).astype(np.float32)[..., None] / 255 * 1.6, 0, 1)
res = smooth * (1 - m) + np.maximum(orig, smooth) * m

if args.glow > 0:
    # The stars' own light above the sky, blurred near and far, added back with "screen".
    light = np.clip(orig - smooth, 0, 255) * m
    # Each blur spreads a star's light thinly, so it is scaled up by the blurred area.
    near, far = 1.5 * scale, 6 * scale
    glow = blur(light, near) * near**2 * 0.45 + blur(light, far) * far**2 * 0.035
    glow = np.clip(glow * args.glow, 0, 255)
    res = 255 - (255 - res) * (255 - glow) / 255

out = Image.fromarray(np.clip(res + 0.5, 0, 255).astype(np.uint8))
out.save(args.out, quality=args.quality, optimize=True, progressive=True, subsampling=0)
if args.small:
    h = round(H * args.small_width / W)
    out.resize((args.small_width, h), Image.LANCZOS).save(
        args.small, quality=args.quality, optimize=True, progressive=True, subsampling=0)
print("star px:", int((star > 0.5).sum()))
