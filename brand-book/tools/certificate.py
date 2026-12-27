"""Builds project/svg/certificate.svg (A4, landscape) with the logo and the stage picture inside it.
Run after tools/svg.mjs, because that script clears the folder."""
import base64, io, pathlib
from PIL import Image
P = pathlib.Path(__file__).resolve().parent.parent / 'project'
def uri(img, fmt, **k):
    b = io.BytesIO(); img.save(b, fmt, **k); return 'data:image/%s;base64,%s' % (fmt.lower(), base64.b64encode(b.getvalue()).decode())
logo = 'data:image/png;base64,' + base64.b64encode((P / 'assets/Logos/tedx-logo-on-light.png').read_bytes()).decode()
st = Image.open(P / 'assets/stage/stage.webp').convert('RGB'); w = round(900 * 340 / 794); stage = uri(st.crop((800 - w // 2, 0, 800 - w // 2 + w, 900)), 'JPEG', quality=92, subsampling=0)
F = "font-family=\"'Inter Variable', Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif\""
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="297mm" height="210mm" viewBox="0 0 1123 794" role="img" aria-labelledby="cert-title" {F}>
<title id="cert-title">Certificate, TEDxAteneodeManilaU</title>
<rect width="1123" height="794" fill="#ffffff"/>
<image x="783" y="0" width="340" height="794" preserveAspectRatio="xMidYMid slice" xlink:href="{stage}"/>
<image x="64" y="60" width="285" height="44" xlink:href="{logo}"/>
<g fill="#0c0c0c">
<text id="cert-kind" x="64" y="250" font-size="44" font-weight="700" letter-spacing="-1.4">Certificate of participation</text>
<text x="64" y="318" font-size="17" fill="#55555c">This certificate is presented to</text>
<text id="cert-name" x="64" y="378" font-size="46" font-weight="600" letter-spacing="-1.4">[Full name]</text>
<path d="M64 402h655" stroke="#0c0c0c" stroke-width="1"/>
<text font-size="17" fill="#33333a"><tspan id="cert-line-1" x="64" y="442">in recognition of their contribution as [role] at TEDxAteneodeManilaU,</tspan><tspan id="cert-line-2" x="64" y="468">held on Saturday, 17 April 2027, at Leong Hall, Ateneo de Manila University.</tspan></text>
<path d="M64 634h295M424 634h295" stroke="#8c8c92" stroke-width="1"/>
<text id="cert-sign-1" x="64" y="660" font-size="16" font-weight="600">[Name]</text><text id="cert-post-1" x="64" y="682" font-size="14" fill="#55555c">Lead organiser</text>
<text id="cert-sign-2" x="424" y="660" font-size="16" font-weight="600">[Name]</text><text id="cert-post-2" x="424" y="682" font-size="14" fill="#55555c">[Position]</text>
<text x="64" y="742" font-size="12" fill="#55555c">This independent TEDx event is operated under license from TED.</text>
</g>
</svg>
'''
(P / 'svg/certificate.svg').write_text(svg); print('certificate', len(svg) // 1024, 'kB')
