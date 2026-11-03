import json, sys, re
from pypdf import PdfReader
meta = json.load(open('meta.json')); r = PdfReader('body.pdf')
texts = [re.sub(r'\s+', ' ', pg.extract_text() or '') for pg in r.pages]
out = {}
start = 1
for sid, title in meta['titles'].items():
    t = re.sub(r'\s+', ' ', title)
    for i in range(start, len(texts)):
        if t in texts[i]:
            out[sid] = i + 1; start = i; break
    else: print('NOT FOUND', title)
json.dump(out, open('pages.json', 'w')); print(out, len(texts))
