const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const meta = JSON.parse(fs.readFileSync(__dirname + '/meta.json', 'utf8'));
  const b = await chromium.launch(); const p = await b.newPage();
  for (const [name, opts] of [['cover', {}], ['back', {}], ['body', { displayHeaderFooter: true, headerTemplate: meta.header, footerTemplate: meta.footer }]]) {
    await p.goto('file://' + __dirname + '/' + name + '.html'); await p.evaluate(() => document.fonts.ready);
    await p.pdf({ path: __dirname + '/' + name + '.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true, ...opts });
  }
  await b.close();
})();
