const { test } = require('node:test');
const { once } = require('node:events');
const { spawn } = require('node:child_process');
const { createServer } = require('node:http');
const { mkdtemp, copyFile, writeFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

test('Weather Lab loads .env, renders incremental Gemini text, and accepts uploads', { timeout: 30_000 }, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'weather-lab-browser-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const name of ['server.js', 'ai.js', 'ai-browser.js', 'weather.js', 'openapi.js', 'index.html', 'style.css']) {
    await copyFile(join(__dirname, '..', name), join(directory, name));
  }
  await writeFile(join(directory, '.env'), 'GEMINI_API_KEY=fixture-key\n');
  await writeFile(join(directory, 'preload.cjs'), `
    const nativeFetch = globalThis.fetch;
    globalThis.fetch = (url, options) => {
      const target = new URL(url);
      if (target.origin !== 'https://generativelanguage.googleapis.com') return nativeFetch(url, options);
      return nativeFetch(process.env.GEMINI_FIXTURE + target.pathname + target.search, options);
    };
  `);

  const candidates = ['Shillong', 'Srinagar', 'Bengaluru'].map(city => ({ city, reason: 'Cool air' }));
  const seen = [];
  let finishStream;
  const fixture = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const { contents } = JSON.parse(Buffer.concat(chunks));
    seen.push({ key: req.headers['x-goog-api-key'], part: contents[0].parts[0] });
    if (req.url.endsWith(':streamGenerateContent?alt=sse')) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const event = (text, finishReason) => 'data: ' + JSON.stringify({
        candidates: [{ content: { parts: [{ text }] }, finishReason }],
      }) + '\n\n';
      finishStream = () => res.end(event(' because of the mist.', 'STOP'));
      res.write(event('Best match: Shillong'));
      return;
    }
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ candidates: [{
      finishReason: 'STOP',
      content: { parts: [{ text: JSON.stringify({ candidates }) }] },
    }] }));
  });
  fixture.listen(0, '127.0.0.1');
  t.after(() => { fixture.closeAllConnections(); fixture.close(); });
  await once(fixture, 'listening');

  const child = spawn(process.execPath, ['--require', join(directory, 'preload.cjs'), join(directory, 'server.js'), '--demo'], {
    env: {
      ...process.env, PORT: '0', GEMINI_API_KEY: '',
      GEMINI_FIXTURE: 'http://127.0.0.1:' + fixture.address().port,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(() => { child.kill(); });
  const address = await Promise.race([
    once(child.stdout, 'data').then(([data]) => String(data).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]),
    once(child, 'exit').then(([code]) => { throw new Error('Weather Lab exited with code ' + code); }),
  ]);
  assert.ok(address);
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(address);
  assert.equal(await page.locator('select').count(), 0);
  await page.getByRole('radio', { name: 'Streaming' }).check();
  await page.getByLabel('Describe the weather').fill('Cool and misty');
  await page.getByRole('button', { name: 'Find matches' }).click();
  await page.getByText('Best match: Shillong', { exact: true }).waitFor();
  assert.equal(await page.locator('#ai-status').textContent(), 'Finding matches…');
  finishStream();
  await page.getByText('Matches ready.', { exact: true }).waitFor();
  assert.equal(await page.locator('#ai-result').textContent(), 'Best match: Shillong because of the mist.');

  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  const pdf = Buffer.from('%PDF-1.4');
  for (const [mode, file] of [
    ['text'],
    ['image', { name: 'weather.png', mimeType: 'image/png', buffer: png }],
    ['poem', { name: 'poem.pdf', mimeType: 'application/pdf', buffer: pdf }],
  ]) {
    if (mode === 'text') {
      await page.getByRole('radio', { name: 'Complete' }).check();
    } else if (mode === 'image') {
      await page.getByLabel('Browse files').setInputFiles(file);
    } else {
      await page.getByRole('button', { name: 'Remove' }).click();
      assert.equal(await page.getByLabel('Describe the weather').isEnabled(), true);
      const dataTransfer = await page.evaluateHandle(({ name, mimeType, bytes }) => {
        const transfer = new DataTransfer();
        transfer.items.add(new File([new Uint8Array(bytes)], name, { type: mimeType }));
        return transfer;
      }, { name: file.name, mimeType: file.mimeType, bytes: [...file.buffer] });
      await page.locator('#ai-drop').dispatchEvent('dragover', { dataTransfer });
      assert.equal(await page.locator('#ai-drop').evaluate((node) => node.classList.contains('dragging')), true);
      await page.locator('#ai-drop').dispatchEvent('drop', { dataTransfer });
      await dataTransfer.dispose();
    }
    if (file) {
      assert.equal(await page.locator('#ai-file-name').textContent(), file.name);
      assert.equal(await page.getByLabel('Describe the weather').isDisabled(), true);
    }
    await page.getByRole('button', { name: 'Find matches' }).click();
    await page.getByText('Matches ready.', { exact: true }).waitFor();
    assert.equal(await page.locator('#ai-result li').count(), 3);
  }
  assert.deepEqual(seen, [
    { key: 'fixture-key', part: { text: 'Cool and misty' } },
    { key: 'fixture-key', part: { text: 'Cool and misty' } },
    { key: 'fixture-key', part: { inlineData: { mimeType: 'image/png', data: png.toString('base64') } } },
    { key: 'fixture-key', part: { inlineData: { mimeType: 'application/pdf', data: pdf.toString('base64') } } },
  ]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel('City name').fill('New Delhi');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('heading', { name: /New Delhi/ }).waitFor();
  await page.getByRole('radio', { name: 'Fahrenheit' }).check();
  await page.getByText('Weather loaded for New Delhi.', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(errors, []);
});
