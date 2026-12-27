"""Build the public brand book site into the portal's public/brand-book/ folder.

Run from anywhere: python3 -I brand-book/tools/site.py
It reads brand-book/project (the design system source) and brand-book/ai-kit (the skill),
and writes plain static files that GitHub Pages serves with no sign-in.
"""
import html, json, pathlib, re, shutil, zipfile

B = pathlib.Path(__file__).resolve().parent.parent
P = B / 'project'

def bundle(ext):
    """bundle.css/js plus every fragment in components/_parts, in name order."""
    base = (P / 'components' / ('bundle.' + ext)).read_text()
    return (base + ''.join('\n' + f.read_text() for f in sorted((P / 'components' / '_parts').glob('*.' + ext)))).replace('{{VERSION}}', (P / 'VERSION').read_text().strip())

K = B / 'ai-kit' / 'tedx-stage'
SRC = B / 'site-src'
OUT = B.parent / 'public' / 'brand-book'
SITE = 'https://koala3353.github.io/tedx-core-workspace/brand-book/'
CLAUDE_DS = 'https://claude.ai/artifact/QVQfcMNg4GR96SQvYYYUvm'
DRIVE = 'https://drive.google.com/file/d/1HN8wMply37ppMEngZqRAWv1hsxAI9jRe/view'
LOGO_DARK = '/_blob/abc10a5df8b03ed8197d6ffad0e1e175'
LOGO_LIGHT = '/_blob/8f463a03ca04e691ae53379b7fe9a8f3'
import time
VERSION = time.strftime('%Y%m%d%H%M')

BLURB = {
    'Accordion': 'Expandable questions and answers for the FAQ, which open on a soft spring.',
    'Agenda': "The event programme, in which the session in progress is highlighted.",
    'Button': 'Buttons in four levels of emphasis, with a press response and a busy state that resolves to completed.',
    'Card': 'Surfaces that group related content, from a resting card up to the hero card.',
    'Countdown': 'The time remaining until the event, shown as a label, a large figure or rolling digits.',
    'EmptyState': 'An empty stage and one explanatory sentence, for sections with no content yet.',
    'Logo': 'The supplied lockup on dark and light grounds, with the rules for placing it.',
    'Reveal': 'Five scroll entrances (rise, focus, wipe, curtain and spotlight), together with a word-by-word title.',
    'SignUpForm': 'A sample that shows the form components working together. Nothing on it is sent or stored.',
    'Loaders': 'Four loading animations in five sizes, together with a loading line for page changes.',
    'LoadingLogo': 'The event logo coming into focus under a passing light, in three sizes, for longer waits.',
    'SiteFooter': "The footer and the 'What is TEDx?' text that TED requires on the homepage.",
    'ConfirmationEmail': 'The registration email in HTML, with the ticket, a QR code and the details for the day.',
    'Skeleton': 'Placeholders for text, speakers, the programme, tickets and forms, crossed by a soft light while content loads.',
    'SpeakerCard': 'Speaker portraits that move from black and white to colour as the light reaches them.',
    'StageLight': 'A rendered stage with one lamp, in five variations, for page openings and other principal moments.',
    'Status': 'Compact labels that pair a mark with a word, so that status never relies on colour alone.',
    'Tabs': 'A segmented control for switching views, and an underlined version for page sections.',
    'Ticket': 'A printed white ticket with a perforated stub, presented once registration is complete.',
    'TitleSequence': 'The opening title, in which the bars part, the light rises and the logo comes into focus.',
    'LitText': 'A short passage whose words brighten one after another as the reader scrolls.',
    'LineUp': 'Speaker portraits side by side, in which the chosen one widens and gains its colour.',
    'TearTicket': 'The ticket with a stub that tears off along its perforation, for checking in at the door.',
    'CurtainOpen': 'Velvet curtains that draw apart across a wide picture as the reader scrolls.',
    'ProgrammeBoard': 'A board of flipping letters that shows what is on stage and what follows.',
    'SpeakerProfile': 'A speaker card that opens into a full profile, with its photograph moving into place.',
    'Gallery': 'Event photographs that open into a viewer, with captions and credits below.',
    'PageTransition': 'A light, a curtain or a fade that carries the reader from one page to the next.',
    'SessionStack': 'Session cards that stay in place and stack, so that every title remains in view.',
    'SectionIndex': 'A numbered index for long pages, which follows the section being read.',
    'TimeWheel': 'Three wheels for choosing a time by touch, which suit forms on phones.',
    'SiteHeader': 'The site navigation, which becomes a full menu on phones.',
    'NoticeBanner': 'One line above the page for news that every visitor needs, such as a change of time.',
    'TalkVideo': 'A talk that loads from YouTube only once the visitor chooses to play it.',
    'SponsorList': 'Sponsors by level for the sponsors page, because TEDx does not allow them on the homepage.',
    'VenueBlock': 'The address, directions and access information, with a link to a map.',
    'Toaster': 'Brief confirmations that appear at the foot of the screen, stack neatly and then dismiss themselves.',
}

