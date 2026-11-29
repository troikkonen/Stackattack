# Builds index.html: src/page.tpl.html with /*SOUND*/ = src/sound.inc and /*ASSETS*/ = assets/* inlined as data URIs.
import os, base64, json
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(R, 'assets')
assets = {}
for f in sorted(os.listdir(A)):
    k, ext = os.path.splitext(f)
    mime = {'.webp': 'image/webp', '.png': 'image/png'}[ext]
    assets[k] = 'data:%s;base64,%s' % (mime, base64.b64encode(open(os.path.join(A, f), 'rb').read()).decode())
t = open(os.path.join(R, 'src', 'page.tpl.html')).read()
t = t.replace('/*ASSETS*/', 'const ASSETS = ' + json.dumps(assets) + ';')
t = t.replace('/*SOUND*/', open(os.path.join(R, 'src', 'sound.inc')).read())
open(os.path.join(R, 'index.html'), 'w').write(t)
print('built index.html', len(t))
# artifact.html: the same page for a claude.ai artifact, which wraps the page in its own doctype/head/body
import re
a = t
a = re.sub(r'<!doctype html>\s*<html lang="en">\s*<head>\s*<meta charset="utf-8">\s*<meta name="viewport"[^>]*>\s*', '', a)
a = a.replace('</head>\n<body>\n', '\n').replace('</body>\n</html>\n', '')
open(os.path.join(R, 'artifact.html'), 'w').write(a)
print('built artifact.html', len(a))
