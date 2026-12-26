/**
 * PROVIDER ADAPTERS — normalize every provider's chat API into one shape.
 *
 * Protocols:
 *   openai     -> POST {base}/chat/completions (Groq, OpenRouter, Cerebras,
 *                 NVIDIA NIM, Mistral, HF router, Ollama, LM Studio,
 *                 Fireworks)
 *   gemini     -> POST {base}/models/{model}:generateContent
 *   cohere     -> POST {base}/v2/chat
 *   cloudflare -> POST {base}/accounts/{accountId}/ai/run/{model}
 *
 * Error taxonomy used by the gateway failover logic:
 *   RATE_LIMIT  429           -> cooldown, try next provider
 *   AUTH        401/403       -> needs admin fix, try next
 *   SERVER      5xx           -> transient, try next
 *   TIMEOUT / NETWORK         -> transient, try next
 *   BAD_REQUEST 400           -> config/model problem, try next
 *   CONFIG / NO_KEY / PAID_BLOCKED -> skip before spending a request
 *
 * Token usage: taken from the provider response when available; otherwise
 * estimated (~4 chars/token) and flagged estimate=true so usage stats stay
 * honest.
 */
import type { ChatMsg, CallResult, GatewayErrorType } from "./types";

const DEFAULT_TIMEOUT_MS = 45_000;

type FetchInit = {
  url: string;
  headers: Record<string, string>;
  body: unknown;
  providerKey: string;
  model: string;
  timeoutMs?: number;
};

type HttpResult =
  | { ok: true; providerKey: string; model: string; latencyMs: number; json: Record<string, unknown>; httpStatus: number }
  | {
      ok: false;
      providerKey: string;
      model: string;
      latencyMs: number;
      errorType: GatewayErrorType;
      message: string;
      httpStatus?: number;
    };

async function httpCall(init: FetchInit): Promise<HttpResult> {
  const started = Date.now();
  const timeoutMs = init.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let res: Response;
  try {
    res = await fetch(init.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...init.headers },
      body: JSON.stringify(init.body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const isTimeout = msg.includes("abort") || msg.includes("AbortError") ||
      msg.includes("timeout") || msg.includes("TIMEOUT");
    return {
      ok: false,
      providerKey: init.providerKey,
      model: init.model,
      latencyMs: Date.now() - started,
      errorType: isTimeout ? "TIMEOUT" : "NETWORK",
      message: msg.slice(0, 300),
    };
  }

  const latencyMs = Date.now() - started;
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    /* non-JSON error body */
  }

  if (!res.ok) {
    const detail =
      (json && typeof json.error === "string" ? json.error : null) ??
      (json?.error as { message?: string } | undefined)?.message ??
      text.slice(0, 200);
    const errorType =
      res.status === 429
        ? "RATE_LIMIT"
        : res.status === 401 || res.status === 403
          ? "AUTH"
          : res.status >= 500
            ? "SERVER"
            : "BAD_REQUEST";
    return {
      ok: false,
      providerKey: init.providerKey,
      model: init.model,
      latencyMs,
      errorType,
      httpStatus: res.status,
      message: `${res.status} ${detail}`.slice(0, 300),
    };
  }
  return { ok: true, providerKey: init.providerKey, model: init.model, latencyMs, json: json ?? {}, httpStatus: 200 };
}

function estTokens(s: string): number {
  return Math.max(1, Math.ceil(s.length / 4));
}

// ---------- protocol: openai-compatible ----------

type OpenAIResponse = {
  choices?: { message?: { content?: string } }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
};

async function callOpenAI(
  args: {
    baseUrl: string;
    apiKey: string;
    model: string;
    messages: ChatMsg[];
    maxTokens: number;
    extraHeaders?: Record<string, string>;
    providerKey: string;
    timeoutMs?: number;
  }
): Promise<CallResult> {
  const r = await httpCall({
    url: `${args.baseUrl.replace(/\/$/, "")}/chat/completions`,
    headers: {
      Authorization: `Bearer ${args.apiKey}`,
      ...(args.extraHeaders ?? {}),
    },
    body: {
      model: args.model,
      messages: args.messages,
      max_tokens: args.maxTokens,
      temperature: 0.2,
      stream: false,
    },
    providerKey: args.providerKey,
    model: args.model,
    timeoutMs: args.timeoutMs,
  });
  if (!r.ok) return r;
  const j = r.json as unknown as OpenAIResponse;
  const text = j.choices?.[0]?.message?.content ?? "";
  if (!text) {
    return { ok: false, providerKey: r.providerKey, model: r.model, latencyMs: r.latencyMs, errorType: "SERVER", message: "empty completion" };
  }
  const u = j.usage;
  const prompt = u?.prompt_tokens ?? estTokens(args.messages.map((m) => m.content).join(" "));
  const completion = u?.completion_tokens ?? estTokens(text);
  return {
    ok: true, providerKey: r.providerKey, model: r.model, latencyMs: r.latencyMs, text,
    usage: { prompt, completion, total: u?.total_tokens ?? prompt + completion, estimate: !u },
  };
}

// ---------- protocol: gemini ----------

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
};

