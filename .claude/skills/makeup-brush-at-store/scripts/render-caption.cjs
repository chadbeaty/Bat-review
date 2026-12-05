// Render a TikTok-style caption as a transparent 720x1280 PNG.
// Usage: node render-caption.cjs "Don't show your girlfriend<br>or wife this... <span class=e>😳😤</span>" out.png
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const [text, out = 'caption.png'] = process.argv.slice(2);
  if (!text) { console.error('Pass the caption text'); process.exit(1); }
  const html = fs.readFileSync(path.join(__dirname, 'caption.html'), 'utf8').replace('CAPTION', text);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
  await page.setContent(html);
  await page.screenshot({ path: out, omitBackground: true });
  await browser.close();
  console.log('Saved ' + out);
})();
