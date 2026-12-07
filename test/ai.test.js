const { once } = require('node:events');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createApp } = require('../server');

test('AI routes send each input type and stream text deltas in order', async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  });

  const candidates = ['Shillong', 'Bengaluru', 'Srinagar'].map((city) => ({ city, reason: 'Cool air' }));
  const requests = [];
  const server = createApp({
    mode: 'demo',
    fetchAi: async (url, options) => {
      const endpoint = new URL(url);
      assert.equal(endpoint.origin, 'https://generativelanguage.googleapis.com');
      assert.equal(options.headers['x-goog-api-key'], 'test-key');
      const request = JSON.parse(options.body);
      requests.push(request);
      assert.match(request.systemInstruction.parts[0].text, /Indian cities/);
      if (endpoint.searchParams.get('alt') === 'sse') {
        assert.match(endpoint.pathname, /:streamGenerateContent$/);
        assert.equal(request.generationConfig.responseMimeType, undefined);
        return new Response(new ReadableStream({
          start(controller) {
            for (const chunk of [
              'data: {"candi',
              'dates":[{"content":{"parts":[{"thought":true,"text":"Internal"},{"text":"Best match: "}]}}]}\n\n',
              'data: {"candidates":[{"content":{"parts":[{"text":"Shillong"}]},"finishReason":"STOP"}]}\n\n',
            ]) controller.enqueue(Buffer.from(chunk));
            controller.close();
          },
        }));
      }
      assert.match(endpoint.pathname, /:generateContent$/);
      assert.equal(request.generationConfig.responseMimeType, 'application/json');
      assert.equal(request.generationConfig.responseJsonSchema.properties.candidates.minItems, 3);
      return Response.json({ candidates: [{
        finishReason: 'STOP',
        content: { parts: [{ text: JSON.stringify({ candidates }) }] },
      }] });
    },
  });
  server.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const post = (route, type, body) => fetch(`http://127.0.0.1:${server.address().port}/api/ai/${route}`, {
    method: 'POST', headers: { 'Content-Type': type }, body,
  });

  const blank = await post('text', 'text/plain', '  ');
  assert.equal(blank.status, 400);
  const invalid = await post('poem', 'application/pdf', 'just text');
  assert.equal(invalid.status, 400);
  const large = await post('text', 'text/plain', 'a'.repeat(8001));
  assert.equal(large.status, 413);
  assert.equal(requests.length, 0);

  for (const [route, type, body] of [
    ['text', 'text/plain', '  Cool mist  '],
    ['image', 'image/png', Buffer.from('89504e470d0a1a0a', 'hex')],
    ['poem', 'application/pdf', '%PDF-1.4'],
  ]) {
    const response = await post(route, type, body);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { bestMatch: candidates[0], candidates });
  }
  const stream = await post('stream', 'text/plain', 'Cool mist');
  assert.equal(stream.headers.get('content-type'), 'text/plain; charset=utf-8');
  assert.equal(await stream.text(), 'Best match: Shillong');

  const inputs = requests.map(({ contents }) => contents[0].parts[0]);
  assert.deepEqual(inputs[0], { text: 'Cool mist' });
  assert.deepEqual(inputs[1], { inlineData: { mimeType: 'image/png', data: 'iVBORw0KGgo=' } });
  assert.deepEqual(inputs[2], { inlineData: { mimeType: 'application/pdf', data: 'JVBERi0xLjQ=' } });
  assert.deepEqual(inputs[3], { text: 'Cool mist' });
});
