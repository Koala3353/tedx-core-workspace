import json, pathlib
P = pathlib.Path(__file__).resolve().parent.parent / 'project'
C = [
 # name, dark, light, usage
 ('bg', '#070708', '#eeede9', 'Outermost page background behind the house. Rarely used directly.'),
 ('app-bg', '#0b0b0c', '#f4f3f0', 'The house: default page background. Body text in `ink` reads on it in both themes.'),
 ('s1', '#141416', '#ffffff', 'Surface 1: cards, lists, form fields.'),
 ('s2', '#1a1a1d', '#ffffff', 'Surface 2: raised cards, sheets, hero cards.'),
 ('s3', '#212125', '#ffffff', 'Surface 3: secondary buttons, menus.'),
 ('s4', '#2a2a2f', '#ffffff', 'Surface 4: the highest layer: toasts, save bars, the selected tab.'),
 ('fill-1', 'rgba(255,255,255,0.035)', 'rgba(17,17,17,0.03)', 'Row hover tint.'),
 ('fill-2', 'rgba(255,255,255,0.07)', 'rgba(17,17,17,0.055)', 'Chip and label backgrounds, pressed rows, tab tracks.'),
 ('fill-3', 'rgba(255,255,255,0.12)', 'rgba(17,17,17,0.1)', 'Sheet grab handle, strongest neutral tint.'),
 ('line', 'rgba(255,255,255,0.075)', 'rgba(17,17,17,0.08)', 'Hairline dividers between rows and sections. Decorative only.'),
 ('line-strong', 'rgba(255,255,255,0.2)', 'rgba(17,17,17,0.24)', 'Form field borders and outlined chips (3:1 on surfaces).'),
 ('ink', '#f5f5f2', '#121212', 'Primary text and headings on `app-bg`, `s1` to `s4`. Over 15:1 in both themes.'),
 ('ink-2', '#cbcbc6', '#3b3b38', 'Secondary text: body copy under headings, meta that still matters. Over 9:1 on all surfaces.'),
 ('muted', '#9a9a94', '#62625d', 'Captions, timestamps, hints. 6.4:1 on `s1` dark, 6.1:1 on white.'),
 ('accent', '#eb0028', '#eb0028', 'TED red. Exactly ONE filled red thing per view: the primary action. Also the logo red, countdown dot and progress hairlines. As text it is only for very large type on black; smaller red text uses `accent-ink`.'),
 ('accent-hover', '#ff1a40', '#c90022', 'Hover fill of the primary button.'),
 ('accent-ink', '#ff4562', '#c4001f', 'Red used as TEXT or an icon: links that must be red, danger labels. 5.5:1 on `s1` dark, 6.2:1 on white.'),
 ('on-accent', '#ffffff', '#ffffff', 'Text on an `accent` fill (4.6:1).'),
 ('accent-glow', 'rgba(235,0,40,0.55)', 'rgba(235,0,40,0.35)', 'Soft red light behind the logo x during the title sequence. Never placed under buttons or cards.'),
 ('accent-soft', 'rgba(235,0,40,0.14)', '#fdeaed', 'Red tint ground for a selected or "live" chip. Pair with `accent-ink` text.'),
 ('tone-blue', '#1f4fd8', '#1f4fd8', 'Session colour 1. Fills a speaker card or a session card, with `on-tone` text (6.6:1).'),
 ('tone-teal', '#0b7a6f', '#0b7a6f', 'Session colour 2, used in the same way (5.3:1).'),
 ('tone-plum', '#8a2f74', '#8a2f74', 'Session colour 3, used in the same way (7.4:1).'),
 ('tone-blue-ink', '#93b2ff', '#1f4fd8', 'Session colour 1 as text or a mark on a surface.'),
 ('tone-teal-ink', '#4fd1c0', '#0b6e64', 'Session colour 2 as text or a mark on a surface.'),
 ('tone-plum-ink', '#ef9fd6', '#8a2f74', 'Session colour 3 as text or a mark on a surface.'),
 ('on-tone', '#ffffff', '#ffffff', 'Text on a session colour.'),
 ('ok', '#3ddc84', '#15803d', 'Success fills: checkbox, switch, progress. Never told apart from red by hue alone: always with an icon and a word.'),
 ('ok-ink', '#5be39a', '#166534', 'Success text and icons on surfaces.'),
 ('ok-soft', 'rgba(61,220,132,0.13)', '#e2f4e8', 'Success chip ground.'),
 ('on-ok', '#04140a', '#ffffff', 'Text on an `ok` fill.'),
 ('warn', '#f5b544', '#9a5700', 'Warnings AND form errors. Errors are amber, never red: red is reserved for the brand and the one primary action.'),
 ('warn-soft', 'rgba(245,181,68,0.13)', '#fbefd9', 'Warning chip ground.'),
 ('info', '#86c8ff', '#1d5fc4', 'Informational text and icons.'),
 ('info-soft', 'rgba(134,200,255,0.13)', '#e5eefc', 'Info chip ground.'),
 ('inverse', '#f5f5f2', '#121212', 'Inverse button fill (the white button on dark).'),
 ('on-inverse', '#0b0b0c', '#ffffff', 'Text on `inverse`.'),
 ('focus', '#ffffff', '#000000', 'Keyboard focus ring: 2px solid outline, 3px offset. Over 13:1 on every surface.'),
 ('scrim', 'rgba(0,0,0,0.6)', 'rgba(17,17,17,0.38)', 'Behind sheets and dialogs.'),
 ('toast-bg', '#2a2a2f', '#1b1b1d', 'Toasts stay dark in both themes.'),
 ('toast-ink', '#f5f5f2', '#f5f5f2', 'Toast text.'),
 ('stage-black', '#000000', '#000000', 'The black panel and the title sequence. It stays black in both themes, because the logo needs solid black or white.'),
 ('logo-red', '#eb0028', '#eb0028', 'The x and TEDx in the lockup. Never re-tinted.'),
]
S = [
 ('e1', 'inset 0 1px 0 rgba(255,255,255,0.05), 0 1px 2px rgba(0,0,0,0.5)', '0 0 0 1px rgba(17,17,17,0.06), 0 1px 2px rgba(17,17,17,0.05)', 'Resting cards and lists. Depth on dark comes from a lighter surface plus a 1px top highlight.'),
 ('e2', 'inset 0 1px 0 rgba(255,255,255,0.065), 0 1px 2px rgba(0,0,0,0.45), 0 10px 24px -12px rgba(0,0,0,0.75)', '0 0 0 1px rgba(17,17,17,0.055), 0 1px 2px rgba(17,17,17,0.05), 0 10px 24px -12px rgba(17,17,17,0.18)', 'Raised cards, secondary buttons, the selected tab.'),
 ('e3', 'inset 0 1px 0 rgba(255,255,255,0.075), 0 2px 4px rgba(0,0,0,0.4), 0 20px 44px -18px rgba(0,0,0,0.85)', '0 0 0 1px rgba(17,17,17,0.05), 0 2px 4px rgba(17,17,17,0.05), 0 20px 44px -18px rgba(17,17,17,0.24)', 'Hero cards, speaker cards on hover, the 404 frame.'),
 ('e4', 'inset 0 1px 0 rgba(255,255,255,0.09), 0 4px 10px rgba(0,0,0,0.45), 0 32px 64px -22px rgba(0,0,0,0.9)', '0 0 0 1px rgba(17,17,17,0.05), 0 4px 10px rgba(17,17,17,0.06), 0 32px 64px -22px rgba(17,17,17,0.3)', 'Sheets, toasts, menus: anything floating over the page.'),
]
SP = [('sp-1','4px','Icon to label gap.'),('sp-2','8px','Tight gaps inside chips and buttons.'),('sp-3','12px','Row gaps, gap between stacked fields.'),('sp-4','16px','Default card and list padding on phones.'),('sp-5','20px','Sheet body padding.'),('sp-6','24px','Card padding on laptops, gap between cards.'),('sp-7','32px','Between groups inside a section.'),('sp-8','48px','Between page sections on phones.'),('sp-9','64px','Between page sections on laptops.'),('tap','44px','Minimum touch target. Every control is at least this tall.')]
R = [('r-xs','6px','Checkboxes, status labels, chips and tags.'),('r-control','12px','Buttons, tabs and segmented controls.'),('r-sm','10px','Form fields, icon buttons.'),('r-md','12px','Toasts, disclosure buttons, inline errors.'),('r-lg','14px','Cards and lists.'),('r-xl','18px','Hero cards, sheets, the stage frame.'),('r-pill','999px','Switches, progress tracks and avatars only. Never for buttons or cards.')]
D = [('d-press','110ms','Button press-down (scale 0.97).'),('d-fast','160ms','Hover colour, menu open.'),('d-base','220ms','Page fades, theme switch.'),('d-snappy','340ms','Spring: tabs, markers, press release.'),('d-soft','500ms','Spring: sheets, cards opening.'),('d-settle','580ms','Spring: toggles, a value landing.'),('d-pop','770ms','Spring: a tick or icon popping in.')]
E = [('ease-out','cubic-bezier(0.23, 1, 0.32, 1)','Default for anything entering. Fast start, long settle.'),('ease-in-out','cubic-bezier(0.77, 0, 0.175, 1)','Things moving on screen from A to B.'),('ease-drawer','cubic-bezier(0.32, 0.72, 0, 1)','Bottom sheets on phones.'),('ease-stage','cubic-bezier(0.16, 1, 0.3, 1)','Stage reveals: logo focus, light strike, word rise.'),('ease-shutter','cubic-bezier(0.76, 0, 0.24, 1)','Wipes from edge to edge.'),('ease-lock','cubic-bezier(0.34, 1.4, 0.64, 1)','A small overshoot as something locks into place (the x blades).')]
T = {
 'fonts': [{'family':'Inter Variable','file':'fonts/inter-latin-opsz-normal.woff2','weight':'100 900','style':'normal'},
           ],
 'families': {'display': "'Inter Variable', Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif", 'body': "'Inter Variable', Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif", 'mono': "ui-monospace, 'SF Mono', Menlo, monospace"},
 'groups': [
  {'name':'Display','family':'display','styles':[
   {'name':'stage-title','fontSize':'72px','lineHeight':1.04,'fontWeight':700,'letterSpacing':'-0.02em','sample':'Speakers and programme','usage':'Hero headline on the public site. Fluid: clamp(2.5rem, 1.5rem + 4.5vw, 4.5rem). One per page.'},
   {'name':'display','fontSize':'56px','lineHeight':1.08,'fontWeight':700,'letterSpacing':'-0.02em','sample':'17 April 2027','usage':'Section openers and the big countdown. Fluid: clamp(2.25rem, 1.75rem + 3vw, 3.5rem).'},
   {'name':'h1','fontSize':'40px','lineHeight':1.12,'fontWeight':700,'letterSpacing':'-0.015em','sample':'Speakers','usage':'Page titles. Fluid: clamp(1.875rem, 1.5rem + 1.6vw, 2.5rem).'},
   {'name':'h2','fontSize':'22px','lineHeight':1.15,'fontWeight':700,'letterSpacing':'-0.015em','sample':'Programme','usage':'Section headings.'},
   {'name':'h3','fontSize':'19px','lineHeight':1.25,'fontWeight':700,'letterSpacing':'-0.01em','sample':'Doors open at 1:00 PM','usage':'Card titles.'},
   {'name':'number','fontSize':'40px','lineHeight':1.0,'fontWeight':700,'letterSpacing':'-0.02em','sample':'117','usage':'Countdowns and stats. Always tabular figures (font-variant-numeric: tabular-nums).'},
   {'name':'button','fontSize':'16px','lineHeight':1.2,'fontWeight':600,'letterSpacing':'-0.01em','sample':'Register to attend','usage':'Button labels. Sentence case, verb first.'},
   {'name':'label','fontSize':'14px','lineHeight':1.3,'fontWeight':600,'letterSpacing':'0px','sample':'Email address','usage':'Form labels, tab labels, chips.'},
  ]},
  {'name':'Body','family':'body','styles':[
   {'name':'lead','fontSize':'18px','lineHeight':1.6,'fontWeight':400,'sample':'The programme takes place over a single afternoon.','usage':'The paragraph under a hero headline. Max 52ch.'},
   {'name':'body','fontSize':'16px','lineHeight':1.6,'fontWeight':400,'sample':'Doors open at 1:00 PM, and the first talk begins at 2:00 PM.','usage':'Default reading text. Max 68ch.'},
   {'name':'small','fontSize':'14px','lineHeight':1.45,'fontWeight':400,'sample':'This may be changed later.','usage':'Helper text under a field, card meta.'},
   {'name':'caption','fontSize':'13px','lineHeight':1.4,'fontWeight':400,'sample':'Leong Hall, Ateneo de Manila University','usage':'Timestamps and fine print. Never smaller than 12px.'},
  ]},
 ]}
