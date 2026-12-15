import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const server = spawn(process.execPath, ['server.js', 'dist'], {
  env: { ...process.env, HOST: '127.0.0.1', PORT: '38720' },
});
await once(server.stdout, 'data', { signal: AbortSignal.timeout(10000) });
const browser = await chromium.launch();
const failures = [];
try {
  for (const width of [1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto('http://127.0.0.1:38720');
    await page.locator('#root:not([inert])').waitFor({ state: 'attached' });
    await page.getByRole('tab', { name: 'Demo', exact: true }).click();
    const balance = page.locator('.board-node[data-type="bank"] .node-balance').first();
    const original = await balance.textContent();
    await page.locator('#open-simulation').press('Enter');
    const picker = page.locator('#canvas-target-0-picker');
    await picker.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Mese di arrivo' });
    await dialog.getByRole('button', { name: 'Anno successivo' }).press('Enter');
    await dialog.getByRole('button', { name: 'giugno', exact: true }).press('Enter');
    try {
      assert.match(await picker.textContent(), /giu/i);
      await page.waitForFunction((old) => globalThis.document.querySelector('.board-node[data-type="bank"] .node-balance').textContent !== old, original, { timeout: 2000 });
      assert.ok(await page.locator('#canvas-sim-options').isVisible());
    } catch (error) { failures.push(width + ' mese: ' + error.message); }
    await picker.press('Escape');
    for (const reducedMotion of ['no-preference', 'reduce']) {
      await page.emulateMedia({ reducedMotion });
      await page.locator('#open-table').click();
      const panel = page.locator('#simulation');
      await panel.waitFor();
      await page.waitForFunction(() => Math.abs(globalThis.document.querySelector('#simulation').getBoundingClientRect().bottom - globalThis.innerHeight) < 1);
      const sample = await panel.evaluate((element) => new Promise((resolve) => {
        const start = performance.now();
        const position = element.getBoundingClientRect();
        const fractions = [];
        const durations = [];
        function frame() {
          if (!element.isConnected) return resolve({ fractions, durations, elapsed: performance.now() - start });
          fractions.push((element.getBoundingClientRect().top - position.top) / position.height);
          durations.push(globalThis.getComputedStyle(element).transitionDuration);
          globalThis.requestAnimationFrame(frame);
        }
        element.querySelector('#close-simulation').click();
        globalThis.requestAnimationFrame(frame);
      }));
      try {
        if (reducedMotion === 'reduce') assert.ok(sample.fractions.every(x => x < .01), 'movimento con riduzione attiva');
        else {
          assert.ok(sample.elapsed >= 170);
          assert.ok(sample.durations.every(x => x === '0s'), 'transizione CSS durante exit');
          assert.ok(sample.fractions.at(-1) >= .8, 'corsa troncata: ' + sample.fractions.at(-1));
          assert.ok(sample.fractions.every((x, i, all) => !i || x >= all[i - 1] - .01));
        }
      } catch (error) { failures.push(width + ' ' + reducedMotion + ': ' + error.message); }
    }
    await page.close();
  }
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
  server.kill();
}
