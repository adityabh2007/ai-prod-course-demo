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

  const current = await fetch(origin + '/api/current?lat=28.61&lon=77.21');
  assert.equal(current.status, 200);
  const currentData = await current.json();
  assert.equal(currentData.windGust, 18);
  assert.equal(currentData.windGustUnit, 'km/h');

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
  const currentSchema = paths['/api/current'].get.responses['200'].content['application/json'].schema.properties;
  assert.equal(currentSchema.windGust.nullable, true);
  assert.equal(currentSchema.windGustUnit.nullable, true);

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

test('current weather reports unavailable gust data as null', async (t) => {
  let requestedCurrent;
  const server = createApp({ provider: { forecast: async (params) => {
    requestedCurrent = params.current;
    return {
      current: { temperature_2m: 21, weather_code: 3, wind_speed_10m: 12 },
      current_units: { temperature_2m: '°C', wind_speed_10m: 'km/h' },
    };
  } } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/current?lat=28.61&lon=77.21');
  assert.equal(response.status, 200);
  assert.equal(requestedCurrent, 'temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m');
  const currentData = await response.json();
  assert.equal(currentData.windGust, null);
  assert.equal(currentData.windGustUnit, null);
});
