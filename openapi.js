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

const candidate = object({ city: string, reason: string });
const aiMatches = object({ bestMatch: candidate, candidates: array(candidate) });

function aiPost(summary, types, streaming = false) {
  const error = object({ error: string });
  return {
    post: {
      summary,
      tags: ['AI city matching'],
      requestBody: {
        required: true,
        content: Object.fromEntries(types.map((type) => [
          type, { schema: type === 'text/plain' ? { ...string, maxLength: 2000 } : { ...string, format: 'binary' } },
        ])),
      },
      responses: {
        200: streaming
          ? { description: 'Plain text sent incrementally. Use curl -N to observe the stream.', content: { 'text/plain': { schema: string } } }
          : response('Three ranked city matches and the best match', aiMatches),
        400: response('Empty or invalid input', error),
        413: response('Input exceeds the byte limit', error),
        415: response('Unsupported content type', error),
        502: response('AI provider failed or returned an invalid answer', error),
        503: response('Gemini API key missing', error),
      },
    },
  };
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
    description: 'Expected behavior for the Weather Lab endpoints. Use Try it out to compare the running app with this contract.',
  },
  paths: {
    '/api/ai/text': aiPost('Match a weather description', ['text/plain']),
    '/api/ai/stream': aiPost('Stream matches for a weather description', ['text/plain'], true),
    '/api/ai/image': aiPost('Match the weather in a photo', ['image/jpeg', 'image/png', 'image/webp']),
    '/api/ai/poem': aiPost('Match the weather imagery in a poem', ['application/pdf']),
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
    }), weatherParameters),
    '/api/forecast': get('Read the three-day forecast', object({
      unit: string,
      days: array(object({ date: { ...string, format: 'date' }, weatherCode: integer, high: number, low: number })),
    }), weatherParameters),
  },
};
