#!/usr/bin/env python3
"""Shared parts of the GrayGuse manuals: styles, helpers and the PDF pipeline (HTML -> Chromium PDF, two passes
so the contents page has real page numbers). Fonts: Arial (falls back to the metric-identical Liberation Sans)."""
import json, os, re, shutil, subprocess, sys

HB = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(HB, "img")
SN = "GG-1515-L11-000001"
ARN = "ARN 1515-0301-GG"
NSN = "7010-66-151-5153"
WEB = "www.grayguse-fdevices.com.au"
SUPPORT = "support@grayguse-fdevices.com.au"

def img(name, cap, w="100%"):
    ext = "png" if name.startswith("grayguse-") else "jpg"
    return f'<figure><img src="file://{IMG}/{name}.{ext}" style="width:{w}"><figcaption>{cap}</figcaption></figure>'

def table(head, rows, cls=""):
    h = "".join(f"<th>{c}</th>" for c in head)
    b = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows)
    return f'<table class="{cls}"><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table>'

def note(kind, title, body):
    return f'<div class="note {kind}"><b>{title}</b> {body}</div>'

def steps(*items):
    return "<ol class='steps'>" + "".join(f"<li>{i}</li>" for i in items) + "</ol>"

def ul(*items):
    return "<ul>" + "".join(f"<li>{i}</li>" for i in items) + "</ul>"

def kbd(k):
    return f'<span class="kbd{" red" if k in ("F10", "ZEROISE") else ""}">{k}</span>'

CSS = """
@page { size: A4; margin: 22mm 17mm 20mm 17mm; }
* { box-sizing: border-box; }
body { font-family: Arial, 'Liberation Sans', Helvetica, sans-serif; font-size: 10pt; line-height: 1.38; color: #111; margin: 0; }
h1 { font-size: 21pt; margin: 0 0 4mm; padding: 0 0 2mm; border-bottom: 1.4mm solid #e00000; break-after: avoid; letter-spacing: 0.02em; }
h2 { font-size: 14pt; margin: 6mm 0 2mm; padding: 1.2mm 2.5mm; background: #111; color: #fff; break-after: avoid; }
h3 { font-size: 11pt; margin: 4mm 0 1.5mm; color: #b00000; break-after: avoid; text-transform: uppercase; letter-spacing: 0.03em; }
p { margin: 0 0 2.2mm; }
.chapter { break-before: page; }
.sub { break-inside: auto; }
table { width: 100%; border-collapse: collapse; margin: 1.5mm 0 3.5mm; font-size: 8.8pt; }
th { background: #e00000; color: #fff; text-align: left; padding: 1.4mm 2mm; font-weight: 700; }
td { border-bottom: 0.25mm solid #bbb; padding: 1.3mm 2mm; vertical-align: top; }
tr { break-inside: avoid; }
tbody tr:nth-child(even) td { background: #f3f3f3; }
table.narrow { width: 75%; break-inside: avoid; }
table.narrow td:first-child { font-weight: 700; width: 38%; }
table.fkeys td:nth-child(2) { text-align: center; width: 13mm; }
table.fkeys td:first-child { font-weight: 700; width: 24mm; }
table.trouble td:first-child { font-weight: 700; width: 33%; }
table.record td { height: 9mm; }
figure { margin: 2mm 0 4mm; text-align: center; break-inside: avoid; }
figure img { border: 0.35mm solid #111; }
figcaption { font-size: 8pt; color: #555; margin-top: 1mm; font-style: italic; }
.two { display: flex; gap: 4mm; } .two figure { flex: 1; margin-top: 0; } .two img { width: 100% !important; }
.note { border-left: 2.2mm solid; padding: 2mm 3mm; margin: 2mm 0 3mm; font-size: 9.2pt; break-inside: avoid; }
.note.warn { border-color: #e00000; background: #fde8e8; } .note.warn b { color: #b00000; }
.note.caution { border-color: #f0a000; background: #fff5df; }
.note.info { border-color: #333; background: #eee; }
.sig { font-weight: 700; padding: 0.3mm 1.6mm; color: #fff; } .sig.warn { background: #e00000; } .sig.caution { background: #f0a000; color: #000; } .sig.info { background: #333; }
.kbd { display: inline-block; min-width: 9mm; padding: 0.4mm 1.4mm; border: 0.35mm solid #111; border-radius: 1mm; background: #111; color: #fff; font-weight: 700; text-align: center; font-size: 8.5pt; }
.kbd.red { background: #e00000; border-color: #e00000; }
ol.steps { padding-left: 6mm; margin: 1mm 0 3mm; } ol.steps li { margin-bottom: 1.2mm; }
ul { padding-left: 5mm; margin: 1mm 0 3mm; } ul li { margin-bottom: 1mm; }
pre { font-family: 'Liberation Mono', 'Courier New', monospace; font-size: 8.5pt; background: #111; color: #fff; padding: 3mm; }
.small { font-size: 8.3pt; color: #444; }
.toc { width: 100%; font-size: 10.5pt; } .toc td { border: 0; padding: 0.55mm 0; background: none !important; }
.toc td.pg { text-align: right; width: 14mm; font-weight: 700; } .toc tr.subrow td { font-size: 9.3pt; padding-left: 6mm; color: #333; }
.toc td.dots { border-bottom: 0.3mm dotted #888; }
.contrib div { border: 0.4mm solid #111; padding: 3mm 4mm; margin-bottom: 3mm; break-inside: avoid; }
.contrib b { font-size: 12pt; } .contrib span { display: block; margin-top: 1mm; }
.lines { height: 95mm; background: repeating-linear-gradient(#fff 0 8.6mm, #999 8.6mm 8.9mm); }
.plate { border: 0.8mm solid #111; padding: 4mm 5mm; margin-top: 4mm; width: 120mm; break-inside: avoid; }
.plate .row { display: flex; justify-content: space-between; border-bottom: 0.25mm solid #999; padding: 0.9mm 0; font-size: 10pt; }
.plate .row b { letter-spacing: 0.04em; }
.plate .head { background: #111; color: #fff; padding: 1.5mm 3mm; margin: -4mm -5mm 2mm; font-weight: 700; letter-spacing: 0.1em; }
"""

