# Assembles the page "BFG – tower interface proposals": the template with the styles, the data and the scripts
# inline, the pictures and fonts beside it.
#
#   python3 concept/docs/next/tower-ui/build.py <out folder>
#
# The out folder then holds index.html, img/ and fonts/ and can be opened from any static server or published as an
# artifact. Sources: src/ (page.html is the template; proto.* are the three working phones, page.* the page around
# them; plasma.json the stand-in data for Plasma), protodata.json (names and numbers taken from the game's data on
# 13 December 2026), img/ (the game's own board and tower art and screenshots of the game as it was that day).
import os, shutil, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
if len(sys.argv) < 2:
    sys.exit('usage: python3 build.py <out folder>')
OUT = os.path.abspath(sys.argv[1])


def rd(*p):
    return open(os.path.join(HERE, *p), encoding='utf-8').read()


tpl = rd('src', 'page.html')
data = rd('protodata.json')
plasma = rd('src', 'plasma.json')
out = tpl.replace('/*PROTO_CSS*/', rd('src', 'proto.css')).replace('/*PAGE_CSS*/', rd('src', 'page.css'))
js = ('const D=' + data + ';\n(function(){const P=' + plasma +
      ';D.W.plasma=P.W;for(const w in P.pairs){D.W[w].pairs.plasma=P.pairs[w];}D.aimDef.plasma="shielded";})();\n' +
      rd('src', 'proto.js'))
out = out.replace('/*PROTO_JS*/', js.replace('</script', '<\\/script'))
out = out.replace('/*PAGE_JS*/', rd('src', 'page.js'))

os.makedirs(OUT, exist_ok=True)
open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(out)
shutil.copytree(os.path.join(HERE, 'img'), os.path.join(OUT, 'img'), dirs_exist_ok=True)
os.makedirs(os.path.join(OUT, 'fonts'), exist_ok=True)
for f in ('ChakraPetch-500-latin.woff2', 'ChakraPetch-600-latin.woff2', 'ChakraPetch-700-latin.woff2', 'OFL.txt'):
    shutil.copy(os.path.join(ROOT, 'public', 'fonts', f), os.path.join(OUT, 'fonts', f))
print('wrote', os.path.join(OUT, 'index.html'), len(out) // 1024, 'kB')
