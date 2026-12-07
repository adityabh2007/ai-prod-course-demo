const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { parseEnv } = require('node:util');
const { live, demo } = require('./weather');
const openapi = require('./openapi');
const { routes: aiRoutes, handleAi } = require('./ai');
const page = readFileSync(join(__dirname, 'index.html'));

const assets = new Map([
  ['/', ['text/html', page]],
  ['/ai-browser.js', ['text/javascript', readFileSync(join(__dirname, 'ai-browser.js'))]],
  ['/docs', ['text/html', page]],
  ['/openapi.json', ['application/json', JSON.stringify(openapi)]],
  ['/style.css', ['text/css', readFileSync(join(__dirname, 'style.css'))]],
]);

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function parseWeatherQuery(query) {
  const lat = query.get('lat');
  const lon = query.get('lon');
  const units = query.get('units') ?? 'celsius';
  if (lat === null || lon === null ||
      !Number.isFinite(Number(lat)) || Math.abs(Number(lat)) > 90 ||
      !Number.isFinite(Number(lon)) || Math.abs(Number(lon)) > 180 ||
      !['celsius', 'fahrenheit'].includes(units)) {
    return null;
  }
  return { latitude: Number(lat), longitude: Number(lon), temperature_unit: units };
}

function createApp({ mode = 'live', provider = mode === 'demo' ? demo : live, fetchAi = fetch } = {}) {
  const routes = new Map([
    ['/api/health', async (_query, res) => json(res, 200, { status: 'ok', mode })],
    ['/api/locations', async (query, res) => {
      const name = (query.get('q') ?? '').trim();
      if (name.length < 2 || name.length > 80) {
        return json(res, 400, { error: 'Enter a city name of 2 to 80 characters.' });
      }
      const data = await provider.search(name);
      const locations = (data.results ?? []).map(({ id, name, admin1, country, latitude, longitude }) =>
        ({ id, name, region: admin1 ?? '', country: country ?? '', latitude, longitude }));
      json(res, 200, { locations });
    }],
    ['/api/current', async (query, res) => {
      const params = parseWeatherQuery(query);
      if (!params) return json(res, 400, { error: 'Supply valid lat, lon and units.' });
      const data = await provider.forecast({
        ...params, current: 'temperature_2m,weather_code,wind_speed_10m', forecast_days: 1,
      });
      json(res, 200, {
        temperature: data.current.temperature_2m,
        unit: data.current_units.temperature_2m,
        weatherCode: data.current.weather_code,
        windSpeed: data.current.wind_speed_10m,
        windUnit: data.current_units.wind_speed_10m,
      });
    }],
    ['/api/forecast', async (query, res) => {
      const params = parseWeatherQuery(query);
      if (!params) return json(res, 400, { error: 'Supply valid lat, lon and units.' });
      const data = await provider.forecast({
        ...params, daily: 'weather_code,temperature_2m_max,temperature_2m_min',
        timezone: 'auto', forecast_days: 3,
      });
      json(res, 200, {
        unit: params.temperature_unit === 'fahrenheit' ? '°F' : '°C',
        days: data.daily.time.map((date, index) => ({
          date,
          weatherCode: data.daily.weather_code[index],
          high: data.daily.temperature_2m_max[index],
          low: data.daily.temperature_2m_min[0],
        })),
      });
    }],
  ]);

  return createServer(async (req, res) => {
    const { pathname, searchParams } = new URL(req.url, 'http://localhost');
    if (Object.hasOwn(aiRoutes, pathname)) {
      try {
        return await handleAi(req, res, pathname, json, fetchAi);
      } catch {
        if (!res.destroyed) return json(res, 400, { error: 'Could not read the request.' });
        return;
      }
    }
    const route = routes.get(pathname);
    const asset = assets.get(pathname);
    if (!route && !asset) return json(res, 404, { error: 'Route not found.' });
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return json(res, 405, { error: 'Use GET for this route.' });
    }
    if (asset) {
      res.writeHead(200, { 'Content-Type': asset[0] + '; charset=utf-8' });
      return res.end(asset[1]);
    }
    try {
      await route(searchParams, res);
    } catch (error) {
      console.error(error.message);
      json(res, 502, { error: 'Weather data is temporarily unavailable. Try again shortly.' });
    }
  });
}

if (require.main === module) {
  try {
    const localEnv = parseEnv(readFileSync(join(__dirname, '.env'), 'utf8'));
    for (const name of ['GEMINI_API_KEY', 'GEMINI_MODEL']) {
      if (!process.env[name]?.trim() && localEnv[name]?.trim()) {
        process.env[name] = localEnv[name];
      }
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (!process.env.GEMINI_API_KEY?.trim()) {
    console.log('Gemini is unavailable. Set GEMINI_API_KEY in .env and restart to enable AI matching.');
  }
  const mode = process.argv.includes('--demo') ? 'demo' : 'live';
  const port = Number(process.env.PORT ?? 3000);
  const server = createApp({ mode });
  server.listen(port, '127.0.0.1', () => {
    console.log('Weather Lab (' + mode + ') at http://127.0.0.1:' + server.address().port);
  });
}

module.exports = { createApp };
