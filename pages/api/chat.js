const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const UPSTREAM_TIMEOUT_MS = 60000;

function validate({ messages, sources }) {
  if (!Array.isArray(messages) || messages.length === 0) return 'messages must be a non-empty array';
  if (!Array.isArray(sources) || sources.length === 0) return 'sources must be a non-empty array';
  for (const m of messages) {
    if (!m || typeof m.content !== 'string' || (m.role !== 'user' && m.role !== 'assistant')) {
      return 'each message needs a string content and a role of user or assistant';
    }
  }
  for (const s of sources) {
    if (!s || typeof s.text !== 'string' || typeof s.title !== 'string') {
      return 'each source needs a string title and text';
    }
  }
  return null;
}

// An upstream credential or quota problem is a server-side fault, not a bad client request.
function clientStatusFor(upstreamStatus) {
  if (upstreamStatus === 429) return 429;
  if (upstreamStatus === 401 || upstreamStatus === 403) return 500;
  if (upstreamStatus >= 500) return 502;
  return upstreamStatus;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    console.error('[api/chat] ANTHROPIC_API_KEY is not configured');
    return res.status(500).json({ error: 'Server is missing ANTHROPIC_API_KEY. Set it and restart.' });
  }

  const { messages, sources } = req.body || {};
  const invalid = validate({ messages, sources });
  if (invalid) return res.status(400).json({ error: invalid });

  const sourcesContext = sources
    .map((s, i) => `[Source ${i + 1}: ${s.title}]\n${s.text}`)
    .join('\n\n---\n\n');

  const systemPrompt = `You are a helpful notebook assistant. Answer questions based ONLY on the provided sources below. If the answer isn't in the sources, say so clearly. When referencing information, mention which source it comes from.

SOURCES:
${sourcesContext}`;

  let response;
  try {
    response = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1024,
        system: systemPrompt,
        messages,
      }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (err) {
    const timedOut = err.name === 'TimeoutError' || err.name === 'AbortError';
    console.error('[api/chat] request to Anthropic failed:', err);
    return res.status(timedOut ? 504 : 502).json({
      error: timedOut
        ? 'The model took too long to respond. Please try again.'
        : `Could not reach the Anthropic API: ${err.message}`,
    });
  }

  let raw;
  try {
    raw = await response.text();
  } catch (err) {
    console.error('[api/chat] failed to read the Anthropic response body:', err);
    return res.status(502).json({ error: 'The connection to the Anthropic API was interrupted.' });
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    console.error(
      `[api/chat] Anthropic returned non-JSON body (status ${response.status}):`,
      raw.slice(0, 500)
    );
    return res.status(502).json({
      error: `Unexpected response from the Anthropic API (status ${response.status}).`,
    });
  }

  if (!response.ok) {
    const message = data?.error?.message || `Anthropic API error (status ${response.status})`;
    console.error(`[api/chat] Anthropic API error (status ${response.status}):`, message);
    return res.status(clientStatusFor(response.status)).json({ error: message });
  }

  const reply = Array.isArray(data?.content)
    ? data.content.map((b) => b.text || '').join('').trim()
    : '';

  if (!reply) {
    console.error('[api/chat] Anthropic returned no text content:', JSON.stringify(data).slice(0, 500));
    return res.status(502).json({ error: 'The model returned an empty response. Please try again.' });
  }

  return res.status(200).json({ reply });
}
