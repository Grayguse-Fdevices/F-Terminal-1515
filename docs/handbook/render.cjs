// Renders cover, body (with header/footer) and back of one manual to PDF. Usage: node render.cjs <workdir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const dir = process.argv[2];
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  const exe = fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined;
  const b = await chromium.launch({ executablePath: exe, args: ['--allow-file-access-from-files'] }); const p = await b.newPage();
  for (const [name, opts] of [['cover', {}], ['back', {}], ['body', { displayHeaderFooter: true, headerTemplate: meta.header, footerTemplate: meta.footer }]]) {
    await p.goto('file://' + path.join(dir, name + '.html')); await p.evaluate(() => document.fonts.ready);
    await p.waitForLoadState('networkidle');
    await p.pdf({ path: path.join(dir, name + '.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true, ...opts });
  }
  await b.close();
})();
