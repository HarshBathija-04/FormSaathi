// Shared by every AI call: Groq (OpenAI-compatible chat completions) is the only AI provider.
// Callers pick their own model, retries and error messages; this only makes the request.

const GROQ_BASE_URL = (process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/$/, "");

// body is the chat-completions request (model, messages, …). A network error or timeout throws;
// an unreadable reply gives data = null.
export async function groq(body, timeoutMs) {
  const res = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  return { res, data: await res.json().catch(() => null) };
}

// Untrusted text → one plain line: control characters and angle brackets removed, length capped.
export const clean = (s, max = 300) =>
  String(s ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
