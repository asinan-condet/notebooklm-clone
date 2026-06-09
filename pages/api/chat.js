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

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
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
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({ error: data.error?.message || 'API error' });
    }

    const reply = data.content?.map((b) => b.text || '').join('') || '';
    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: 'Server error' });
  }
}
