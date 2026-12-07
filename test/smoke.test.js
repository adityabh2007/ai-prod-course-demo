const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const { createApp } = require('../server');

test('the demo server exposes weather and API documentation', async (t) => {
  const server = createApp({ mode: 'demo' });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;

  const response = await fetch(origin + '/api/health');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok', mode: 'demo' });

  const docs = await fetch(origin + '/docs');
  assert.equal(docs.status, 200);
  assert.match(await docs.text(), /id="swagger-ui"/);

  const specification = await fetch(origin + '/openapi.json');
  assert.equal(specification.status, 200);
  const { paths } = await specification.json();
  assert.deepEqual(Object.keys(paths).filter((path) => paths[path].get).sort(), [
    '/api/current', '/api/forecast', '/api/health', '/api/locations',
  ]);
  for (const mode of ['text', 'stream', 'image', 'poem']) {
    assert.ok(paths['/api/ai/' + mode].post);
  }
});
