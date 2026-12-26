/** Shared AI gateway types. */

export type ChatMsg = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type UsageStat = {
  prompt: number;
  completion: number;
  total: number;
  /** true when the provider did not report usage and we estimated ~4 chars/token */
  estimate: boolean;
};

export type GatewayErrorType =
  | "RATE_LIMIT"
  | "AUTH"
  | "SERVER"
  | "TIMEOUT"
  | "NETWORK"
  | "BAD_REQUEST"
  | "CONFIG"
  | "NO_KEY"
  | "PAID_BLOCKED";

/** One provider attempt (adapter-level result). */
export type CallResult =
  | {
      ok: true;
      providerKey: string;
      model: string;
      latencyMs: number;
      text: string;
      usage: UsageStat;
      json?: unknown;
      httpStatus?: number;
    }
  | {
      ok: false;
      providerKey: string;
      model: string;
      latencyMs: number;
      errorType: GatewayErrorType;
      message: string;
      httpStatus?: number;
    };

/** Final gateway outcome after the full failover chain. */
export type GatewayResult = {
  ok: boolean;
  providerKey?: string;
  model?: string;
  text?: string;
  usage?: UsageStat;
  latencyMs?: number;
  attempts: {
    providerKey: string;
    model: string;
    ok: boolean;
    errorType?: GatewayErrorType;
    message?: string;
    latencyMs: number;
  }[];
  error?: string;
};

export type GatewayFeature =
  | "test"
  | "listing-ai"
  | "fundamental-ai"
  | "validate"
  | "chat";
