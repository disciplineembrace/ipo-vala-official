/**
 * MULTI-AI PROVIDER REGISTRY — IPO VALA OFFICIAL gateway.
 *
 * Free-access honesty policy (admin requirement):
 *   tier FREE_LIMITED  -> provider publishes a permanent free tier with
 *                         documented rate/token caps (never counts trial
 *                         credits).
 *   tier FREE_SELFHOST -> runs on your own machine (Ollama / LM Studio),
 *                         no cloud cost at all.
 *   tier CONDITIONAL   -> free API access exists only if the admin turned it
 *                         on with the vendor (e.g. Mistral "experiment" plan,
 *                         HF free inference credits) — ships disabled.
 *   tier TRIAL         -> sign-up credits only, NOT permanent free access
 *                         (NVIDIA NIM credits, Fireworks trial). These are
 *                         gated behind explicit admin approval for paid use
 *                         and are never selected by the automatic chain.
 *
 * seedProviders() is create-if-missing and NEVER overwrites admin edits.
 */

export type ProviderTier =
  | "FREE_LIMITED"
  | "FREE_SELFHOST"
  | "CONDITIONAL"
  | "TRIAL";

export type ProviderSpec = {
  key: string;
  name: string;
  protocol: "openai" | "gemini" | "cohere" | "cloudflare";
  baseUrl: string;
  model: string; // default model id; admin-editable
  tier: ProviderTier;
  freeNotes: string;
  limits: string;
  docsUrl: string;
  needsAccountId?: boolean; // extra config JSON required
};