GROUP_ORDER = ['Brand', 'Actions', 'Forms', 'Pickers', 'Overlays', 'Feedback', 'Loading', 'Content', 'Motion']


# ---------- tiny markdown renderer (enough for this book) ----------
def inline(t):
    t = html.escape(t, quote=False)
    codes = []
    def keep(m):
        codes.append('<code>' + m.group(1) + '</code>')
        return '\x00%d\x00' % (len(codes) - 1)
    t = re.sub(r'`([^`]+)`', keep, t)
    t = re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', lambda m: '<a href="%s">%s</a>' % (m.group(2), m.group(1)), t)
    t = re.sub(r'\*\*([^*]+)\*\*', r'<strong>\1</strong>', t)
    t = re.sub(r'(?<![\w*])\*([^*\n]+)\*(?![\w*])', r'<em>\1</em>', t)
    t = re.sub(r'(?<![\w])_([^_\n]+)_(?![\w])', r'<em>\1</em>', t)
    t = re.sub(r'\x00(\d+)\x00', lambda m: codes[int(m.group(1))], t)
    return t


def md(src, shift=0):
    lines = src.strip('\n').split('\n')
    out, i = [], 0
    while i < len(lines):
        l = lines[i]
        if not l.strip():
            i += 1; continue
        if l.startswith('```'):
            lang = l[3:].strip(); i += 1; buf = []
            while i < len(lines) and not lines[i].startswith('```'):
                buf.append(lines[i]); i += 1
            i += 1
            out.append(code_block('\n'.join(buf), lang))
            continue
        m = re.match(r'^(#{1,4})\s+(.*)', l)
        if m:
            lvl = min(6, len(m.group(1)) + shift)
            txt = m.group(2)
            out.append('<h%d id="%s">%s</h%d>' % (lvl, slug(txt), inline(txt), lvl))
            i += 1; continue
        if l.startswith('|'):
            rows = []
            while i < len(lines) and lines[i].startswith('|'):
                rows.append([c.strip() for c in lines[i].strip().strip('|').split('|')]); i += 1
            head, body = rows[0], [r for r in rows[1:] if not all(re.match(r'^:?-+:?$', c) for c in r)]
            t = '<div class="table"><table><thead><tr>' + ''.join('<th>%s</th>' % inline(c) for c in head) + '</tr></thead><tbody>'
            t += ''.join('<tr>' + ''.join('<td>%s</td>' % inline(c) for c in r) + '</tr>' for r in body)
            out.append(t + '</tbody></table></div>')
            continue
        if re.match(r'^(\s*)([-*]|\d+\.)\s', l):
            ordered = bool(re.match(r'^\s*\d+\.', l))
            items = []
            while i < len(lines) and (re.match(r'^\s*([-*]|\d+\.)\s', lines[i]) or (lines[i].startswith('  ') and lines[i].strip())):
                if re.match(r'^\s*([-*]|\d+\.)\s', lines[i]) and not lines[i].startswith('  '):
                    items.append(re.sub(r'^\s*([-*]|\d+\.)\s+', '', lines[i]))
                else:
                    items[-1] += ' ' + lines[i].strip()
                i += 1
            tag = 'ol' if ordered else 'ul'
            out.append('<%s>%s</%s>' % (tag, ''.join('<li>%s</li>' % inline(x) for x in items), tag))
            continue
        buf = []
        while i < len(lines) and lines[i].strip() and not re.match(r'^(#{1,4}\s|```|\||\s*([-*]|\d+\.)\s)', lines[i]):
            buf.append(lines[i].strip()); i += 1
        out.append('<p>%s</p>' % inline(' '.join(buf)))
    return '\n'.join(out)


def code_block(code, lang=''):
    return ('<div class="code"><div class="code__bar"><span>%s</span><button class="copy" type="button" data-copy>Copy</button></div>'
            '<pre tabindex="0"><code>%s</code></pre></div>') % (html.escape(lang or 'text'), html.escape(code))


def slug(t):
    return re.sub(r'[^a-z0-9]+', '-', re.sub(r'<[^>]+>|`', '', t).lower()).strip('-')


