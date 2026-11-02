/** Renders HTML to PDF in a hidden, script-less window. The protective marking is printed in every page header & footer. */
import fs from 'node:fs';
import { BrowserWindow } from 'electron';
import { resourcePath } from './paths';

let fontCss: string | null = null;
export function embeddedFontCss(): string {
  if (fontCss !== null) return fontCss;
  try {
    const r = fs.readFileSync(resourcePath('fonts/NaturalMono-Regular.ttf')).toString('base64');
    const b = fs.readFileSync(resourcePath('fonts/NaturalMono-Bold.ttf')).toString('base64');
    fontCss = `@font-face{font-family:'GG';src:url(data:font/ttf;base64,${r});font-weight:400}@font-face{font-family:'GG';src:url(data:font/ttf;base64,${b});font-weight:700}`;
  } catch { fontCss = ''; }
  return fontCss;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export async function htmlToPdf(html: string, marking: string): Promise<Buffer> {
  const win = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true, contextIsolation: true } });
  try {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    const band = `<div style="width:100%;text-align:center;font-size:8px;color:#c00;font-family:monospace;font-weight:bold">${esc(marking)}</div>`;
    return await win.webContents.printToPDF({
      pageSize: 'A4', printBackground: true, displayHeaderFooter: true,
      headerTemplate: band,
      footerTemplate: `<div style="width:100%;text-align:center;font-size:8px;color:#c00;font-family:monospace;font-weight:bold">${esc(marking)} · page <span class="pageNumber"></span>/<span class="totalPages"></span></div>`,
      margins: { top: 0.6, bottom: 0.6, left: 0.5, right: 0.5 },
    });
  } finally { win.destroy(); }
}