async function callGemini(
  args: {
    baseUrl: string;
    apiKey: string;
    model: string;
    messages: ChatMsg[];
    maxTokens: number;
    providerKey: string;
    timeoutMs?: number;
  }
): Promise<CallResult> {
  const system = args.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
  const contents = args.messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));
  const r = await httpCall({
    url: `${args.baseUrl.replace(/\/$/, "")}/models/${args.model}:generateContent`,
    headers: { "x-goog-api-key": args.apiKey },
    body: {
      contents,
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      generationConfig: { maxOutputTokens: args.maxTokens, temperature: 0.2 },
    },
    providerKey: args.providerKey,
    model: args.model,
    timeoutMs: args.timeoutMs,
  });
  if (!r.ok) return r;
  const j = r.json as unknown as GeminiResponse;
  const text = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  if (!text) {
    return { ok: false, providerKey: r.providerKey, model: r.model, latencyMs: r.latencyMs, errorType: "SERVER", message: "empty completion" };
  }
  const um = j.usageMetadata;
  const prompt = um?.promptTokenCount ?? estTokens(args.messages.map((m) => m.content).join(" "));
  const completion = um?.candidatesTokenCount ?? estTokens(text);
  return {
    ok: true, providerKey: r.providerKey, model: r.model, latencyMs: r.latencyMs, text,
    usage: { prompt, completion, total: um?.totalTokenCount ?? prompt + completion, estimate: !um },
  };
}

// ---------- protocol: cohere ----------

type CohereResponse = {
  message?: { content?: { text?: string }[] };
  usage?: {
    billed_tokens?: { input_tokens?: number; output_tokens?: number; total_tokens?: number };
    tokens?: { input_tokens?: number; output_tokens?: number };
  };
};

async function callCohere(
  args: {
    baseUrl: string;
    apiKey: string;
    model: string;
    messages: ChatMsg[];
    maxTokens: number;
    providerKey: string;
    timeoutMs?: number;
  }
): Promise<CallResult> {
  const r = await httpCall({
    url: `${args.baseUrl.replace(/\/$/, "")}/v2/chat`,
    headers: { Authorization: `Bearer ${args.apiKey}` },
    body: { model: args.model, messages: args.messages, max_tokens: args.maxTokens, temperature: 0.2 },
    providerKey: args.providerKey,
    model: args.model,
    timeoutMs: args.timeoutMs,
  });
  if (!r.ok) return r;
  const j = r.json as unknown as CohereResponse;
  const text = (j.message?.content ?? []).map((c) => c.text ?? "").join("");
  if (!text) {
    return { ok: false, providerKey: r.providerKey, model: r.model, latencyMs: r.latencyMs, errorType: "SERVER", message: "empty completion" };
  }
  const bt = j.usage?.billed_tokens;
  const tk = j.usage?.tokens;
  const prompt = bt?.input_tokens ?? tk?.input_tokens ?? estTokens(args.messages.map((m) => m.content).join(" "));
  const completion = bt?.output_tokens ?? tk?.output_tokens ?? estTokens(text);
  return {
    ok: true, providerKey: r.providerKey, model: r.model, latencyMs: r.latencyMs, text,
    usage: { prompt, completion, total: bt?.total_tokens ?? prompt + completion, estimate: !bt && !tk },
  };
}

// ---------- protocol: cloudflare ----------

type CloudflareResponse = {
  result?: { response?: string; usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } };
  errors?: { message?: string; code?: number }[];
};

async function callCloudflare(
  args: {
    baseUrl: string;
    apiKey: string;
    model: string;
    messages: ChatMsg[];
    maxTokens: number;
    accountId: string;
    providerKey: string;
    timeoutMs?: number;
  }
): Promise<CallResult> {
  if (!args.accountId) {
    return { ok: false, providerKey: args.providerKey, model: args.model, latencyMs: 0, errorType: "CONFIG", message: "Cloudflare Account ID missing (provider config JSON)" };
  }
  const r = await httpCall({
    url: `${args.baseUrl.replace(/\/$/, "")}/accounts/${args.accountId}/ai/run/${args.model}`,
    headers: { Authorization: `Bearer ${args.apiKey}` },
    body: { messages: args.messages, max_tokens: args.maxTokens, stream: false },
    providerKey: args.providerKey,
    model: args.model,
    timeoutMs: args.timeoutMs,
  });
  if (!r.ok) return r;
  const j = r.json as unknown as CloudflareResponse;
  if (j.errors && j.errors.length > 0) {
    return { ok: false, providerKey: r.providerKey, model: r.model, latencyMs: r.latencyMs, errorType: "SERVER", message: j.errors.map((e) => e.message).join("; ").slice(0, 200) };
  }
  const text = j.result?.response ?? "";
  if (!text) {
    return { ok: false, providerKey: r.providerKey, model: r.model, latencyMs: r.latencyMs, errorType: "SERVER", message: "empty completion" };
  }
  const u = j.result?.usage;
  const prompt = u?.prompt_tokens ?? estTokens(args.messages.map((m) => m.content).join(" "));
  const completion = u?.completion_tokens ?? estTokens(text);
  return {
    ok: true, providerKey: r.providerKey, model: r.model, latencyMs: r.latencyMs, text,
    usage: { prompt, completion, total: u?.total_tokens ?? prompt + completion, estimate: !u },
  };
}

// ---------- dispatcher ----------

export type AdapterArgs = {
  protocol: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: ChatMsg[];
  maxTokens: number;
  accountId?: string;
  providerKey: string;
  timeoutMs?: number;
};

export async function callProvider(args: AdapterArgs): Promise<CallResult> {
  switch (args.protocol) {
    case "openai":
      return callOpenAI(args);
    case "gemini":
      return callGemini(args);
    case "cohere":
      return callCohere(args);
    case "cloudflare":
      return callCloudflare({ ...args, accountId: args.accountId ?? "" });
    default:
      return {
        ok: false, providerKey: args.providerKey, model: args.model, latencyMs: 0,
        errorType: "CONFIG", message: `unknown protocol ${args.protocol}`,
      };
  }
}
