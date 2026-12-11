"""A tiling grain tile: mostly brightness noise with a little colour, quantised to a small palette."""
import sys
import numpy as np
from PIL import Image

size, base, amp, chroma_amt, out = int(sys.argv[1]), float(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4]), sys.argv[5]
rng = np.random.default_rng(7)
lum = base + amp * rng.standard_normal((size, size, 1))
chroma = chroma_amt * rng.standard_normal((size, size, 3))
rgb = np.clip(lum + chroma, 0, 255).astype(np.uint8)
Image.fromarray(rgb).quantize(32, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(out, optimize=True)