def sections(src, level='## '):
    """Split markdown on a heading level -> [(title, body)]."""
    parts, cur, buf = [], None, []
    for l in src.split('\n'):
        if l.startswith(level):
            if cur is not None or buf:
                parts.append((cur, '\n'.join(buf)))
            cur, buf = l[len(level):].strip(), []
        else:
            buf.append(l)
    parts.append((cur, '\n'.join(buf)))
    return parts


def shipped(t):
    """Markup that people copy uses the stage pictures, because the stock photographs stay on this site."""
    t = re.sub(r'<img src="/_sample/(speaker|hall)-(\d)\.webp"([^>]*?) alt="[^"]*"', lambda m: '<img src="stage/%s.webp"%s alt="[Describe the photograph]"' % ('photo-' + m.group(2) if m.group(1) == 'speaker' else 'seats', m.group(3)), t)
    t = re.sub(r'/_sample/hall-\d', 'stage/seats', t); t = re.sub(r'/_sample/speaker-(\d)', r'stage/photo-\1', t)
    t = re.sub(r' *<p class="tx-cap"[^>]*>[^<]*(?:stock photograph|models in)[^<]*</p>\n?', '', t)
    t = t.replace('This is a stock photograph of another hall, so replace it with a picture of the venue. ', '').replace('This is a stock photograph of another hall. ', '')
    return t.replace('/_stage/', 'stage/')


# ---------- read the system ----------
readme = (P / 'README.md').read_text()
top = dict(sections(readme, '## '))
intro = top.get(None, '').strip()
visual = dict(sections(top['Visual foundations'], '### '))
motion_md = (P / 'motion.md').read_text()
language_md = (P / 'language.md').read_text()
tokens = json.loads((P / 'tokens.json').read_text())
skill_md = (K / 'SKILL.md').read_text()