export const PROVIDER_SPECS: ProviderSpec[] = [
  {
    key: "gemini",
    name: "Google Gemini",
    protocol: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    model: "gemini-2.5-flash",
    tier: "FREE_LIMITED",
    freeNotes:
      "Permanent free tier on Google AI Studio keys for flash-class models.",
    limits: "Free tier: strict RPM + requests/day caps, context caching limits. Check AI Studio for current numbers.",
    docsUrl: "https://aistudio.google.com/apikey",
  },
  {
    key: "groq",
    name: "Groq",
    protocol: "openai",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    tier: "FREE_LIMITED",
    freeNotes:
      "Permanent free developer tier — very fast inference, community models.",
    limits: "Free tier: low RPM/TPD per model (e.g. ~30 RPM / ~14.4k req/day on popular models; verify on console.groq.com).",
    docsUrl: "https://console.groq.com/keys",
  },
  {
    key: "openrouter",
    name: "OpenRouter",
    protocol: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "", // admin must pick a model id ending in ":free"
    tier: "FREE_LIMITED",
    freeNotes:
      "Free only for model ids ending in ':free'. The gateway enforces this.",
    limits: ":free models: ~20 req/min, 50 req/day (or 1000/day with $10 credit history). Non-free models cost money.",
    docsUrl: "https://openrouter.ai/keys",
  },
  {
    key: "cloudflare",
    name: "Cloudflare Workers AI",
    protocol: "cloudflare",
    baseUrl: "https://api.cloudflare.com/client/v4",
    model: "@cf/meta/llama-3.1-8b-instruct",
    tier: "FREE_LIMITED",
    freeNotes:
      "Permanent daily free neuron allocation on every Workers AI account.",
    limits: "Free allocation: 10,000 neurons/day (model-dependent usage). Needs Account ID in config.",
    docsUrl: "https://dash.cloudflare.com/profile/api-tokens",
    needsAccountId: true,
  },
  {
    key: "cohere",
    name: "Cohere",
    protocol: "cohere",
    baseUrl: "https://api.cohere.com",
    model: "command-r7b-12-2024",
    tier: "FREE_LIMITED",
    freeNotes:
      "Trial keys are free forever with strict rate/monthly caps (not expiring credits).",
    limits: "Trial key: ~20 req/min and ~1,000 calls/month across models.",
    docsUrl: "https://dashboard.cohere.com/api-keys",
  },
  {
    key: "cerebras",
    name: "Cerebras",
    protocol: "openai",
    baseUrl: "https://api.cerebras.ai/v1",
    model: "llama-3.3-70b",
    tier: "FREE_LIMITED",
    freeNotes:
      "Permanent free tier — wafer-scale speed, token-per-day cap.",
    limits: "Free tier: ~1M tokens/day class cap, per-model RPM limits (verify in console).",
    docsUrl: "https://cloud.cerebras.ai",
  },
  {
    key: "ollama",
    name: "Ollama (local)",
    protocol: "openai",
    baseUrl: "http://localhost:11434/v1",
    model: "llama3.1",
    tier: "FREE_SELFHOST",
    freeNotes:
      "Runs on your own machine. Free forever, but the server must be reachable from this deployment.",
    limits: "No cloud limits — bounded by your hardware. Usually INACTIVE on serverless deploys.",
    docsUrl: "https://ollama.com",
  },
  {
    key: "lmstudio",
    name: "LM Studio (local)",
    protocol: "openai",
    baseUrl: "http://localhost:1234/v1",
    model: "",
    tier: "FREE_SELFHOST",
    freeNotes:
      "Local OpenAI-compatible server of LM Studio; load any model you have downloaded.",
    limits: "No cloud limits — bounded by your hardware. Usually INACTIVE on serverless deploys.",
    docsUrl: "https://lmstudio.ai",
  },
  {
    key: "mistral",
    name: "Mistral AI",
    protocol: "openai",
    baseUrl: "https://api.mistral.ai/v1",
    model: "mistral-small-latest",
    tier: "CONDITIONAL",
    freeNotes:
      "Free 'experiment' tier exists ONLY if you enable the free API plan on your Mistral account. Ships disabled until admin confirms.",
    limits: "Free plan (if enabled): 1 req/sec, 500k tokens/min bucket — verify current terms on console.mistral.ai.",
    docsUrl: "https://console.mistral.ai/api-keys",
  },
  {
    key: "huggingface",
    name: "Hugging Face",
    protocol: "openai",
    baseUrl: "https://router.huggingface.co/v1",
    model: "meta-llama/Llama-3.1-8B-Instruct",
    tier: "CONDITIONAL",
    freeNotes:
      "Inference Providers include small monthly free credits. Ships disabled until admin confirms the account has free inference access.",
    limits: "Free monthly inference credits, then pay-as-you-go. Router model ids change often.",
    docsUrl: "https://huggingface.co/settings/tokens",
  },
  {
    key: "nvidia-nim",
    name: "NVIDIA NIM",
    protocol: "openai",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    model: "meta/llama-3.1-8b-instruct",
    tier: "TRIAL",
    freeNotes:
      "SIGN-UP CREDITS ONLY (~1,000 credits) — NOT permanent free access. Requires explicit admin approval before use.",
    limits: "Trial credits expire; afterwards paid. Gated by paid-approval.",
    docsUrl: "https://build.nvidia.com",
  },
  {
    key: "fireworks",
    name: "Fireworks AI",
    protocol: "openai",
    baseUrl: "https://api.fireworks.ai/inference/v1",
    model: "accounts/fireworks/models/llama-v3p1-8b-instruct",
    tier: "TRIAL",
    freeNotes:
      "TRIAL CREDITS ONLY — NOT permanent free access. Requires explicit admin approval before use.",
    limits: "$1 trial credit class; afterwards paid. Gated by paid-approval.",
    docsUrl: "https://fireworks.ai/account/api-keys",
  },
];

export const PROVIDER_KEYS = PROVIDER_SPECS.map((p) => p.key);

export function specFor(key: string): ProviderSpec | undefined {
  return PROVIDER_SPECS.find((p) => p.key === key);
}

export function freePermanent(spec: ProviderSpec): boolean {
  return spec.tier === "FREE_LIMITED" || spec.tier === "FREE_SELFHOST";
}
