"""원팀 상세(public/oneteam/) 글꼴을 쓰는 글자만 남겨 줄인다 (2027-01-02, 1.6MB → 약 0.2MB).

글꼴은 그대로다: 본문 수트, 제목 에스코어드림 (2026-12-07 결영).
페이지 글을 고쳐 새 글자가 생겨도 깨지지 않는다 — 줄인 파일에 없는 글자는 원래 글꼴 파일에서 받아 온다(느려질 뿐).
글을 많이 고쳤으면 다시 돌린다:
  python3 -m venv /tmp/f && /tmp/f/bin/pip install fonttools brotli && /tmp/f/bin/python scripts/oneteam-fonts.py
"""
import html, os, re, sys, tempfile, urllib.request
from fontTools import subset
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
PAGE = os.path.join(HERE, '../public/oneteam')
OUT = os.path.join(PAGE, 'fonts')
CDN = 'https://cdn.jsdelivr.net/gh/'
SCD = CDN + 'projectnoonnu/noonfonts_six@1.2/S-CoreDream-'
# (이름, 굵기, 원래 파일, 형식, 줄인 파일)
FACES = [
    ('SUIT Variable', '100 900', CDN + 'sun-typeface/SUIT@2/fonts/variable/woff2/SUIT-Variable.woff2', 'woff2', 'suit'),
    ('SCoreDream', '400', SCD + '4Regular.woff', 'woff', 'score-400'),
    ('SCoreDream', '500', SCD + '5Medium.woff', 'woff', 'score-500'),
    ('SCoreDream', '700', SCD + '6Bold.woff', 'woff', 'score-700'),
    ('SCoreDream', '800', SCD + '7ExtraBold.woff', 'woff', 'score-800'),
    ('SCoreDream', '900', SCD + '8Heavy.woff', 'woff', 'score-900'),
]

text = ''
for f in ('index.html', 'thanks.html', 'page.js'):
    text += html.unescape(open(os.path.join(PAGE, f), encoding='utf-8').read())
chars = {ord(c) for c in text if ord(c) >= 32} | set(range(32, 127))


def ranges(cps):
    out, cps = [], sorted(cps)
    start = prev = cps[0]
    for c in cps[1:] + [None]:
        if c is not None and c == prev + 1:
            prev = c
            continue
        out.append(f'U+{start:X}' if start == prev else f'U+{start:X}-{prev:X}')
        start = prev = c
    return ','.join(out)


# 원래 글꼴은 이 페이지에 없는 글자에만 — 글꼴에 아예 없는 글자(그림 글자 등) 때문에 통째로 받지 않게
REST = ranges(set(range(32, 0x10000)) - chars)

os.makedirs(OUT, exist_ok=True)
css = ['/* scripts/oneteam-fonts.py가 만든 파일 — 직접 고치지 않는다 */']
for name, weight, url, fmt, file in FACES:
    with tempfile.NamedTemporaryFile(suffix='.' + fmt) as t:
        t.write(urllib.request.urlopen(url, timeout=60).read())
        t.flush()
        font = TTFont(t.name)
        have = chars & set(font.getBestCmap())
        opt = subset.Options(flavor='woff2', layout_features=['*'], notdef_outline=True)
        s = subset.Subsetter(opt)
        s.populate(unicodes=have)
        s.subset(font)
        font.flavor = 'woff2'
        font.save(os.path.join(OUT, file + '.woff2'))
    head = f"@font-face{{font-family:'{name}';font-weight:{weight};font-display:swap;src:"
    # 줄인 파일에 있는 글자는 줄인 파일, 나중에 새로 생긴 글자만 원래 파일
    css.append(f"{head}url('{url}') format('{fmt}');unicode-range:{REST}}}")
    css.append(f"{head}url('{file}.woff2') format('woff2');unicode-range:{ranges(have)}}}")
open(os.path.join(OUT, 'fonts.css'), 'w', encoding='utf-8').write('\n'.join(css) + '\n')
print(len(chars), '글자')
