"""Draws project/email/voice-line.gif: the line of marks below the logo speaks once, then rests.
Usage: python3 tools/email_art.py   (needs Pillow)"""
import math, pathlib
from PIL import Image, ImageDraw
OUT = pathlib.Path(__file__).resolve().parent.parent / 'project' / 'email' / 'voice-line.gif'
N, W, H, X = 61, 480, 64, 4  # shown at half size, and drawn larger before it is reduced
PEAK = [min(1, (0.2 + 0.8 * abs(math.sin(i * 0.83 + 0.6) * math.cos(i * 0.31)) * (0.6 + 0.4 * math.sin(math.pi * i / (N - 1)))) * 1.15) for i in range(N)]
KEYS = [(0, 0), (0.26, 1), (0.44, 0.4), (0.62, 0.8), (1, 0.07)]
def level(p, h):
    p = max(0, min(1, p))
    for (a, x), (b, y) in zip(KEYS, KEYS[1:]):
        if p <= b:
            k = (p - a) / (b - a); k = k * k * (3 - 2 * k)
            x, y = (x * h if a else 0), (y * h if b < 1 else y)
            return x + (y - x) * k
frames = []
for f in range(44):
    t = f * 50; im = Image.new('L', (W * X, H * X), 0); d = ImageDraw.Draw(im)
    for i, h in enumerate(PEAK):
        s = level((t - abs(i - (N - 1) / 2) * 14) / 1250, h) * H * X / 2; x = (4 + i * (W - 12) / (N - 1)) * X
        if s > 0: d.rounded_rectangle((x, H * X / 2 - s, x + 4 * X, H * X / 2 + s), radius=2 * X, fill=245)
    frames.append(im.resize((W, H), Image.LANCZOS).quantize(16))
frames = frames[::-1][:1] + frames  # apps that do not play it show the first frame, so it starts complete
frames[0].save(OUT, save_all=True, append_images=frames[1:], duration=[60] + [50] * 43 + [4000], optimize=True)
print('voice line', OUT.stat().st_size // 1024, 'kB')
