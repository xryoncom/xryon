// Grok (xAI) provider, used by the "Xryon v1" chat model.
//
// The key is read from the server environment ONLY (GROK_API_KEY) - never put it in code or in a
// VITE_* variable, because anything in the frontend is public. Set it in Render -> Environment.
// Optional: GROK_MODEL (default grok-4), GROK_API_URL (default https://api.x.ai/v1/chat/completions).
// xAI's API follows the OpenAI chat format, so the request body is the same shape.

export const GROK_API_URL = process.env.GROK_API_URL || 'https://api.x.ai/v1/chat/completions';
export const GROK_MODEL = process.env.GROK_MODEL || 'grok-4';

function cleanKey(raw) {
  let k = String(raw || '').trim().replace(/^[\"'`]+|[\"'`]+$/g, '').trim();
  k = k.replace(/^(?:export\s+)?GROK_API_KEY\s*=\s*/i, '').replace(/^Bearer\s+/i, '');
  return k.replace(/\s+/g, '');
}

export const grokConfigured = () => Boolean(cleanKey(process.env.GROK_API_KEY));

// messages: [{role, content}] (system/user/assistant). Returns the reply text. Throws on any failure
// so the caller can fall back to the normal chain.
export async function callGrok(messages, { signal, maxTokens, temperature } = {}) {
  const key = cleanKey(process.env.GROK_API_KEY);
  if (!key) throw Error('Grok API key is not set (GROK_API_KEY).');
  const timeoutMs = Number(process.env.GROK_TIMEOUT_MS) || 120000;
  const body = {
    model: GROK_MODEL,
    messages: messages
      .filter((m) => String(m?.content ?? '').trim())
      .map((m) => ({ role: m.role === 'assistant' || m.role === 'system' ? m.role : 'user', content: String(m.content) })),
    max_tokens: maxTokens || Number(process.env.GROK_MAX_TOKENS) || 8000,
    stream: false,
  };
  if (typeof temperature === 'number') body.temperature = temperature;

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(Object.assign(Error('Grok took too long'), { name: 'TimeoutError' })), timeoutMs);
  const onOuter = () => ctl.abort(signal?.reason);
  if (signal) { if (signal.aborted) ctl.abort(signal.reason); else signal.addEventListener('abort', onOuter, { once: true }); }

  try {
    const res = await fetch(GROK_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    const raw = await res.text();
    if (!res.ok) throw Error(`Grok HTTP ${res.status}: ${raw.slice(0, 300)}`);
    const j = JSON.parse(raw);
    const text = j?.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim()) throw Error('Grok returned no text');
    return text;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.('abort', onOuter);
  }
}
