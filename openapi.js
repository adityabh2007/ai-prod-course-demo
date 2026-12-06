const string = { type: 'string' };
const number = { type: 'number' };
const integer = { type: 'integer' };
const object = (properties) => ({ type: 'object', required: Object.keys(properties), properties });
const array = (items) => ({ type: 'array', items });
const query = (name, schema, description, required = true) => ({
  name, in: 'query', required, description, schema,
});

function response(description, schema) {
  return { description, content: { 'application/json': { schema } } };
}

function get(summary, schema, parameters = []) {
  const responses = { 200: response('Successful request', schema) };
  if (parameters.length) {
    const error = object({ error: string });
    responses[400] = response('Invalid query parameters', error);
    responses[502] = response('Weather provider unavailable', error);
  }
  return { get: { summary, parameters, responses } };
}

const weatherParameters = [
  query('lat', { ...number, minimum: -90, maximum: 90, example: 28.61 }, 'Latitude in degrees.'),
  query('lon', { ...number, minimum: -180, maximum: 180, example: 77.21 }, 'Longitude in degrees.'),
  query('units', { ...string, enum: ['celsius', 'fahrenheit'], default: 'celsius' }, 'Temperature unit.', false),
];

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'Weather Lab API',
    version: '1.0.0',
    description: 'Expected behavior for the four Weather Lab endpoints. Use Try it out to compare the running app with this contract.',
  },
  paths: {
    '/api/health': get('Check whether the server is running', object({
      status: { ...string, enum: ['ok'] }, mode: { ...string, enum: ['live', 'demo'] },
    })),
    '/api/locations': get('Search for matching cities', object({
      locations: array(object({
        id: integer, name: string, region: string, country: string, latitude: number, longitude: number,
      })),
    }), [query('q', { ...string, minLength: 2, maxLength: 80, example: 'New Delhi' }, 'City name, trimmed before validation.')]),
    '/api/current': get('Read current weather conditions', object({
      temperature: number, unit: string, weatherCode: integer, windSpeed: number, windUnit: string,
      windGust: { ...number, nullable: true, description: 'Current gust speed, or null when unavailable.' },
      windGustUnit: { ...string, nullable: true, description: 'Gust speed unit, or null when unavailable.' },
    }), weatherParameters),
    '/api/forecast': get('Read the three-day forecast', object({
      unit: string,
      days: array(object({ date: { ...string, format: 'date' }, weatherCode: integer, high: number, low: number })),
    }), weatherParameters),
  },
};
