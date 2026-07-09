// Server-only helpers for AI calls (embeddings + chat).
//
// Two modes, auto-detected at runtime:
//
// 1. LOCAL / SELF-HOSTED (recommended when running the downloaded ZIP):
//    Set OPENAI_API_KEY in your .env. Requests go directly to OpenAI.
//    Get a key at https://platform.openai.com/api-keys
//
// 2. LOVABLE HOSTED: If OPENAI_API_KEY is not set, we fall back to the
//    Lovable AI Gateway using LOVABLE_API_KEY. This only works inside the
//    Lovable preview / published deployment where the key is injected.
//
// Embedding dimension is 1536 in both modes (text-embedding-3-small), so
// the pgvector column and stored embeddings remain compatible.

type Provider = "openai" | "lovable";

function resolveProvider(): { provider: Provider; baseUrl: string; apiKey: string; chatModel: string; embedModel: string } {
  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey) {
    return {
      provider: "openai",
      baseUrl: "https://api.openai.com/v1",
      apiKey: openaiKey,
      chatModel: process.env.OPENAI_CHAT_MODEL ?? "gpt-4o-mini",
      embedModel: "text-embedding-3-small",
    };
  }
  const lovableKey = process.env.LOVABLE_API_KEY;
  if (lovableKey) {
    return {
      provider: "lovable",
      baseUrl: "https://ai.gateway.lovable.dev/v1",
      apiKey: lovableKey,
      chatModel: "google/gemini-2.5-flash",
      embedModel: "openai/text-embedding-3-small",
    };
  }
  throw new Error(
    "No AI key configured. Set OPENAI_API_KEY in your .env (get one at https://platform.openai.com/api-keys) to run locally.",
  );
}

export async function embed(input: string | string[]): Promise<number[][]> {
  const { baseUrl, apiKey, embedModel } = resolveProvider();
  const res = await fetch(`${baseUrl}/embeddings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: embedModel,
      input,
      dimensions: 1536,
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Embedding failed (${res.status}): ${t.slice(0, 300)}`);
  }
  const json = (await res.json()) as { data: { embedding: number[] }[] };
  return json.data.map((d) => d.embedding);
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export async function chatComplete(
  messages: ChatMessage[],
  opts: { model?: string; temperature?: number } = {},
): Promise<string> {
  const { baseUrl, apiKey, chatModel } = resolveProvider();
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: opts.model ?? chatModel,
      messages,
      temperature: opts.temperature ?? 0.3,
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    if (res.status === 429) throw new Error("AI rate limit reached. Please retry shortly.");
    if (res.status === 402) throw new Error("AI credits exhausted. Add credits to your provider account.");
    if (res.status === 401) throw new Error("AI key is invalid. Check OPENAI_API_KEY in your .env.");
    throw new Error(`Chat failed (${res.status}): ${t.slice(0, 300)}`);
  }
  const json = (await res.json()) as { choices: { message: { content: string } }[] };
  return json.choices[0]?.message?.content ?? "";
}
