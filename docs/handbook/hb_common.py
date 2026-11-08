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
    def __init__(self, name, cover_title, cover_sub, header_title, version, issue, plate, cover_ids, back_line, filename, marking="", style="", pre=None):
        self.marking = marking
        self.style = style          # "bare": plain black-and-white administration style
        self.pre = pre or []        # pages placed before the contents (e.g. issue vouchers)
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
        pre = "".join(f'<section class="chapter pre">{h}</section>' for h in self.pre)
        css = CSS + (BARE_CSS if self.style == "bare" else "")
        return f"<!doctype html><html><head><meta charset='utf-8'><style>{css}</style></head><body>{pre}{toc}{''.join(parts)}</body></html>"

    def cover_html(self):
        if self.style == "bare": return self._bare_cover(True)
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
        if self.style == "bare": return self._bare_cover(False)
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

    def _bare_cover(self, front):
        ids = "".join(f"<tr><td>{k}</td><td><b>{v}</b></td></tr>" for k, v in self.cover_ids)
        body = (f"""<img class="lg" src="file://{IMG}/grayguse-logo-black-transparent.png"><div class="t1">{self.cover_title}</div><div class="t2">{self.cover_sub}</div>
<table class="ids">{ids}</table><div class="warn">This publication is classified {self.marking}. Handle, store, copy and destroy it only as authorised. If found, return it unopened to the nearest GrayGuse technician or store.</div>"""
                if front else f"""<div class="t2" style="top:120mm">{self.back_line}<br>{self.issue}</div><div class="warn" style="top:150mm">{self.marking} – when completed, the issue vouchers and records in this publication are also {self.marking}.</div>""")
        return f"""<!doctype html><html><head><meta charset='utf-8'><style>
@page {{ size: A4; margin: 0; }} body {{ margin:0; font-family: Arial, 'Liberation Sans', sans-serif; }}
.c {{ width:210mm; height:296mm; position:relative; background:#fff; color:#000; }}
.m {{ position:absolute; left:0; right:0; text-align:center; color:#d00000; font-weight:700; font-size:18pt; letter-spacing:0.08em; }}
.lg {{ position:absolute; left:55mm; top:52mm; width:100mm; }}
.t1 {{ position:absolute; left:20mm; right:20mm; top:100mm; text-align:center; font-size:22pt; font-weight:700; line-height:1.2; }}
.t2 {{ position:absolute; left:20mm; right:20mm; top:132mm; text-align:center; font-size:12pt; }}
.ids {{ position:absolute; left:55mm; top:160mm; font-size:11pt; border-collapse:collapse; }} .ids td {{ padding:1.2mm 4mm; border-bottom:0.3mm solid #000; }}
.warn {{ position:absolute; left:25mm; right:25mm; top:220mm; border:0.5mm solid #000; padding:4mm; font-size:9.5pt; text-align:center; }}
</style></head><body><div class="c"><div class="m" style="top:10mm">{self.marking}</div>{body}<div class="m" style="bottom:10mm">{self.marking}</div></div></body></html>"""

    def header(self):
        if self.style == "bare":
            return f"""<div style="font-family:Arial,'Liberation Sans',sans-serif;width:100%;margin:0 17mm;text-align:center"><div style="color:#d00000;font-weight:700;font-size:11pt;letter-spacing:0.06em">{self.marking}</div>
<div style="display:flex;justify-content:space-between;font-size:7pt;color:#000;border-bottom:0.3mm solid #000;padding-bottom:1mm"><span>GRAYGUSE {self.header_title}</span><span>S/N {SN}</span></div></div>"""
        return f"""<div style="font-family:Arial,'Liberation Sans',sans-serif;font-size:7.5pt;width:100%;margin:0 17mm;display:flex;justify-content:space-between;color:#444;border-bottom:0.3mm solid #e00000;padding-bottom:1.5mm">
<span><b style="color:#000">GRAYGUSE</b> {self.header_title}</span>{f'<b style="color:#e00000">{self.marking}</b>' if self.marking else ''}<span>S/N {SN}</span></div>"""
    def footer(self):
        if self.style == "bare":
            return f"""<div style="font-family:Arial,'Liberation Sans',sans-serif;width:100%;margin:0 17mm;text-align:center"><div style="display:flex;justify-content:space-between;font-size:7pt;color:#000;border-top:0.3mm solid #000;padding-top:1mm"><span>{self.issue} · v{self.version}</span><span>Page <b><span class="pageNumber"></span></b></span></div>
<div style="color:#d00000;font-weight:700;font-size:11pt;letter-spacing:0.06em">{self.marking}</div></div>"""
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
        out, start = {}, 1 + len(self.pre)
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

