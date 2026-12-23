"""Draws the light strike for the confirmation email. Frame 1 is the finished picture, because
Outlook on Windows shows only the first frame. Usage: python3 tools/email_art.py <frames dir>"""
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]; W, H = 840, 330
y, x = np.mgrid[0:H, 0:W].astype(float); cx = W / 2; floor = H * .80
def ease(t): t = min(1, max(0, t)); return 1 - (1 - t) ** 4
def pop(t):
    t = min(1, max(0, t)); return 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2
def frame(light, seal, tick):
    img = np.zeros((H, W, 3))
    half = 16 + y * .62; d = np.abs(x - cx) / half
    beam = np.exp(-(d ** 2) * 2.2) * np.clip(1.05 - y / H * .75, 0, 1) * (y < floor + 40) * .34 * np.clip(y / 70, 0, 1) ** .8
    beam *= np.clip((floor + 40 - y) / 70, 0, 1)
    pool = np.exp(-(((x - cx) / 170) ** 2 + ((y - floor) / 20) ** 2)) * .3
    carpet = np.exp(-(((x - cx) / 235) ** 2 + ((y - floor) / 36) ** 2)) * .5
    img += (beam + pool)[..., None] * np.array([255, 247, 236]) * light
    img += carpet[..., None] * np.array([215, 0, 38]) * min(1, light)
    edge = np.clip(np.minimum(x, W - x) / 60, 0, 1) * np.clip((H - y) / 26, 0, 1)
    img = Image.fromarray(np.clip(img * edge[..., None], 0, 255).astype('uint8'))
    if seal > 0.02:
        S = 4; r = 46 * seal; n = 150 * S; m = Image.new('RGBA', (n, n)); g = ImageDraw.Draw(m); c = n / 2
        g.ellipse([c - r * S, c - r * S, c + r * S, c + r * S], fill=(114, 217, 139, 255))
        p = [(-19, 1), (-6, 14), (20, -13)]; a = np.hypot(13, 13); b = np.hypot(26, 27); L = tick * (a + b)
        pts = [p[0]]
        if L > 0:
            t = min(1, L / a); pts.append((p[0][0] + 13 * t, p[0][1] + 13 * t))
            if L > a: t = (L - a) / b; pts.append((p[1][0] + 26 * t, p[1][1] - 27 * t))
            pts = [(c + q[0] * S * seal, c + q[1] * S * seal) for q in pts]; w = 7 * S
            g.line(pts, fill=(4, 32, 20, 255), width=w, joint='curve')
            for q in pts: g.ellipse([q[0] - w / 2, q[1] - w / 2, q[0] + w / 2, q[1] + w / 2], fill=(4, 32, 20, 255))
        m = m.resize((150, 150), Image.LANCZOS); img.paste(m, (int(cx - 75), int(H * .5 - 75)), m)
    return img
fs = [frame(1, 1, 1)] + [frame(0, 0, 0)] * 3
flick = [.35, .1, .7, .3]
fs += [frame(v, 0, 0) for v in flick]
for i in range(1, 25):
    t = i / 24; fs.append(frame(.3 + .7 * ease(t * 1.3), pop((t - .22) / .42) if t > .22 else 0, ease((t - .55) / .45) if t > .55 else 0))
for i, f in enumerate(fs): f.save(f'{out}/{i:03d}.png')
fs[0].save(f'{out}/still.png'); print(len(fs))
