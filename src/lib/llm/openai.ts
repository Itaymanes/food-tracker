import "server-only";

export class LlmError extends Error {}

type JsonSchema = Record<string, unknown>;

/** A user message: text, optionally with images (data: URLs or https URLs). */
export type UserContent = string | { text: string; images: string[] };

function userMessage(content: UserContent) {
  if (typeof content === "string" || content.images.length === 0)
    return { role: "user", content: typeof content === "string" ? content : content.text };
  return {
    role: "user",
    content: [
      { type: "text", text: content.text },
      ...content.images.map((url) => ({ type: "image_url", image_url: { url, detail: "auto" } })),
    ],
  };
}

export type ChatJsonResult<T> = {
  data: T;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
};

/**
 * One Chat Completions call with a strict JSON-schema response.
 * Plain fetch (no SDK) to keep the server bundle small.
 */
export async function chatJson<T>(opts: {
  model: string;
  system: string;
  user: UserContent;
  schemaName: string;
  schema: JsonSchema;
  reasoningEffort?: string;
  timeoutMs?: number;
}): Promise<ChatJsonResult<T>> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new LlmError("OPENAI_API_KEY is not set");

  const started = Date.now();
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
    body: JSON.stringify({
      model: opts.model,
      messages: [
        { role: "system", content: opts.system },
        userMessage(opts.user),
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: opts.schemaName, strict: true, schema: opts.schema },
      },
      ...(opts.reasoningEffort ? { reasoning_effort: opts.reasoningEffort } : {}),
    }),
  }).catch((e: unknown) => {
    throw new LlmError(`OpenAI request failed: ${e instanceof Error ? e.message : String(e)}`);
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new LlmError(`OpenAI ${res.status}: ${body.slice(0, 300)}`);
  }
  const json = (await res.json()) as {
    model: string;
    choices: { message: { content: string | null; refusal?: string | null } }[];
    usage?: { prompt_tokens: number; completion_tokens: number };
  };
  const msg = json.choices[0]?.message;
  if (!msg?.content) throw new LlmError(`OpenAI returned no content${msg?.refusal ? `: ${msg.refusal}` : ""}`);

  let data: T;
  try {
    data = JSON.parse(msg.content) as T;
  } catch {
    throw new LlmError("OpenAI returned invalid JSON");
  }
  return {
    data,
    model: json.model,
    inputTokens: json.usage?.prompt_tokens ?? 0,
    outputTokens: json.usage?.completion_tokens ?? 0,
    latencyMs: Date.now() - started,
  };
}
