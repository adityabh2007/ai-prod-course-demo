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

  const forecast = await fetch(origin + '/api/forecast?lat=28.61&lon=77.21');
  assert.equal(forecast.status, 200);
  assert.deepEqual((await forecast.json()).days.map(({ date, low }) => [date, low]), [
    ['2026-01-15', 17], ['2026-01-16', 19], ['2026-01-17', 18],
  ]);

  const docs = await fetch(origin + '/docs');
  assert.equal(docs.status, 200);
  assert.match(await docs.text(), /id="swagger-ui"/);

  const specification = await fetch(origin + '/openapi.json');
  assert.equal(specification.status, 200);
  const { paths } = await specification.json();
  assert.deepEqual(Object.keys(paths).sort(), [
    '/api/current', '/api/forecast', '/api/health', '/api/locations',
  ]);
  for (const endpoint of Object.values(paths)) assert.ok(endpoint.get);

  for (const endpoint of ['/api/current', '/api/forecast']) {
    for (const query of [
      'lat=&lon=77.21', 'lat=%20%20&lon=77.21', 'lat=28.61&lon=',
      'lat=28.61&lon=%20', 'lon=77.21', 'lat=28.61',
    ]) {
      const invalid = await fetch(origin + endpoint + '?' + query);
      assert.equal(invalid.status, 400, endpoint + '?' + query);
      assert.ok((await invalid.json()).error);
    }

    const zero = await fetch(origin + endpoint + '?lat=0&lon=0');
    assert.equal(zero.status, 200, endpoint + ' should accept zero coordinates');
    assert.ok(await zero.json());
  }
});
