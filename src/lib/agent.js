// Calls the server agent. The agent runs on the server; this only sends the task and reads the result.
export async function runAgent(task) {
  const res = await fetch("/api/functions/xryonAgent", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ task }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Agent error (${res.status})`);
  return data;
}

// Streams the agent's steps as they happen. onEvent gets { type: 'step' | 'final' | 'error', ... }.
export async function runAgentStream(task, conversationId, onEvent) {
  const res = await fetch("/api/functions/xryonAgentStream", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ task, conversation_id: conversationId || undefined }),
  });
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `Agent error (${res.status})`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let end;
    while ((end = buf.indexOf("\n\n")) >= 0) {
      const chunk = buf.slice(0, end);
      buf = buf.slice(end + 2);
      const line = chunk.split("\n").find((l) => l.startsWith("data: "));
      if (!line) continue;
      try { onEvent(JSON.parse(line.slice(6))); } catch { /* ignore a bad line */ }
    }
  }
}

// Approves (or cancels) an action the agent prepared, such as a GitHub push.
export async function decideAction(id, approve) {
  const res = await fetch("/api/functions/xryonAgentDecide", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, approve }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Could not update (${res.status})`);
  return data;
}
