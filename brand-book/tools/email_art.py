"""Makes the light strike for the confirmation email from the rendered stage pictures. Frame 1 is the finished
picture, because Outlook on Windows shows only the first frame.
Usage: python3 tools/email_art.py <folder with mic.png and mic-off.png> <frames folder>, then
ffmpeg -framerate 14 -i <frames>/%03d.png -filter_complex "scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=48[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle" -loop -1 project/email/light-strike.gif"""
import sys, numpy as np
from PIL import Image
src, out = sys.argv[1], sys.argv[2]; W, H = 1000, 420
def load(n):
    im = Image.open(f'{src}/{n}.png').convert('RGB'); h = round(im.height * W / im.width); im = im.resize((W, h), Image.LANCZOS)
    top = h - H - 24; return np.asarray(im.crop((0, top, W, top + H))).astype(float)
off, lit = load('mic-off'), load('mic')
y, x = np.mgrid[0:H, 0:W].astype(float)
edge = np.clip(np.minimum(x, W - x) / 90, 0, 1) * np.clip(y / 70, 0, 1) * np.clip((H - y) / 40, 0, 1); edge = (edge * edge * (3 - 2 * edge))[..., None]
def frame(v): return Image.fromarray(np.clip((off + (lit - off) * v) * edge, 0, 255).astype('uint8'))
levels = [1] + [0] * 5 + [.7, .12, .12, .55, .3] + [.3 + .7 * (1 - (1 - i / 9) ** 2) for i in range(1, 10)]
for i, v in enumerate(levels): frame(v).save(f'{out}/{i:03d}.png')
print(len(levels), 'frames')
