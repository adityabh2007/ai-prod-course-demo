const { once } = require('node:events');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createApp } = require('../server');

test('AI routes send each input type and stream text deltas in order', async (t) => {
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-key';
  t.after(() => {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  });

  const candidates = ['Shillong', 'Bengaluru', 'Srinagar'].map((city) => ({ city, reason: 'Cool air' }));
  const requests = [];
  const server = createApp({
    mode: 'demo',
    fetchAi: async (_url, options) => {
      const request = JSON.parse(options.body);
      requests.push(request);
      if (request.stream) {
        return new Response(new ReadableStream({
          start(controller) {
            for (const chunk of [
              'data: {"type":"response.output_',
              'text.delta","delta":"Best match: "}\n\n',
              'data: {"type":"response.output_text.delta","delta":"Shillong"}\n\n',
              'data: {"type":"response.completed"}\n\n',
            ]) controller.enqueue(Buffer.from(chunk));
            controller.close();
          },
        }));
      }
      return Response.json({ status: 'completed', output: [{
        type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ candidates }) }],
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

  const inputs = requests.map(({ input }) => input[0].content[0]);
  assert.deepEqual(inputs[0], { type: 'input_text', text: 'Cool mist' });
  assert.equal(inputs[1].image_url, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(inputs[2].file_data, 'data:application/pdf;base64,JVBERi0xLjQ=');
  assert.equal(requests[3].stream, true);
});
