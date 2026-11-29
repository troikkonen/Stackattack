# Makes the small game images in assets/ from the source textures in tex-src/ (three.js examples textures).
import os, sys
from PIL import Image, ImageEnhance, ImageOps
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S, A = os.path.join(R, 'tex-src'), os.path.join(R, 'assets')
os.makedirs(A, exist_ok=True)
def save(im, name, q=82): im.save(os.path.join(A, name), 'WEBP', quality=q, method=6)
# wood planks for the blocks, grey-ish so a hue tint takes well
w = Image.open(os.path.join(S, 'hardwood2_diffuse.jpg')).convert('RGB').resize((512, 256), Image.LANCZOS)
save(w, 'wood.webp')
# brick for the tower's plinth
b = Image.open(os.path.join(S, 'brick_diffuse.jpg')).convert('RGB').resize((256, 256), Image.LANCZOS)
save(b, 'brick.webp')
# grass for the ground
g = Image.open(os.path.join(S, 'grasslight-big.jpg')).convert('RGB').resize((256, 256), Image.LANCZOS)
save(g, 'grass.webp')
# brushed dark metal for the anvil, from the marbled 'disturb' texture
m = Image.open(os.path.join(S, 'disturb.jpg')).convert('L').resize((256, 256), Image.LANCZOS)
m = ImageOps.autocontrast(m, cutoff=2)
m = Image.eval(m, lambda v: int(58 + v * 0.42))
m = Image.merge('RGB', (m, Image.eval(m, lambda v: min(255, v + 4)), Image.eval(m, lambda v: min(255, v + 10))))
save(m, 'metal.webp')
s = Image.open(os.path.join(S, 'spark1.png')).convert('RGBA')
s.save(os.path.join(A, 'spark.png'))
for f in sorted(os.listdir(A)): print(f, os.path.getsize(os.path.join(A, f)))
