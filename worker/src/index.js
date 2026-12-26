// Answers portfolio visitors' questions about Dnyanesh using Google Gemini.
// The website sends the chat so far; this Worker adds the profile prompt and the secret key.
import SYSTEM_PROMPT from "./system-prompt.md";

const MAX_MESSAGES = 20; // the website sends at most this many; older turns are dropped
const MAX_CHARS = 1000; // per message
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const FALLBACK =
  "Sorry, I can't answer that one. You can download Dnyanesh's résumé or reach him through the Contact section.";

const worker = {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") ?? "";
    const allowed = env.ALLOWED_ORIGINS.split(",").map((o) => o.trim());
    const isAllowed = allowed.includes(origin);
    const cors = isAllowed
      ? {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
          Vary: "Origin",
        }
      : { Vary: "Origin" };

    if (request.method === "OPTIONS") return new Response(null, { status: isAllowed ? 204 : 403, headers: cors });
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);
    // Stops other websites from embedding this chat. Scripts can fake Origin, so the rate limit below still matters.
    if (!isAllowed) return json({ error: "Forbidden" }, 403, cors);

    if (env.CHAT_LIMITER) {
      const visitor = request.headers.get("CF-Connecting-IP") ?? "unknown";
      const { success } = await env.CHAT_LIMITER.limit({ key: visitor });
      if (!success) return json({ error: "rate_limited" }, 429, cors);
    }

    let messages;
    try {
      messages = parseMessages(await request.json());
    } catch {
      return json({ error: "Invalid request" }, 400, cors);
    }

    let response;
    try {
      response = await fetch(`${GEMINI_URL}/${env.GEMINI_MODEL}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        signal: AbortSignal.timeout(45000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
          generationConfig: {
            maxOutputTokens: 1024,
            thinkingConfig: { thinkingLevel: "minimal" },
          },
        }),
      });
    } catch (error) {
      const timedOut = error instanceof DOMException && error.name === "TimeoutError";
      console.error(timedOut ? "Gemini request timed out" : "Gemini request failed", error);
      return json({ error: timedOut ? "timeout" : "upstream" }, timedOut ? 504 : 502, cors);
    }

    if (!response.ok) {
      console.error("Gemini error", response.status, (await response.text()).slice(0, 500));
      return json({ error: response.status === 429 ? "busy" : "upstream" }, response.status === 429 ? 429 : 502, cors);
    }

    const data = await response.json();
    const candidate = data.candidates?.[0];
    const reply = (candidate?.content?.parts ?? [])
      .filter((part) => !part.thought && typeof part.text === "string")
      .map((part) => part.text)
      .join("")
      .trim();
    if (!reply) console.warn("No answer", data.promptFeedback?.blockReason, candidate?.finishReason);
    return json({ reply: reply || FALLBACK }, 200, cors);
  },
};

export default worker;

// Accepts { messages: [{ role: "user" | "assistant", content: string }] } ending with the visitor's question.
function parseMessages(body) {
  if (!Array.isArray(body?.messages)) throw new Error("messages must be an array");
  const messages = body.messages.slice(-MAX_MESSAGES).map((m) => {
    if ((m?.role !== "user" && m?.role !== "assistant") || typeof m.content !== "string") throw new Error("bad message");
    const content = m.content.trim().slice(0, MAX_CHARS);
    if (!content) throw new Error("empty message");
    return { role: m.role, content };
  });
  // Gemini expects the conversation to start with the user and end with the new question.
  while (messages[0]?.role === "assistant") messages.shift();
  if (messages.at(-1)?.role !== "user") throw new Error("last message must be the visitor's");
  return messages;
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });
}
