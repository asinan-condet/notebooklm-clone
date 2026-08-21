const DEFAULT_BASE_URL = 'https://api.anthropic.com';
const DEFAULT_MODEL = 'claude-sonnet-4-20250514';
const MAX_TOKENS = 1024;

function buildUpstreamRequest(systemPrompt, messages) {
  const baseUrl = (process.env.AI_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const apiKey = process.env.AI_API_KEY || process.env.ANTHROPIC_API_KEY;
  const model = process.env.AI_MODEL || DEFAULT_MODEL;

  if (process.env.AI_API_FORMAT === 'openai') {
    return {
      url: `${baseUrl}/v1/chat/completions`,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: {
        model,
        max_tokens: MAX_TOKENS,
        messages: [{ role: 'system', content: systemPrompt }, ...messages],
      },
    };
  }

  return {
    url: `${baseUrl}/v1/messages`,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: {
      model,
      max_tokens: MAX_TOKENS,
      system: systemPrompt,
      messages,
    },
  };
}

function extractReply(data) {
  if (process.env.AI_API_FORMAT === 'openai') {
    return data.choices?.[0]?.message?.content || '';
  }
  return data.content?.map((b) => b.text || '').join('') || '';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { messages, sources } = req.body;
  if (!messages || !sources) return res.status(400).json({ error: 'Missing fields' });

  const sourcesContext = sources
    .map((s, i) => `[Source ${i + 1}: ${s.title}]\n${s.text}`)
    .join('\n\n---\n\n');

  const systemPrompt = `You are a helpful notebook assistant. Answer questions based ONLY on the provided sources below. If the answer isn't in the sources, say so clearly. When referencing information, mention which source it comes from.

SOURCES:
${sourcesContext}`;

  const upstream = buildUpstreamRequest(systemPrompt, messages);

  try {
    const response = await fetch(upstream.url, {
      method: 'POST',
      headers: upstream.headers,
      body: JSON.stringify(upstream.body),
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({ error: data.error?.message || 'API error' });
    }

    return res.status(200).json({ reply: extractReply(data) });
  } catch (err) {
    return res.status(500).json({ error: 'Server error' });
  }
}
