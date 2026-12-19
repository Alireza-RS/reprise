// Renders the PNG icons from the SVG sources with a headless browser.
// Run by hand when the icon changes: node scripts/make-icons.mjs
// The PNGs are committed, so a normal build needs no browser.
import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../public/icons/', import.meta.url));
const jobs = [
  { svg: 'icon.svg', out: 'icon-192.png', size: 192 },
  { svg: 'icon.svg', out: 'icon-512.png', size: 512 },
  { svg: 'icon-maskable.svg', out: 'icon-maskable-512.png', size: 512 },
  { svg: 'icon.svg', out: 'apple-touch-icon.png', size: 180 },
  { svg: 'icon.svg', out: 'favicon-48.png', size: 48 },
];

const browser = await chromium.launch({ executablePath: process.env.REPRISE_CHROME || undefined });
try {
  for (const job of jobs) {
    const svg = await readFile(dir + job.svg, 'utf8');
    const page = await browser.newPage({ viewport: { width: job.size, height: job.size } });
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}svg{display:block;width:${job.size}px;height:${job.size}px}</style>${svg}`,
    );
    const png = await page.screenshot({ omitBackground: true, type: 'png' });
    await writeFile(dir + job.out, png);
    await page.close();
    console.log('wrote', job.out, png.length, 'bytes');
  }
} finally {
  await browser.close();
}
