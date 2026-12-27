// Manual visual check: node tests/shots.mjs <outdir>   (needs `node scripts/serve.mjs 8790` running)
import { chromium } from '@playwright/test';
const out = process.argv[2];
const B = 'http://127.0.0.1:8790/english-review-lab/';
const b = await chromium.launch({ channel: 'msedge' });
for (const [name, w, h] of [['m', 375, 812], ['d', 1440, 900]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto(B); await p.evaluate(() => localStorage.clear()); await p.goto(B + '#/'); await p.reload(); await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/${name}-dash.png`, fullPage: true });
  await p.goto(B + '#/originals'); await p.waitForTimeout(300);
  await p.locator('label:has-text("5 題")').click(); await p.locator('button:has-text("開始練習")').click(); await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/${name}-quiz.png` });
  await p.locator('.opt').nth(1).locator('.key').click(); await p.locator('[data-act=submit]').click(); await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/${name}-explain.png`, fullPage: true });
  await p.locator('.quiz .w:not(.opt .w)').first().click(); await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/${name}-dict.png` });
  await p.goto(B + '#/grammar/g-sv-agree'); await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/${name}-lab.png`, fullPage: true });
  await p.goto(B + '#/progress'); await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/${name}-progress.png`, fullPage: true });
}
await b.close();
