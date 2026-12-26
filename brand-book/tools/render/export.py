"""Turn the renders into the WebP files that ship. Usage: python3 tools/render/export.py <folder with the PNGs>
A picture that has not been rendered yet is skipped, and the existing file stays."""
import sys, pathlib
from PIL import Image
src = pathlib.Path(sys.argv[1]); out = pathlib.Path(__file__).resolve().parents[2] / 'project' / 'assets' / 'stage'; out.mkdir(parents=True, exist_ok=True)
for n in ('stage', 'stage-off', 'stage-wide', 'mic', 'mic-off', 'seats', 'drape', 'photo-1', 'photo-2', 'photo-3', 'photo-4', 'photo-5'):
    f = src / (n + '.png')
    if f.exists(): Image.open(f).convert('RGB').save(out / (n + '.webp'), quality=82, method=6)
beams = [src / ('beam-%02d.png' % i) for i in range(13)]
if all(b.exists() for b in beams):
    strip = Image.new('RGB', (960, 540 * 13))
    for i, b in enumerate(beams): strip.paste(Image.open(b).convert('RGB').resize((960, 540)), (0, 540 * i))
    strip.save(out / 'beams.webp', quality=74, method=6)
print({f.name: round(f.stat().st_size / 1024) for f in sorted(out.glob('*.webp'))})
