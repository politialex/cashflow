import AxeBuilder from '@axe-core/playwright';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from 'playwright-core';

const host = '127.0.0.1';
const port = '38720';
const server = spawn(process.execPath, ['server.js', 'dist'], {
  env: { ...process.env, HOST: host, PORT: port },
  stdio: ['ignore', 'pipe', 'inherit'],
});

const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
let browser;
let count = 0;
async function audit(page, label, selector) {
  const builder = new AxeBuilder({ page }).withTags(tags);
  if (selector) builder.include(selector);
  const { violations } = await builder.analyze();
  count += violations.length;
  console.log(label + ': ' + violations.length + ' rule(s) flagged');
  for (const { id, impact, nodes, helpUrl } of violations) {
    console.log('  ' + id + ' (' + impact + ') · ' + helpUrl);
    for (const { target } of nodes) console.log('    ' + target.join(' → '));
  }
}

try {
  await Promise.race([
    once(server.stdout, 'data', { signal: AbortSignal.timeout(10_000) }),
    once(server, 'exit').then(([code]) => { throw new Error('Cashflow server exited: ' + code); }),
  ]);
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  await page.goto('http://' + host + ':' + port);
  await page.getByRole('tab', { name: 'Demo', exact: true }).click();
  const edge = page.getByRole('button', { name: /^Conto principale verso Conto deposito / });
  await edge.waitFor();
  await audit(page, 'Demo board');
  await edge.press('Enter');
  await page.locator('#quick-editor').waitFor();
  await audit(page, 'Connection editor', '#quick-editor');
  await page.locator('#quick-transfer-value').press('Escape');
  await page.locator('#open-simulation').press('Enter');
  await page.locator('#canvas-simulation').waitFor();
  await audit(page, 'Simulation controls', '#canvas-simulation');
  await page.locator('#open-table').press('Enter');
  await page.locator('#simulation').waitFor();
  await audit(page, 'Simulation table', '#simulation');
  if (count && process.argv.includes('--strict')) process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}
