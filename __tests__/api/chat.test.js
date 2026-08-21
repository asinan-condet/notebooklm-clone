/**
 * @jest-environment node
 */
import handler from '../../pages/api/chat';

function mockRes() {
  const res = {};
  res.statusCode = null;
  res.body = undefined;
  res.status = jest.fn(code => {
    res.statusCode = code;
    return res;
  });
  res.json = jest.fn(payload => {
    res.body = payload;
    return res;
  });
  res.end = jest.fn(() => res);
  return res;
}

function anthropicResponse({ ok = true, status = 200, json }) {
  return { ok, status, json: jest.fn().mockResolvedValue(json) };
}

const sources = [
  { id: '1', title: 'Chapter 1', text: 'Whales are mammals.' },
  { id: '2', title: 'Notes', text: 'Meeting was on Monday.' },
];
const messages = [{ role: 'user', content: 'What are whales?' }];

describe('POST /api/chat', () => {
  beforeEach(() => {
    global.fetch = jest.fn();
    process.env.ANTHROPIC_API_KEY = 'test-key';
  });

  afterEach(() => {
    jest.resetAllMocks();
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.AI_API_KEY;
    delete process.env.AI_BASE_URL;
    delete process.env.AI_API_FORMAT;
    delete process.env.AI_MODEL;
  });

  it('rejects non-POST methods with 405', async () => {
    const res = mockRes();
    await handler({ method: 'GET', body: {} }, res);

    expect(res.status).toHaveBeenCalledWith(405);
    expect(res.end).toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['missing messages', { sources }],
    ['missing sources', { messages }],
    ['empty body', {}],
  ])('returns 400 when %s', async (_label, body) => {
    const res = mockRes();
    await handler({ method: 'POST', body }, res);

    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: 'Missing fields' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('sends the api key, version header and numbered sources in the system prompt', async () => {
    global.fetch.mockResolvedValue(
      anthropicResponse({ json: { content: [{ text: 'ok' }] } })
    );
    const res = mockRes();
    await handler({ method: 'POST', body: { messages, sources } }, res);

    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init.method).toBe('POST');
    expect(init.headers['x-api-key']).toBe('test-key');
    expect(init.headers['anthropic-version']).toBe('2023-06-01');

    const payload = JSON.parse(init.body);
    expect(payload.messages).toEqual(messages);
    expect(payload.model).toBe('claude-sonnet-4-20250514');
    expect(payload.max_tokens).toBe(1024);
    expect(payload.system).toContain('[Source 1: Chapter 1]\nWhales are mammals.');
    expect(payload.system).toContain('[Source 2: Notes]\nMeeting was on Monday.');
    expect(payload.system).toContain('---');
  });

  it('joins multiple content blocks into a single reply', async () => {
    global.fetch.mockResolvedValue(
      anthropicResponse({
        json: { content: [{ text: 'Whales ' }, { text: 'are mammals.' }] },
      })
    );
    const res = mockRes();
    await handler({ method: 'POST', body: { messages, sources } }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ reply: 'Whales are mammals.' });
  });

  it('treats content blocks without text as empty strings', async () => {
    global.fetch.mockResolvedValue(
      anthropicResponse({
        json: { content: [{ type: 'tool_use' }, { text: 'hi' }] },
      })
    );
    const res = mockRes();
    await handler({ method: 'POST', body: { messages, sources } }, res);

    expect(res.body).toEqual({ reply: 'hi' });
  });

  it('replies with an empty string when the response has no content', async () => {
    global.fetch.mockResolvedValue(anthropicResponse({ json: {} }));
    const res = mockRes();
    await handler({ method: 'POST', body: { messages, sources } }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ reply: '' });
  });

  it('forwards upstream error status and message', async () => {
    global.fetch.mockResolvedValue(
      anthropicResponse({
        ok: false,
        status: 429,
        json: { error: { message: 'rate limited' } },
      })
    );
    const res = mockRes();
    await handler({ method: 'POST', body: { messages, sources } }, res);

    expect(res.statusCode).toBe(429);
    expect(res.body).toEqual({ error: 'rate limited' });
  });

  it('falls back to a generic message when the upstream error has no message', async () => {
    global.fetch.mockResolvedValue(
      anthropicResponse({ ok: false, status: 500, json: {} })
    );
    const res = mockRes();
    await handler({ method: 'POST', body: { messages, sources } }, res);

    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ error: 'API error' });
  });

  it('returns 500 when the upstream request throws', async () => {
    global.fetch.mockRejectedValue(new Error('network down'));
    const res = mockRes();
    await handler({ method: 'POST', body: { messages, sources } }, res);

    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ error: 'Server error' });
  });

  describe('provider configuration', () => {
    it('routes to a custom base url, trimming trailing slashes', async () => {
      process.env.AI_BASE_URL = 'http://127.0.0.1:20128/';
      global.fetch.mockResolvedValue(
        anthropicResponse({ json: { content: [{ text: 'routed' }] } })
      );
      const res = mockRes();
      await handler({ method: 'POST', body: { messages, sources } }, res);

      expect(global.fetch.mock.calls[0][0]).toBe('http://127.0.0.1:20128/v1/messages');
      expect(res.body).toEqual({ reply: 'routed' });
    });

    it('uses AI_MODEL and AI_API_KEY when set', async () => {
      process.env.AI_MODEL = 'glm-5';
      process.env.AI_API_KEY = 'router-key';
      global.fetch.mockResolvedValue(
        anthropicResponse({ json: { content: [{ text: 'ok' }] } })
      );
      const res = mockRes();
      await handler({ method: 'POST', body: { messages, sources } }, res);

      const [, init] = global.fetch.mock.calls[0];
      expect(init.headers['x-api-key']).toBe('router-key');
      expect(JSON.parse(init.body).model).toBe('glm-5');
    });

    it('sends an OpenAI-shaped request when AI_API_FORMAT=openai', async () => {
      process.env.AI_API_FORMAT = 'openai';
      process.env.AI_BASE_URL = 'http://127.0.0.1:20128';
      process.env.AI_API_KEY = 'router-key';
      global.fetch.mockResolvedValue(
        anthropicResponse({
          json: { choices: [{ message: { content: 'openai reply' } }] },
        })
      );
      const res = mockRes();
      await handler({ method: 'POST', body: { messages, sources } }, res);

      const [url, init] = global.fetch.mock.calls[0];
      expect(url).toBe('http://127.0.0.1:20128/v1/chat/completions');
      expect(init.headers.Authorization).toBe('Bearer router-key');
      expect(init.headers['anthropic-version']).toBeUndefined();

      const payload = JSON.parse(init.body);
      expect(payload.system).toBeUndefined();
      expect(payload.messages[0].role).toBe('system');
      expect(payload.messages[0].content).toContain('[Source 1: Chapter 1]');
      expect(payload.messages.slice(1)).toEqual(messages);
      expect(res.body).toEqual({ reply: 'openai reply' });
    });

    it('replies with an empty string when an OpenAI response has no choices', async () => {
      process.env.AI_API_FORMAT = 'openai';
      global.fetch.mockResolvedValue(anthropicResponse({ json: {} }));
      const res = mockRes();
      await handler({ method: 'POST', body: { messages, sources } }, res);

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({ reply: '' });
    });
  });

  it('accepts an empty sources array and sends an empty source context', async () => {
    global.fetch.mockResolvedValue(
      anthropicResponse({ json: { content: [{ text: 'no sources' }] } })
    );
    const res = mockRes();
    await handler({ method: 'POST', body: { messages, sources: [] } }, res);

    const payload = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(payload.system).toMatch(/SOURCES:\n$/);
    expect(res.statusCode).toBe(200);
  });
});