def norm(v):
  return v.replace(' ', '') if v.startswith('rgba') else v
tokens = {'name':'TEDxAteneodeManilaU Stage','version':1,
 'color':{'themes':[{'id':'dark','name':'Dark (default)'},{'id':'light','name':'Light'}],
          'tokens':[{'name':n,'value':{'dark':d,'light':l},'usage':u} for n,d,l,u in C]},
 'type':T,
 'spacing':{'tokens':[{'name':n,'value':v,'usage':u} for n,v,u in SP]},
 'radius':{'tokens':[{'name':n,'value':v,'usage':u} for n,v,u in R]},
 'shadow':{'tokens':[{'name':n,'value':{'dark':d,'light':l},'usage':u} for n,d,l,u in S]},
 'duration':{'note':'Motion durations. Under prefers-reduced-motion the spring durations drop to 0ms and fades cap at 120ms (bundle.css does this).','tokens':[{'name':n,'value':v,'usage':u} for n,v,u in D]},
 'easing':{'note':'Easing curves. The four springs (spring-snappy, spring-settle, spring-soft, spring-pop) are linear() curves too long for a token: they live in components/bundle.css.','tokens':[{'name':n,'value':v,'usage':u} for n,v,u in E]},
}
(P/'tokens.json').write_text(json.dumps(tokens, indent=1, ensure_ascii=False))
# tokens.css as compiled
L = ['/* TEDxAteneodeManilaU Stage, generated from tokens.json */']
for f in T['fonts']:
  L.append("@font-face { font-family: '%s'; src: url('%s') format('woff2'); font-weight: %s; font-style: %s; font-display: swap; }" % (f['family'], f['file'], f['weight'], f['style']))