class Manual:
    """One manual: sections (id, title, html); ids containing '-' are sub-sections (h2, indented in contents)."""
    def __init__(self, name, cover_title, cover_sub, header_title, version, issue, plate, cover_ids, back_line, filename, marking=""):
        self.marking = marking
        self.name, self.cover_title, self.cover_sub, self.header_title = name, cover_title, cover_sub, header_title
        self.version, self.issue, self.plate, self.cover_ids, self.back_line, self.filename = version, issue, plate, cover_ids, back_line, filename
        self.S = []
    def sec(self, num, title, body): self.S.append((f"s{num}", f"{num}. {title}", body))
    def sub(self, sid, title, body): self.S.append((sid, title, body))

    def body_html(self, pages=None):
        rows = []
        for sid, title, _ in self.S:
            pg = (pages or {}).get(sid, "")
            rows.append(f'<tr class="{"subrow" if "-" in sid else ""}"><td>{title}</td><td class="dots"></td><td class="pg">{pg}</td></tr>')
        plate = "".join(f'<div class="row"{" style=\'border:0\'" if i == len(self.plate) - 1 else ""}><span>{k}</span><b>{v}</b></div>' for i, (k, v) in enumerate(self.plate))
        toc = f"""<div class="front"><h1>Contents</h1>
<table class="toc"><colgroup><col style="width:auto"><col style="width:25%"><col></colgroup>{''.join(rows)}</table>
<div class="plate"><div class="head">IDENTIFICATION PLATE</div>{plate}</div></div>"""
        parts = []
        for sid, title, content in self.S:
            tag, cls = ("h2", "sub") if "-" in sid else ("h1", "chapter")
            parts.append(f'<section class="{cls}" id="{sid}"><{tag}>{title}</{tag}>{content}</section>')
        return f"<!doctype html><html><head><meta charset='utf-8'><style>{CSS}</style></head><body>{toc}{''.join(parts)}</body></html>"

    def cover_html(self):
        ids = "<br>".join(f"<b>{k}</b>{v}" for k, v in self.cover_ids)
        return f"""<!doctype html><html><head><meta charset='utf-8'><style>
@page {{ size: A4; margin: 0; }} body {{ margin:0; font-family: Arial, 'Liberation Sans', sans-serif; }}
.c {{ width:210mm; height:296mm; background:#000; color:#fff; position:relative; overflow:hidden; }}
.bar {{ position:absolute; left:0; right:0; top:0; height:9mm; background:#e00000; }}
.logo {{ position:absolute; left:18mm; top:52mm; width:174mm; }}
.t1 {{ position:absolute; left:18mm; top:122mm; font-size:30pt; font-weight:700; letter-spacing:0.06em; }}
.t2 {{ position:absolute; left:18mm; top:138mm; font-size:14pt; color:#ccc; letter-spacing:0.04em; }}
.chev {{ position:absolute; right:-40mm; top:150mm; width:170mm; opacity:0.16; }}
.rule {{ position:absolute; left:18mm; width:60mm; top:156mm; height:1.6mm; background:#e00000; }}
.id {{ position:absolute; left:18mm; bottom:34mm; font-size:10pt; line-height:1.7; color:#ddd; }}
.id b {{ color:#fff; display:inline-block; width:22mm; }}
.foot {{ position:absolute; left:18mm; right:18mm; bottom:14mm; font-size:9pt; color:#aaa; display:flex; justify-content:space-between; border-top:0.3mm solid #444; padding-top:3mm; }}
.mark {{ position:absolute; left:0; right:0; top:16mm; text-align:center; font-size:20pt; font-weight:700; color:#fff; background:#e00000; padding:3mm 0; letter-spacing:0.12em; }}
.lang {{ position:absolute; right:18mm; bottom:34mm; text-align:right; font-size:10pt; color:#ddd; line-height:1.7; }}
</style></head><body><div class="c"><div class="bar"></div>
<img class="logo" src="file://{IMG}/grayguse-logo-white-transparent.png">
<div class="t1"{' style="font-size:23pt;top:118mm;width:174mm;line-height:1.15"' if len(self.cover_title) > 26 else ''}>{self.cover_title}</div><div class="t2"{' style="top:142mm"' if len(self.cover_title) > 26 else ''}>{self.cover_sub}</div><div class="rule"{' style="top:153mm"' if len(self.cover_title) > 26 else ''}></div>
<svg class="chev" viewBox="0 0 140 200"><polygon fill="#e00000" points="0,0 52,0 112,100 52,200 0,200 60,100"/></svg>
<div class="id">{ids}</div>
<div class="lang">English (AU)<br>{self.issue}</div>
{f'<div class="mark">{self.marking}</div>' if self.marking else ''}
<div class="foot"><span>{WEB}</span><span>Read all safety notices before use</span></div>
</div></body></html>"""

    def back_html(self):
        return f"""<!doctype html><html><head><meta charset='utf-8'><style>
@page {{ size: A4; margin: 0; }} body {{ margin:0; font-family: Arial, 'Liberation Sans', sans-serif; }}
.c {{ width:210mm; height:296mm; background:#000; color:#fff; position:relative; }}
.bar {{ position:absolute; left:0; right:0; bottom:0; height:9mm; background:#e00000; }}
.icon {{ position:absolute; left:80mm; top:80mm; width:50mm; }}
.logo {{ position:absolute; left:45mm; top:150mm; width:120mm; }}
.txt {{ position:absolute; left:18mm; right:18mm; bottom:28mm; text-align:center; font-size:9.5pt; color:#bbb; line-height:1.7; }}
.txt b {{ color:#fff; }}
</style></head><body><div class="c">
<img class="icon" src="file://{IMG}/grayguse-icon-256.png"><img class="logo" src="file://{IMG}/grayguse-logo-white-transparent.png">
<div class="txt"><b>GrayGuse F-Devices</b><br>{WEB} · {SUPPORT}<br>{self.back_line}<br>© 2026 GrayGuse F-Devices. Specifications subject to change without notice. {self.issue}.</div>
<div class="bar"></div></div></body></html>"""

    def header(self):
        return f"""<div style="font-family:Arial,'Liberation Sans',sans-serif;font-size:7.5pt;width:100%;margin:0 17mm;display:flex;justify-content:space-between;color:#444;border-bottom:0.3mm solid #e00000;padding-bottom:1.5mm">
<span><b style="color:#000">GRAYGUSE</b> {self.header_title}</span>{f'<b style="color:#e00000">{self.marking}</b>' if self.marking else ''}<span>S/N {SN}</span></div>"""
    def footer(self):
        return f"""<div style="font-family:Arial,'Liberation Sans',sans-serif;font-size:7.5pt;width:100%;margin:0 17mm;display:flex;justify-content:space-between;color:#444">
<span>{self.issue} · v{self.version}</span><span><b style="color:#000"><span class="pageNumber"></span></b></span>{f'<b style="color:#e00000">{self.marking}</b>' if self.marking else f'<span>{WEB}</span>'}</div>"""

    def _write(self, work, pages):
        open(os.path.join(work, "body.html"), "w").write(self.body_html(pages))
        open(os.path.join(work, "cover.html"), "w").write(self.cover_html())
        open(os.path.join(work, "back.html"), "w").write(self.back_html())
        json.dump({"header": self.header(), "footer": self.footer()}, open(os.path.join(work, "meta.json"), "w"))

    def _pages(self, work):
        from pypdf import PdfReader
        texts = [re.sub(r"\s+", " ", p.extract_text() or "") for p in PdfReader(os.path.join(work, "body.pdf")).pages]
        out, start = {}, 1
        for sid, title, _ in self.S:
            t = re.sub(r"\s+", " ", title)
            for i in range(start, len(texts)):
                if t in texts[i]: out[sid] = i + 1; start = i; break
            else: print("NOT FOUND", title)
        return out

    def build(self):
        from pypdf import PdfReader, PdfWriter
        work = os.path.join(HB, "build", self.name); os.makedirs(work, exist_ok=True)
        node = ["node", os.path.join(HB, "render.cjs"), work]
        env = {**os.environ, "NODE_PATH": subprocess.run(["npm", "root", "-g"], capture_output=True, text=True).stdout.strip()}
        self._write(work, None); subprocess.run(node, check=True, env=env)
        self._write(work, self._pages(work)); subprocess.run(node, check=True, env=env)
        w = PdfWriter()
        for f in ["cover.pdf", "body.pdf", "back.pdf"]:
            for pg in PdfReader(os.path.join(work, f)).pages: w.add_page(pg)
        w.add_metadata({"/Title": self.filename.replace("-", " ").replace(".pdf", ""), "/Author": "GrayGuse F-Devices"})
        out = os.path.join(HB, self.filename)
        with open(out, "wb") as fh: w.write(fh)
        print(f"{self.filename}: {len(w.pages)} pages")
        return out
