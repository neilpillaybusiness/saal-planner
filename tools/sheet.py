"""python3 tools/sheet.py out.png WIDTH MAXHEIGHT a.png b.png …  Joins screenshots side by side for review."""
import sys
from PIL import Image
out, w, h, *fs = sys.argv[1:]; w, h = int(w), int(h); ims = []
for f in fs:
    i = Image.open(f).convert('RGB'); i = i.resize((w, round(i.height * w / i.width)), Image.LANCZOS); ims.append(i.crop((0, 0, w, min(h, i.height))))
s = Image.new('RGB', (sum(i.width + 16 for i in ims), max(i.height for i in ims)), 'white'); x = 0
for i in ims: s.paste(i, (x, 0)); x += i.width + 16
s.save(out)
