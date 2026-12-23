// The only place that talks to the LLM. The key stays on the server.
const DEFAULT_MODEL = "gemini-3.5-flash-lite";

export const llmEnabled = () => Boolean(process.env.GEMINI_API_KEY);

// Returns the reply text, or null on any failure. Callers must have a fallback.
export async function askLLM(system, input, { timeoutMs = 10000 } = {}) {
  if (!llmEnabled()) return null;
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY, // a header, so it is never in a logged URL
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: input.slice(0, 600) }] }],
          generationConfig: { maxOutputTokens: 300 },
        }),
      }
    );
    if (!res.ok) {
      console.error(`LLM request failed: HTTP ${res.status}`);
      return null;
    }
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
    return text || null;
  } catch (err) {
    console.error("LLM request failed:", err.name);
    return null;
  }
}