# The Latin subset of Inter has no peso sign, so a 1 KB file carries that one character.
# (written here because browsers fetch it only when a page contains the sign)
L.append("@font-face { font-family: 'Inter Variable'; src: url('fonts/inter-peso.woff2') format('woff2'); font-weight: 100 900; font-style: normal; font-display: swap; unicode-range: U+20B1; }")
L.append(':root, [data-theme="dark"] {')
for n,d,l,u in C: L.append('  --%s: %s;' % (n,d))
for n,d,l,u in S: L.append('  --%s: %s;' % (n,d))
L.append('}')
L.append('[data-theme="light"] {')
for n,d,l,u in C:
  if l != d: L.append('  --%s: %s;' % (n,l))
for n,d,l,u in S: L.append('  --%s: %s;' % (n,l))
L.append('}')
L.append(':root {')
for n,v,u in SP+R+D+E: L.append('  --%s: %s;' % (n,v))
for k,v in T['families'].items(): L.append('  --font-%s: %s;' % (k,v))
L.append('}')
for g in T['groups']:
  for s in g['styles']:
    fam = s.get('family', g['family'])
    lh = s['lineHeight']
    ls = '; letter-spacing: %s' % s['letterSpacing'] if 'letterSpacing' in s else ''
    L.append('.%s { font-family: var(--font-%s); font-size: %s; line-height: %s; font-weight: %s%s; }' % (s['name'], fam, '%grem' % (float(s['fontSize'][:-2]) / 16), lh, s['fontWeight'], ls))
(P/'tokens.css').write_text('\n'.join(L)+'\n')
print(len(C), 'colors', sum(len(g['styles']) for g in T['groups']), 'styles')
