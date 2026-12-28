// Talks to the local Ollama server running qwen3:4b. This is the ONLY file that knows
// Ollama's URL format, so swapping to another model/provider means changing just this file.
import { config } from "../../config/env.js";

export const MODEL_LABEL = `Ollama (${config.ollamaModel})`;

// messages: [{ role: "system" | "user", content }]
// jsonSchema: Ollama "structured outputs" - the model is forced to answer in this JSON shape.
export async function chatJson(messages, jsonSchema, { timeoutMs = 600000 } = {}) {
  const res = await fetch(`${config.ollamaUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(timeoutMs),   // never hang forever if the model is stuck
    body: JSON.stringify({
      model: config.ollamaModel,
      stream: false,
      think: false,
      keep_alive: "30m",                          // qwen3 "thinking" off: faster, cleaner JSON
      format: jsonSchema,
      options: { temperature: 0 },            // 0 = most repeatable answers for the same CV
      messages,
    }),
  });
  if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
  const data = await res.json();
  const text = (data?.message?.content || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  return JSON.parse(text);                    // throws if the model returned broken JSON
}

// Used by GET /api/ai/status so the demo can show whether Qwen is reachable.
export async function ollamaStatus() {
  try {
    const res = await fetch(`${config.ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(3000) });
    const data = await res.json();
    const installed = (data.models || []).some((m) => m.name === config.ollamaModel || m.model === config.ollamaModel);
    return { reachable: true, model: config.ollamaModel, installed };
  } catch {
    return { reachable: false, model: config.ollamaModel, installed: false };
  }
}