# ---------------------------------------------------------------- GrayGuse function-key caps (custom key icons)
_G = {
 'F1': '<path d="M4 9h3l4-3.5v13L7 15H4z" fill="#fff"/><path d="M14.5 8.5l6 7M20.5 8.5l-6 7" stroke="#fff" stroke-width="2"/>',
 'F2': '<path d="M15.5 4.5a8 8 0 1 0 4 12 6.5 6.5 0 0 1-4-12z" fill="#fff"/>',
 'F3': '<circle cx="12" cy="12" r="8.5" stroke="#fff" stroke-width="1.4" fill="none"/><path d="M3.5 12h17M12 3.5c2.6 2.7 2.6 14.3 0 17M12 3.5c-2.6 2.7-2.6 14.3 0 17" stroke="#fff" stroke-width="1.2" fill="none"/><path d="M5 5l14 14M19 5L5 19" stroke="#e00000" stroke-width="2.4"/>',
 'F4': '<text x="12" y="15.5" text-anchor="middle" font-size="8.5" font-weight="700" fill="#fff" font-family="Arial">PTT</text>',
 'F5': '<g stroke="#fff" stroke-width="1.5" fill="none"><circle cx="6" cy="6" r="2.8"/><circle cx="18" cy="6" r="2.8"/><circle cx="6" cy="18" r="2.8"/><circle cx="18" cy="18" r="2.8"/><path d="M8 8l2 2M16 8l-2 2M8 16l2-2M16 16l-2-2"/></g><rect x="9.6" y="9.6" width="4.8" height="4.8" rx="1" fill="#fff"/>',
 'F6': '<path d="M12 2.5l9.5 9.5-9.5 9.5L2.5 12z" stroke="#fff" stroke-width="1.5" fill="none"/><path d="M12 5.5l2 6.5h-4z" fill="#e00000"/><path d="M12 18.5l-2-6.5h4z" fill="#fff"/>',
 'F7': '<text x="12" y="17.5" text-anchor="middle" font-size="15" font-weight="700" fill="#fff" font-family="Arial">?</text>',
 'F8': '<text x="12" y="16.5" text-anchor="middle" font-size="11" font-weight="700" fill="#fff" font-family="Arial">Aa</text>',
 'F9': '<circle cx="8" cy="12" r="4" stroke="#fff" stroke-width="1.8" fill="none"/><path d="M12 12h9M18 12v3M21 12v2.5" stroke="#fff" stroke-width="1.8" fill="none"/>',
 'F10': '<path d="M10 5H5v14h5" stroke="#fff" stroke-width="2" fill="none"/><path d="M10 12h10M16.5 8.5L20 12l-3.5 3.5" stroke="#fff" stroke-width="2" fill="none"/>',
}

def fcap(k, size=14):
    """A GrayGuse function key cap: black (F10 red) key with the GrayGuse icon and the key name."""
    bg = '#e00000' if k == 'F10' else '#111'
    return (f'<span class="fcap" style="background:{bg}"><svg viewBox="0 0 24 24" width="{size}mm" height="{size * 0.72:.1f}mm" preserveAspectRatio="xMidYMid meet">{_G[k]}</svg>'
            f'<b>{k}</b></span>')

CSS += """
.fcap { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; padding: 1mm 1.4mm 0.6mm; border-radius: 1.4mm; border: 0.35mm solid #000; vertical-align: middle; }
.fcap b { color: #fff; font-size: 6.5pt; line-height: 1; margin-top: 0.4mm; }
.fkeyrow { display: flex; gap: 1.6mm; flex-wrap: nowrap; justify-content: center; margin: 3mm 0; }
.logos { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; }
.logos div { border: 0.3mm solid #bbb; padding: 2mm; text-align: center; font-size: 7.5pt; break-inside: avoid; }
.logos img { height: 13mm; max-width: 100%; object-fit: contain; display: block; margin: 0 auto 1.2mm; }
"""

BARE_CSS = """
@page { margin: 26mm 17mm 24mm 17mm; }
body { color: #000; }
h1 { font-size: 16pt; border-bottom: 0.5mm solid #000; letter-spacing: 0; }
h2 { font-size: 12.5pt; background: none; color: #000; padding: 0; border-bottom: 0.3mm solid #000; }
h3 { color: #000; font-size: 10.5pt; }
th { background: #ddd; color: #000; border: 0.25mm solid #000; }
td { border: 0.25mm solid #000; }
tbody tr:nth-child(even) td { background: none; }
.note { background: none !important; border: 0.35mm solid #000; } .note.warn b, .note b { color: #000; }
figure img { border: 0.3mm solid #000; }
.plate .head { background: #000; }
.toc td { border: 0 !important; }
section[id^="s11-p"] { break-before: page; }
.pre + .front, .front { break-before: page; }
.box { border: 0.35mm solid #000; height: 205mm; display: flex; align-items: center; justify-content: center; color: #777; font-size: 11pt; text-align: center; }
table.voucher { font-size: 7.4pt; } table.voucher th { padding: 1mm; font-size: 7pt; } table.voucher td { height: 15mm; padding: 0.8mm; vertical-align: top; }
table.voucher td.chk { font-size: 6.6pt; line-height: 1.35; }
table.parts { font-size: 7.4pt; } table.parts td:nth-child(4) { white-space: nowrap; }
"""
