"""Prepare the claude.ai design system from the same sources as the site.
Usage: python3 -I tools/design_system.py "What changed"   ->  ds-build/project (publish with publish_files, index last)"""
import datetime, json, pathlib, re, shutil, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
P, OUT = ROOT / 'project', ROOT / 'ds-build' / 'project'
SITE = 'https://koala3353.github.io/tedx-core-workspace/brand-book/'
if OUT.exists(): shutil.rmtree(OUT)
def put(rel, text):
    f = OUT / rel; f.parent.mkdir(parents=True, exist_ok=True); f.write_text(text)
def copy(rel):
    f = OUT / rel; f.parent.mkdir(parents=True, exist_ok=True); shutil.copy(P / rel, f)

for rel in ('README.md', 'language.md', 'motion.md', 'tedx-rules.md', 'innovating.md', 'choosing.md', 'forms.md', 'email.md', 'CHANGELOG.md', 'tokens.json', 'tokens.css', 'assets/Logos/README.md'): copy(rel)
for ext in ('css', 'js'):
    parts = sorted((P / 'components' / '_parts').glob('*.' + ext))
    text = '\n'.join([(P / 'components' / ('bundle.' + ext)).read_text()] + [f.read_text() for f in parts])
    text = text.replace('{{VERSION}}', (P / 'VERSION').read_text().strip())
    if ext == 'js':  # the logo lives in the design system's own uploads, not beside the script
        old = "me ? new URL('tedx-logo-on-dark.png', me).href : 'tedx-logo-on-dark.png'"
        assert text.count(old) == 1
        text = text.replace(old, "'/_blob/abc10a5df8b03ed8197d6ffad0e1e175'")
    put('components/bundle.' + ext, text)
for f in (P / 'email').rglob('*'):
    if f.is_file() and f.parent.name != 'small' and not f.name.startswith('.'):
        d = OUT / 'assets' / 'email' / f.relative_to(P / 'email'); d.parent.mkdir(parents=True, exist_ok=True); shutil.copy(f, d)
for f in (P / 'fonts').glob('*.woff2'): copy('fonts/' + f.name)
ix = json.loads((P / 'svg' / 'index.json').read_text())
put('svg.md', (P / 'svg.md').read_text().replace('{{ICONS}}', str(len(ix['icons']))).replace('{{GRAPHICS}}', str(len(ix['graphics']))) + '\n## Index\n\nAll icons are in `assets/svg/sprite.svg` under these names, and the graphics are in `assets/svg/graphics/`. Single icon files are on the website, for example ' + SITE + 'assets/svg/icons/calendar.svg.\n\n' + '\n'.join('- `%s`: %s' % (i['name'], i['use']) for i in ix['icons'] + ix['graphics']) + '\n')
for f in (P / 'svg').rglob('*'):
    if f.is_file() and not f.name.startswith('.') and f.parent.name != 'icons':  # the sprite holds every icon
        d = OUT / 'assets' / 'svg' / f.relative_to(P / 'svg'); d.parent.mkdir(parents=True, exist_ok=True); shutil.copy(f, d)
short = (P / 'tedx-rules-short.md').read_text().strip().replace('\n\n', '\n').replace('`', '')
put('use-with-ai.md', (P / 'use-with-ai.md').read_text().replace('{{TEDX_RULES}}', 'TEDx rules. ' + short))

# Frames that need more room here than on the site, measured at 1000px wide.
HEIGHTS = {'Accordion': 400, 'Countdown': 460, 'EmptyState': 360}
centre = re.sub(r'^/\*.*?\*/\n', '', (ROOT / 'site-src' / 'preview.css').read_text(), flags=re.S)
centre += 'body > .tx-frame { width: 100%; box-sizing: border-box; }\n'  # claude.ai adds its own element first, so :first-child does not match there
for d in sorted((P / 'components').iterdir()):
    pv = d / 'preview.html'
    if not pv.exists(): continue
    html = pv.read_text()
    if d.name in HEIGHTS: html = re.sub(r'height=\d+', 'height=%d' % HEIGHTS[d.name], html, count=1)
    if d.name != 'Cover':
        css = centre.replace('html[data-align="top"] body', 'body') if re.search(r'group="Calendar and time"|<title>(?:Select|Dialog|Popover)<', html) else re.sub(r'html\[data-align.*?\n', '', centre)
        assert '</title>' in html, d.name
        html = html.replace('</title>', '</title>\n<style>\n' + css + '</style>', 1)
    assert '<iframe' not in html, d.name
    put('components/%s/preview.html' % d.name, html)
    rd = d / 'README.md'
    if rd.exists():
        t = rd.read_text()
        put('components/%s/README.md' % d.name, t)

ix = json.loads((P / 'design-system.json').read_text())
ix['lastChange'] = {'by': ix.get('lastChange', {}).get('by', 'Brand book'), 'at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'via': 'Claude Code', 'note': sys.argv[1][:280]}
put('design-system.json', json.dumps(ix, indent=1, ensure_ascii=False) + '\n')
print(sum(f.is_file() for f in OUT.rglob('*')), 'files')