comps = []
for d in sorted((P / 'components').iterdir()):
    pv, rd = d / 'preview.html', d / 'README.md'
    if d.name == 'Cover' or not pv.exists() or not rd.exists():
        continue
    raw = pv.read_text()
    meta = {k: a or b for k, a, b in re.findall(r'(\w+)=(?:"([^"]*)"|(\d+))', raw.split('\n', 1)[0])}
    body = re.search(r'<body>\n?(.*)</body>', raw, re.S)
    style = re.search(r'<style>(.*?)</style>', raw, re.S)
    snippet = (body.group(1).strip() if body else '')
    if style and style.group(1).strip():
        snippet = '<style>' + style.group(1).rstrip() + '\n</style>\n' + snippet
    if (d / 'code.html').exists():
        snippet = (d / 'code.html').read_text().strip()
    rtext = rd.read_text().strip()
    rtext = re.sub(r'^# .*\n+', '', rtext)
    summary = re.split(r'(?<=\.)\s', rtext.split('\n')[0], 1)[0]
    added = 'Intentional addition' in rtext
    comps.append({
        'id': d.name.lower(), 'name': {'LineUp': 'Speaker line-up', 'TearTicket': 'Tear-off ticket', 'OtpCode': 'One-time code', 'FileDrop': 'File upload', 'ConfirmationEmail': 'Confirmation email', 'VenueBlock': 'Venue'}.get(d.name, re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', d.name).capitalize()), 'dir': d.name,
        'group': meta.get('group', 'Content'), 'height': int(meta.get('height', 320)),
        'subtitle': meta.get('subtitle', ''), 'summary': BLURB.get(d.name, summary), 'added': added,
        'guide': md(rtext, 1), 'code': shipped(snippet),
    })
comps.sort(key=lambda c: (GROUP_ORDER.index(c['group']) if c['group'] in GROUP_ORDER else 99, c['name']))


# ---------- foundations pages ----------
def swatches():
    rows = []
    for t in tokens['color']['tokens']:
        v = t['value']
        rows.append('<div class="sw"><div class="sw__chips"><span style="background:%s"></span><span style="background:%s"></span></div>'
                    '<div class="sw__txt"><code>--%s</code><span class="mono">%s / %s</span><p>%s</p></div></div>'
                    % (v['dark'], v['light'], t['name'], v['dark'], v['light'], inline(t['usage'])))
    return '<div class="sws">' + ''.join(rows) + '</div>'


def type_specimens():
    fam = tokens['type']['families']
    out = []
    for g in tokens['type']['groups']:
        for s in g['styles']:
            size = s['fontSize']
            shown = min(int(size.rstrip('px')), 64)
            out.append('<div class="spec"><div class="spec__meta"><code>%s</code><span class="mono">%s / %s / %s</span><p>%s</p></div>'
                       '<div class="spec__sample" style="font-family:%s;font-size:%dpx;line-height:%s;font-weight:%s;letter-spacing:%s">%s</div></div>'
                       % (s['name'], size, s['lineHeight'], s['fontWeight'], inline(s.get('usage', '')),
                          html.escape(fam[g['family']], quote=True), shown, s['lineHeight'], s['fontWeight'], s.get('letterSpacing', 'normal'),
                          html.escape(s.get('sample', 'The quick brown fox'))))
    return '<div class="specs">' + ''.join(out) + '</div>'


def scale(kind):
    out = []
    for t in tokens[kind]['tokens']:
        v = t['value']
        if kind == 'spacing':
            vis = '<span class="bar" style="width:%s"></span>' % v
        elif kind == 'radius':
            vis = '<span class="rad" style="border-radius:%s"></span>' % (v if v != '999px' else '999px')
        else:
            vis = '<span class="shd" style="box-shadow:%s"></span>' % html.escape(v['dark'], quote=True)
            v = 'dark and light'
        out.append('<div class="sc"><div class="sc__vis">%s</div><code>--%s</code><span class="mono">%s</span><p>%s</p></div>'
                   % (vis, t['name'], html.escape(str(v)), inline(t['usage'])))
    return '<div class="scs scs--%s">' % kind + ''.join(out) + '</div>'


def token_table(kind):
    t = tokens[kind]
    rows = ''.join('<tr><td><code>--%s</code></td><td class="mono">%s</td><td>%s</td></tr>' % (x['name'], html.escape(x['value']), inline(x['usage'])) for x in t['tokens'])
    return '<p class="note">%s</p><div class="table"><table><thead><tr><th>Token</th><th>Value</th><th>Use</th></tr></thead><tbody>%s</tbody></table></div>' % (inline(t['note']), rows)


tedx_md = (P / 'tedx-rules.md').read_text()
ai_prompt = re.search(r'```text\n(.*?)```', (P / 'use-with-ai.md').read_text(), re.S).group(1).strip()
TEDX_SHORT = (P / 'tedx-rules-short.md').read_text().strip()
ai_prompt = ai_prompt.replace('{{TEDX_RULES}}', 'TEDx rules. ' + TEDX_SHORT.replace('\n\n', '\n').replace('`', ''))

pages = [
    {'id': 'start', 'title': 'Get started', 'kicker': 'Overview',
     'lead': 'This page explains how to load the system and build a page with it, and it lists the components added for the public website.',
     'html': md(intro) + md('## Using this system\n' + top['Using this system'], 0) + md('## Intentional additions\n' + top['Intentional additions'], 0)},
    {'id': 'choosing', 'title': 'Choosing a component', 'kicker': 'Foundations',
     'lead': 'Several components do similar work, so this page says which one suits each situation.',
     'html': md(re.sub(r'^# .*\n\n[^\n]*\n', '', (P / 'choosing.md').read_text()), 0)},
    {'id': 'forms', 'title': 'Forms', 'kicker': 'Foundations',
     'lead': 'The form components are building blocks. They check answers in the browser, while your own page and server send and store them.',
     'html': md(re.sub(r'^# .*\n\n[^\n]*\n', '', (P / 'forms.md').read_text()), 0)},
    {'id': 'language', 'title': 'Language and tone', 'kicker': 'Foundations',
     'lead': 'Our writing is formal, clear and courteous, in complete sentences with explicit connections. This page sets the standard and provides examples.',
     'html': md(re.sub(r'^# .*\n\n[^\n]*\n', '', language_md), 0).replace('<table><thead><tr><th>Before</th>', '<table class="ba"><thead><tr><th>Before</th>')},
    {'id': 'tedx', 'title': 'TEDx rules', 'kicker': 'Foundations',
     'lead': 'TED sets requirements for every TEDx event. This page states them for people and for AI tools, and they take priority over the rest of this book.',
     'html': md(re.sub(r'^# .*\n\n[^\n]*\n', '', tedx_md), 0) },
    {'id': 'colour', 'title': 'Colour', 'kicker': 'Foundations',
     'lead': 'The palette is a near-black ground, neutral text and TED red used once per view. Each swatch shows the dark value first, followed by the light value.',
     'html': md(visual['Colour']) + '<h2 id="tokens">Colour tokens</h2>' + swatches()},
    {'id': 'type', 'title': 'Typography', 'kicker': 'Foundations',
     'lead': 'Inter is the typeface that TED names as its standard, so it is used throughout. Headings are set in bold to echo the logo, and reading text stays light and open.',
     'html': md(visual['Type']) + '<h2 id="styles">Type styles</h2>' + type_specimens()},
    {'id': 'space', 'title': 'Space and shape', 'kicker': 'Foundations',
     'lead': 'Spacing follows a 4px base, corners are softly rounded, and fine rules separate content in preference to boxes.',
     'html': md(visual['Space, shape and layout']) + md(visual['Focus and states'] and '## Focus and states\n' + visual['Focus and states'])
             + '<h2 id="spacing">Spacing</h2>' + scale('spacing') + '<h2 id="radius">Radius</h2>' + scale('radius') + '<h2 id="elevation">Elevation</h2>' + scale('shadow')},
    {'id': 'motion', 'title': 'Motion', 'kicker': 'Foundations',
     'lead': 'Motion carries the character of the brand and is modelled on stage lighting. This page lists every animation with its timing.',
     'html': md(re.sub(r'^# .*\n', '', motion_md), 0) + '<h2 id="durations">Duration tokens</h2>' + token_table('duration') + '<h2 id="easing">Easing tokens</h2>' + token_table('easing')},
    {'id': 'imagery', 'title': 'Logo, icons and imagery', 'kicker': 'Foundations',
     'lead': 'Only the supplied logo artwork and the icons in the SVG library may be used, and photographs always show real people.',
     'html': md('## Logo\n' + top['Logo'] + '\n## Iconography\n' + top['Iconography'] + '\n## Imagery\n' + top['Imagery'])
             + '<div class="logos"><figure class="logos__dark"><img src="assets/tedx-logo-on-dark.png" alt="TEDxAteneodeManilaU logo, white name"><figcaption>tedx-logo-on-dark.png</figcaption></figure>'
               '<figure class="logos__light"><img src="assets/tedx-logo-on-light.png" alt="TEDxAteneodeManilaU logo, near-black name"><figcaption>tedx-logo-on-light.png</figcaption></figure></div>'},
]

SVG = json.loads((P / 'svg' / 'index.json').read_text())
svg_md = (P / 'svg.md').read_text().replace('{{ICONS}}', str(len(SVG['icons']))).replace('{{GRAPHICS}}', str(len(SVG['graphics'])))
def svg_page():
    h = '<div class="svgs"><div class="svgs__find"><label for="svgq">Search the icons</label><input class="tx-input" id="svgq" type="search" autocomplete="off" placeholder="For example, date or parking"><p id="svgn" role="status"></p></div><div class="svgs__cols"><div class="svgs__list">'
    for g in dict.fromkeys(i['group'] for i in SVG['icons']):
        h += '<section data-svgs><h3>%s</h3><ul>' % html.escape(g)
        for i in [x for x in SVG['icons'] if x['group'] == g]:
            art = (P / 'svg' / 'icons' / (i['name'] + '.svg')).read_text().strip().replace('<svg ', '<svg aria-hidden="true" ', 1)
            h += '<li><button type="button" data-svg="%s" data-use="%s" aria-pressed="false">%s<span>%s</span></button></li>' % (i['name'], html.escape(i['use'], quote=True), art, i['name'])
        h += '</ul></section>'
    h += '</div><aside class="svgs__one" id="svgone" aria-live="polite"></aside></div></div><h2 id="graphics">Graphics</h2><ul class="gfx">'
    for x in SVG['graphics']:
        art = (P / 'svg' / 'graphics' / (x['name'] + '.svg')).read_text().strip().replace('<svg ', '<svg aria-hidden="true" ', 1)
        h += '<li><div class="gfx__art">%s</div><b>%s</b><p>%s.</p><a class="tx-btn tx-btn--secondary tx-btn--sm" href="assets/svg/graphics/%s.svg" download>Download</a></li>' % (art, x['name'], html.escape(x['use']), x['name'])
    h += '</ul><h2 id="certificate">Certificate</h2><div class="cert"><img src="assets/svg/certificate.svg" width="1123" height="794" loading="lazy" alt="Certificate of participation with the logo, a space for the name, two signatures and a picture of the lit stage"></div><div class="dl"><a class="tx-btn tx-btn--secondary" href="assets/svg/certificate.svg" download>Download the certificate</a><a class="tx-btn tx-btn--secondary" href="tedx-svg-library.zip" download>Download every SVG (.zip)</a></div>'
    return h
pages.insert(1, {'id': 'svg', 'title': 'SVG library', 'kicker': 'Foundations',
     'lead': 'Every icon and line graphic on the event website comes from this library. Select an icon to copy or download it.',
     'html': svg_page() + md(re.sub(r'^# .*\n\n[^\n]*\n', '', svg_md), 0)})
pages.insert(1, {'id': 'innovating', 'title': 'Designing beyond the book', 'kicker': 'Foundations',
     'lead': 'The components are the minimum standard, not the limit. This page says what stays fixed, what is open, and how to add something new safely.',
     'html': md(re.sub(r'^# .*\n\n[^\n]*\n', '', (P / 'innovating.md').read_text()), 0)})
pages.insert(1, {'id': 'sample', 'title': 'Sample page', 'kicker': 'Foundations',
     'lead': 'This is a complete event page made only from the components in this book, so you can see how they work together.',
     'html': '<div class="device device--laptop"><div class="device__screen"><iframe src="mockups/event.html" title="Sample event page at laptop size" loading="lazy"></iframe></div></div>'
             '<div class="device-row"><div class="device device--phone"><div class="device__screen"><iframe src="mockups/event.html" title="Sample event page at phone size" loading="lazy"></iframe></div></div>'
             '<div class="device-note"><h2 id="scroll">Scroll inside either screen</h2><p>Both screens show the same live page. The theme lights word by word, the portraits open into profiles, the sessions stack and the curtain parts.</p>'
             '<p>The page uses stock photographs so that you can judge the design with real faces. The people are models, so none of them may appear on the event website.</p>'
             '<p><a class="tx-btn tx-btn--secondary" href="mockups/event.html" target="_blank" rel="noopener">Open the page on its own</a></p></div></div>'
             + md((P / 'assets' / 'samples' / 'README.md').read_text().split('\n', 2)[2].split('They come from', 1)[1].join(['## Where the photographs come from\n\nThey come from', '']))})

pages.append({'id': 'changes', 'title': 'Version and changes', 'kicker': 'Foundations',
              'lead': 'The current version is %s. This page lists what changed, and what to check before you update.' % (P / 'VERSION').read_text().strip(),
              'html': md(re.sub(r'^# .*\n', '', (P / 'CHANGELOG.md').read_text()), 0)})

data = {
    'site': SITE, 'claude': CLAUDE_DS, 'drive': DRIVE, 'zip': 'tedx-stage-skill.zip', 'version': VERSION, 'release': (P / 'VERSION').read_text().strip(),
    'prompt': ai_prompt, 'skill': skill_md,
    'groups': [g for g in GROUP_ORDER if any(c['group'] == g for c in comps)],
    'components': comps, 'pages': pages, 'starter': 'tedx-stage-starter.zip',
}

# ---------- write the site ----------
if OUT.exists():
    shutil.rmtree(OUT)
(OUT / 'assets' / 'fonts').mkdir(parents=True)
(OUT / 'previews').mkdir()
(OUT / 'skill').mkdir()

shutil.copy(P / 'tokens.css', OUT / 'assets' / 'tokens.css')
shutil.copy(P / 'tokens.json', OUT / 'assets' / 'tokens.json')
for f in (P / 'fonts').iterdir():
    shutil.copy(f, OUT / 'assets' / 'fonts' / f.name)
css = bundle('css').replace(LOGO_DARK, 'tedx-logo-on-dark.png').replace(LOGO_LIGHT, 'tedx-logo-on-light.png')
(OUT / 'assets' / 'stage.css').write_text(css)
js = bundle('js').replace("'" + LOGO_DARK + "'", 'LOGO').replace('(function () {', "(function () {\n  var LOGO = document.currentScript && document.currentScript.src ? new URL('tedx-logo-on-dark.png', document.currentScript.src).href : 'tedx-logo-on-dark.png';", 1)
(OUT / 'assets' / 'stage.js').write_text(js)
for f in (K / 'assets').iterdir():  # the smaller, minified and typed files made by skill.py
    if f.is_file() and not (OUT / 'assets' / f.name).exists():
        shutil.copy(f, OUT / 'assets' / f.name)
for f in ('tedx-logo-on-dark.png', 'tedx-logo-on-light.png'):
    shutil.copy(P / 'assets' / 'Logos' / f, OUT / 'assets' / f)

shutil.copytree(P / 'email', OUT / 'assets' / 'email')
shutil.copytree(P / 'assets' / 'stage', OUT / 'assets' / 'stage')
shutil.copytree(P / 'assets' / 'samples', OUT / 'assets' / 'samples')
shutil.copytree(P / 'svg', OUT / 'assets' / 'svg')
with zipfile.ZipFile(OUT / 'tedx-svg-library.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('tedx-svg-library/README.md', svg_md)
    for f in sorted((P / 'svg').rglob('*')):
        if f.is_file() and f.name != '.DS_Store': z.write(f, 'tedx-svg-library/' + str(f.relative_to(P / 'svg')))

theme_js = "document.documentElement.dataset.theme=new URLSearchParams(location.search).get('theme')==='light'?'light':'dark';(function(c){if(c)addEventListener('load',function(){c.split(',').forEach(function(s,i){setTimeout(function(){var e=document.querySelector(s);if(e)e.click();},300+i*200);});});})(new URLSearchParams(location.search).get('open'));"
for c in comps:
    raw = (P / 'components' / c['dir'] / 'preview.html').read_text().split('\n', 1)[1]
    raw = raw.replace('<html lang="en">', '<html lang="en" data-theme="dark"%s>' % (' data-align="top"' if c['group'] in ('Pickers', 'Overlays') else ''))
    raw = raw.replace('</title>', '</title>\n<meta name="robots" content="noindex">\n<script>%s</script>\n<link rel="stylesheet" href="../assets/tokens.css?v=%s">\n<link rel="stylesheet" href="../assets/stage.css?v=%s">\n<link rel="stylesheet" href="../preview.css?v=%s">\n<script src="../assets/stage.js?v=%s"></script>' % (theme_js, VERSION, VERSION, VERSION, VERSION), 1)
    raw = raw.replace('/_stage/', '../assets/stage/').replace('/_sample/', '../assets/samples/').replace(LOGO_DARK, '../assets/tedx-logo-on-dark.png').replace(LOGO_LIGHT, '../assets/tedx-logo-on-light.png')
    (OUT / 'previews' / (c['dir'] + '.html')).write_text(raw)

(OUT / 'mockups').mkdir()
raw = (P / 'mockups' / 'event.html').read_text().replace('<html lang="en">', '<html lang="en" data-theme="dark">')
raw = raw.replace('</title>', '</title>\n<meta name="robots" content="noindex">\n<link rel="stylesheet" href="../assets/tokens.css?v=%s">\n<link rel="stylesheet" href="../assets/stage.css?v=%s">\n<script src="../assets/stage.js?v=%s"></script>' % (VERSION, VERSION, VERSION), 1)
raw = raw.replace('/_stage/', '../assets/stage/').replace('/_sample/', '../assets/samples/').replace(LOGO_DARK, '../assets/tedx-logo-on-dark.png')
(OUT / 'mockups' / 'event.html').write_text(raw)

# skill: raw files (so an AI can fetch them) and the zip
for f in K.rglob('*'):
    if f.is_file() and f.name != '.DS_Store':
        dest = OUT / 'skill' / f.relative_to(K)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(f, dest)
with zipfile.ZipFile(OUT / 'tedx-stage-skill.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for f in sorted(K.rglob('*')):
        if f.is_file() and f.name != '.DS_Store':
            z.write(f, 'tedx-stage/' + str(f.relative_to(K)))
shutil.copy(OUT / 'tedx-stage-skill.zip', B / 'ai-kit' / 'tedx-stage-skill.zip')

# starter kit: one zip for any coding agent. Each tool finds its own instruction file at the
# repository root, and every one of them points at the same tedx-stage/ folder.
SK = '.agents/skills/tedx-stage/'
desc = re.search(r'^description: (.*)$', skill_md, re.M).group(1)
short = ('# TEDxAteneodeManilaU event website\n\n'
         'Every page, component, style and piece of copy here follows the TEDxAteneodeManilaU Stage brand system. It is installed as a skill in `%s`.\n\n'
         '- Before building anything, read `%sSKILL.md`. If your tool supports skills, it loads this by itself as "tedx-stage".\n'
         '- For a component, open `%sreferences/components/INDEX.md` and then only the one file you need. Never load them all.\n'
         '- Before finishing, run `node %sscripts/check-tedx.mjs <pages folder> --home <homepage.html>` and fix what it lists.\n\n'
         '## In brief\n\n' % (SK, SK, SK, SK)) + ai_prompt + '\n'
kit = {
    'AGENTS.md': short,
    'GEMINI.md': short,
    'CLAUDE.md': '@AGENTS.md\n',
    '.claude/skills/tedx-stage/SKILL.md': '---\nname: tedx-stage\ndescription: %s\n---\n\nRead `%sSKILL.md` from the repository root and follow it. Every path in it is relative to `%s`.\n' % (desc, SK, SK),
    '.cursor/rules/tedx-stage.mdc': '---\ndescription: TEDxAteneodeManilaU Stage brand, motion, copy and TEDx rules\nalwaysApply: true\n---\n\n' + short,
    '.github/copilot-instructions.md': short,
    '.windsurf/rules/tedx-stage.md': short,
    '.clinerules/tedx-stage.md': short,
}
(OUT / 'agents').mkdir()
for name, text in kit.items():
    (OUT / 'agents' / name.replace('/', '__')).write_text(text)
with zipfile.ZipFile(OUT / 'tedx-stage-starter.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for name, text in kit.items():
        z.writestr(name, text)
    for f in sorted(K.rglob('*')):
        if f.is_file() and f.name != '.DS_Store':
            z.write(f, SK + str(f.relative_to(K)))

# llms.txt: a short map for AI tools, and llms-full.txt with everything in one file
COMP = SITE + 'skill/references/components/'
REF = SITE + 'skill/references/'
llms = ['# TEDxAteneodeManilaU Stage', '',
        '> Brand, motion and component system for the TEDxAteneodeManilaU event website. This page holds the rules that always apply, followed by a map. Read this page first, and then open only the files that the task needs. The full book is very long, so do not load it unless asked.', '',
        'Load, in order: %sassets/tokens.css, %sassets/stage.css, %sassets/stage.js. Set <html data-theme="dark">.' % (SITE, SITE, SITE), '',
        '## Rules that always apply', '', ai_prompt, '',
        '## Guides', '',
        '- [Skill and page recipe](%sskill/SKILL.md): set-up, hard rules, page recipe and every helper in one table' % SITE,
        '- [TEDx rules in full](%stedx-rules.md): homepage, sponsors, photographs, video, social media, press, speakers' % REF,
        '- [Language and tone](%slanguage.md): read before writing any wording' % REF,
        '- [Designing beyond the book](%sinnovating.md): what stays fixed, what is open, and how to add something new' % REF,
        '- [SVG library](%ssvg.md): the required icons and graphics, by meaning' % REF,
        '- [Choosing a component](%schoosing.md): which of several similar components to use' % REF,
        '- [Forms](%sforms.md): what each control submits, options, checking, React and other frameworks' % REF,
        '- [Changes](%sCHANGELOG.md): the current version and what changed' % REF,
        '- [Types](%sassets/stage.d.ts): every helper with its options, for TypeScript' % SITE,
        '- [Motion](%smotion.md): every animation with its timing' % REF,
        '- [Tokens](%sassets/tokens.css): colours, sizes, spacing and easing' % SITE,
        '', '## Components (open only the one you need)', '']
for g in data['groups']:
    llms += ['### ' + g, ''] + ['- [%s](%s%s.md): %s' % (c['name'], COMP, c['dir'], c['summary']) for c in comps if c['group'] == g] + ['']
llms += ['## Optional', '',
         '- [The whole book in one file](%sllms-full.txt): for tools that search an uploaded file' % SITE,
         '- [Skill zip](%stedx-stage-skill.zip): for Claude, ChatGPT and Gemini' % SITE,
         '- [Starter kit](%stedx-stage-starter.zip): for a repository' % SITE]
(OUT / 'llms.txt').write_text('\n'.join(llms) + '\n')
comp_files = [f.read_text() for f in sorted((K / 'references' / 'components').glob('*.md')) if f.name != 'INDEX.md']
full = [skill_md, '\n---\n', tedx_md, '\n---\n', readme, '\n---\n', (P / 'innovating.md').read_text(), '\n---\n', (K / 'references' / 'svg.md').read_text(), '\n---\n', language_md, '\n---\n', (P / 'choosing.md').read_text(), '\n---\n', (P / 'forms.md').read_text(), '\n---\n', motion_md, '\n---\n', '\n\n'.join(comp_files),
        '\n---\n# Tokens (JSON)\n\n```json\n' + json.dumps(tokens, indent=1) + '\n```\n']
(OUT / 'llms-full.txt').write_text('\n'.join(full))

(OUT / 'data.js').write_text('window.BOOK=' + json.dumps(data, ensure_ascii=False) + ';\n')
if (SRC / 'thumbs').exists():
    shutil.copytree(SRC / 'thumbs', OUT / 'thumbs')
for f in ('site.css', 'site.js', 'preview.css'):
    shutil.copy(SRC / f, OUT / f)
shell = (SRC / 'index.html').read_text().replace('{{V}}', VERSION).replace('{{COUNT}}', str(len(comps)))
(OUT / 'index.html').write_text(shell)
print('built', len(comps), 'components,', len(pages), 'pages ->', OUT)
