import { logInfo, logWarn } from "../logger.js";

type AgentUsage = {
  input?: number;
  output?: number;
  cacheRead?: number;
  cacheWrite?: number;
  total?: number;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
  cached_tokens?: number;
};

type AgentMeta = {
  sessionId?: string;
  provider?: string;
  model?: string;
  usage?: AgentUsage;
};

type BillingPayload = {
  user_id: string;
  subscription_id?: string;
  request_id: string;
  run_id?: string;
  session_id?: string;
  session_key?: string;
  openclaw_container_id?: string;
  openclaw_server_id?: string;
  agent_id?: string;
  provider?: string;
  model?: string;
  input_tokens?: number;
  output_tokens?: number;
  cache_read_tokens?: number;
  cache_write_tokens?: number;
  total_tokens: number;
  credits_charged: number;
  usage_source: "api_response";
  billing_status: "charged";
  metadata: Record<string, unknown>;
};

type ReportUsageParams = {
  result: unknown;
  requestId: string;
  runId?: string;
  sessionKey?: string;
  agentId?: string;
  fallbackModel?: string;
};

type UsageBillingConfig = {
  enabled: boolean;
  apiBaseUrl?: string;
  internalToken?: string;
  userId?: string;
  subscriptionId?: string;
  containerId?: string;
  serverId?: string;
  tokensPerCredit: number;
  timeoutMs: number;
};

type CreditBalanceResponse = {
  credits_available?: number;
  credits_used_current_period?: number;
  credits_granted_current_period?: number;
  hard_limit_exceeded?: boolean;
};

type CreditHistoryItemResponse = {
  credits_charged?: number;
  created_at?: string;
};

type CreditHistoryResponse = {
  items?: CreditHistoryItemResponse[];
};

export type UsageBillingSnapshot = {
  credits_available: number | null;
  credits_used_current_period: number | null;
  credits_granted_current_period: number | null;
  credits_used_today: number | null;
  hard_limit_exceeded: boolean;
  last_request_credits: number | null;
  last_request_at: string | null;
};

type BalanceCacheEntry = {
  expiresAt: number;
  allowed: boolean;
  creditsAvailable: number;
  hardLimitExceeded: boolean;
};

type BalanceCheckParams = {
  requestId?: string;
  sessionKey?: string;
  source?: string;
};

const USAGE_CREDITS_EXHAUSTED_ERROR_MESSAGE = "insufficient credits";
const BALANCE_CACHE_TTL_MS = 3000;

let balanceCache: BalanceCacheEntry | null = null;
let balanceCheckInFlight: Promise<void> | null = null;

export class UsageCreditsExhaustedError extends Error {
  readonly creditsAvailable: number;
  readonly hardLimitExceeded: boolean;

  constructor(params: { creditsAvailable: number; hardLimitExceeded: boolean }) {
    super(USAGE_CREDITS_EXHAUSTED_ERROR_MESSAGE);
    this.name = "UsageCreditsExhaustedError";
    this.creditsAvailable = params.creditsAvailable;
    this.hardLimitExceeded = params.hardLimitExceeded;
  }
}

export function isUsageCreditsExhaustedError(
  value: unknown,
): value is UsageCreditsExhaustedError {
  return value instanceof UsageCreditsExhaustedError;
}

function resolveConfig(): UsageBillingConfig {
  const apiBaseUrl = process.env.OPENCLAW_USAGE_API_BASE_URL?.trim();
  const internalToken = process.env.OPENCLAW_USAGE_API_TOKEN?.trim();
  const userId = process.env.OPENCLAW_USAGE_BILLING_USER_ID?.trim();
  const subscriptionId = process.env.OPENCLAW_USAGE_SUBSCRIPTION_ID?.trim();
  const containerId = process.env.OPENCLAW_USAGE_CONTAINER_ID?.trim();
  const serverId = process.env.OPENCLAW_USAGE_SERVER_ID?.trim();
  const tokensPerCreditRaw = Number(process.env.OPENCLAW_USAGE_TOKENS_PER_CREDIT ?? "1000");
  const timeoutMsRaw = Number(process.env.OPENCLAW_USAGE_TIMEOUT_MS ?? "1500");
  const tokensPerCredit =
    Number.isFinite(tokensPerCreditRaw) && tokensPerCreditRaw > 0 ? tokensPerCreditRaw : 1000;
  const timeoutMs =
    Number.isFinite(timeoutMsRaw) && timeoutMsRaw > 0 ? Math.floor(timeoutMsRaw) : 1500;

  return {
    enabled: Boolean(apiBaseUrl && internalToken && userId),
    apiBaseUrl: apiBaseUrl || undefined,
    internalToken: internalToken || undefined,
    userId: userId || undefined,
    subscriptionId: subscriptionId || undefined,
    containerId: containerId || undefined,
    serverId: serverId || undefined,
    tokensPerCredit,
    timeoutMs,
  };
}

function resolveAgentMeta(result: unknown): AgentMeta | undefined {
  const meta = (result as { meta?: { agentMeta?: AgentMeta } } | null)?.meta;
  return meta && typeof meta === "object" ? meta.agentMeta : undefined;
}

function toFiniteUsageNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function normalizeUsageCandidate(raw: unknown): AgentUsage | undefined {
  if (!raw || typeof raw !== "object") {
    return undefined;
  }

  const usage = raw as AgentUsage;
  const input = toFiniteUsageNumber(usage.input ?? usage.inputTokens);
  const output = toFiniteUsageNumber(usage.output ?? usage.outputTokens);
  const cacheRead = toFiniteUsageNumber(
    usage.cacheRead ?? usage.cache_read_input_tokens ?? usage.cached_tokens,
  );
  const cacheWrite = toFiniteUsageNumber(usage.cacheWrite ?? usage.cache_creation_input_tokens);
  const total = toFiniteUsageNumber(usage.total ?? usage.totalTokens);

  if (
    input === undefined &&
    output === undefined &&
    cacheRead === undefined &&
    cacheWrite === undefined &&
    total === undefined
  ) {
    return undefined;
  }

  return {
    ...(input !== undefined ? { input } : {}),
    ...(output !== undefined ? { output } : {}),
    ...(cacheRead !== undefined ? { cacheRead } : {}),
    ...(cacheWrite !== undefined ? { cacheWrite } : {}),
    ...(total !== undefined ? { total } : {}),
  };
}

function findUsageInResult(result: unknown): AgentUsage | undefined {
  const queue: unknown[] = [result];
  const seen = new WeakSet<object>();

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || typeof current !== "object") {
      continue;
    }

    if (seen.has(current)) {
      continue;
    }
    seen.add(current);

    const record = current as Record<string, unknown>;
    const directUsage = normalizeUsageCandidate(record.usage ?? current);
    if (hasUsage(directUsage)) {
      return directUsage;
    }

    for (const value of Object.values(record)) {
      if (value && typeof value === "object") {
        queue.push(value);
      }
    }
  }

  return undefined;
}

function hasUsage(usage: AgentUsage | undefined): usage is AgentUsage {
  if (!usage) {
    return false;
  }
  return [usage.input, usage.output, usage.cacheRead, usage.cacheWrite, usage.total].some(
    (value) => typeof value === "number" && Number.isFinite(value) && value > 0,
  );
}

function computeTotalTokens(usage: AgentUsage): number {
  if (typeof usage.total === "number" && Number.isFinite(usage.total) && usage.total >= 0) {
    return Math.floor(usage.total);
  }
  return Math.max(
    0,
    Math.floor(
      (usage.input ?? 0) +
        (usage.output ?? 0) +
        (usage.cacheRead ?? 0) +
        (usage.cacheWrite ?? 0),
    ),
  );
}

function computeCreditsCharged(totalTokens: number, tokensPerCredit: number): number {
  if (totalTokens <= 0) {
    return 0;
  }
  return Math.ceil(totalTokens / tokensPerCredit);
}

function normalizeFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

async function requestInternalUsageJson(
  path: string,
  config: UsageBillingConfig,
): Promise<unknown> {
  if (!config.apiBaseUrl || !config.internalToken) {
    throw new Error("usage billing is not configured");
  }
  const timeoutSignal =
    typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(config.timeoutMs)
      : undefined;
  const response = await fetch(`${config.apiBaseUrl.replace(/\/+$/, "")}${path}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${config.internalToken}`,
      Accept: "application/json",
    },
    signal: timeoutSignal,
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `api_usage returned ${response.status}${detail ? ` body=${detail}` : ""}`,
    );
  }
  return await response.json();
}

export async function loadUsageBillingSnapshot(): Promise<UsageBillingSnapshot | null> {
  const config = resolveConfig();
  if (!config.enabled || !config.apiBaseUrl || !config.internalToken || !config.userId) {
    return null;
  }

  const userId = encodeURIComponent(config.userId);
  const [balanceResult, historyResult] = await Promise.allSettled([
    requestInternalUsageJson(`/internal/usage/user/${userId}/balance`, config),
    requestInternalUsageJson(`/internal/usage/user/${userId}/history?limit=200`, config),
  ]);

  if (balanceResult.status === "rejected" && historyResult.status === "rejected") {
    logWarn(
      `usage-billing: ui snapshot failed for user_id=${config.userId}: balance=${String(balanceResult.reason)} history=${String(historyResult.reason)}`,
    );
    return null;
  }

  const balance =
    balanceResult.status === "fulfilled" && balanceResult.value && typeof balanceResult.value === "object"
      ? (balanceResult.value as CreditBalanceResponse)
      : null;
  const history =
    historyResult.status === "fulfilled" && historyResult.value && typeof historyResult.value === "object"
      ? (historyResult.value as CreditHistoryResponse)
      : null;
  const historyItems = Array.isArray(history?.items) ? history.items : [];
  const lastEntry = historyItems[0] ?? null;
  const todayDate = new Date().toISOString().slice(0, 10);
  const creditsUsedToday = historyItems.reduce((sum, item) => {
    if (
      typeof item?.created_at === "string" &&
      item.created_at.slice(0, 10) === todayDate &&
      normalizeFiniteNumber(item.credits_charged) !== null
    ) {
      return sum + (normalizeFiniteNumber(item.credits_charged) ?? 0);
    }
    return sum;
  }, 0);

  return {
    credits_available: normalizeFiniteNumber(balance?.credits_available),
    credits_used_current_period: normalizeFiniteNumber(balance?.credits_used_current_period),
    credits_granted_current_period: normalizeFiniteNumber(balance?.credits_granted_current_period),
    credits_used_today: creditsUsedToday,
    hard_limit_exceeded: balance?.hard_limit_exceeded === true,
    last_request_credits: normalizeFiniteNumber(lastEntry?.credits_charged),
    last_request_at: typeof lastEntry?.created_at === "string" ? lastEntry.created_at : null,
  };
}

function buildPayload(params: ReportUsageParams, config: UsageBillingConfig): BillingPayload | null {
  const agentMeta = resolveAgentMeta(params.result);
  const normalizedMetaUsage = normalizeUsageCandidate(agentMeta?.usage);
  const fallbackUsage = normalizedMetaUsage ? undefined : findUsageInResult(params.result);
  const usage = normalizedMetaUsage ?? fallbackUsage;
  if (!config.userId || !hasUsage(usage)) {
    const topLevelKeys =
      params.result && typeof params.result === "object"
        ? Object.keys(params.result as Record<string, unknown>).slice(0, 12)
        : [];
    logWarn(
      `usage-billing: skipped request_id=${params.requestId} enabled=${String(config.enabled)} user_id=${String(Boolean(config.userId))} meta_usage=${String(Boolean(normalizedMetaUsage))} fallback_usage=${String(Boolean(fallbackUsage))} top_level_keys=${topLevelKeys.join(",")}`,
    );
    return null;
  }

  const totalTokens = computeTotalTokens(usage);
  return {
    user_id: config.userId,
    ...(config.subscriptionId ? { subscription_id: config.subscriptionId } : {}),
    request_id: params.requestId,
    ...(params.runId ? { run_id: params.runId } : {}),
    ...(agentMeta?.sessionId ? { session_id: agentMeta.sessionId } : {}),
    ...(params.sessionKey ? { session_key: params.sessionKey } : {}),
    ...(config.containerId ? { openclaw_container_id: config.containerId } : {}),
    ...(config.serverId ? { openclaw_server_id: config.serverId } : {}),
    ...(params.agentId ? { agent_id: params.agentId } : {}),
    ...(agentMeta?.provider ? { provider: agentMeta.provider } : {}),
    ...(agentMeta?.model || params.fallbackModel
      ? { model: agentMeta?.model ?? params.fallbackModel }
      : {}),
    ...(typeof usage.input === "number" ? { input_tokens: Math.max(0, Math.floor(usage.input)) } : {}),
    ...(typeof usage.output === "number"
      ? { output_tokens: Math.max(0, Math.floor(usage.output)) }
      : {}),
    ...(typeof usage.cacheRead === "number"
      ? { cache_read_tokens: Math.max(0, Math.floor(usage.cacheRead)) }
      : {}),
    ...(typeof usage.cacheWrite === "number"
      ? { cache_write_tokens: Math.max(0, Math.floor(usage.cacheWrite)) }
      : {}),
    total_tokens: totalTokens,
    credits_charged: computeCreditsCharged(totalTokens, config.tokensPerCredit),
    usage_source: "api_response",
    billing_status: "charged",
    metadata: {
      source: "openclaw-gateway",
      tokens_per_credit: config.tokensPerCredit,
    },
  };
}

export async function reportUsageCharge(params: ReportUsageParams): Promise<void> {
  const config = resolveConfig();
  if (!config.enabled || !config.apiBaseUrl || !config.internalToken) {
    logWarn(
      `usage-billing: disabled request_id=${params.requestId} enabled=${String(config.enabled)} api_base=${String(Boolean(config.apiBaseUrl))} token=${String(Boolean(config.internalToken))} user_id=${String(Boolean(config.userId))}`,
    );
    return;
  }

  const payload = buildPayload(params, config);
  if (!payload) {
    return;
  }

  const timeoutSignal =
    typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(config.timeoutMs)
      : undefined;

  try {
    const response = await fetch(`${config.apiBaseUrl.replace(/\/+$/, "")}/internal/usage/charge`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.internalToken}`,
      },
      body: JSON.stringify(payload),
      signal: timeoutSignal,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      logWarn(
        `usage-billing: api_usage returned ${response.status} for request_id=${payload.request_id}${detail ? ` body=${detail}` : ""}`,
      );
      return;
    }

    clearBalanceCache();

    logInfo(
      `usage-billing: charged request_id=${payload.request_id} user_id=${payload.user_id} provider=${payload.provider ?? "unknown"} model=${payload.model ?? "unknown"} total_tokens=${payload.total_tokens} credits_charged=${payload.credits_charged}`,
    );
  } catch (err) {
    logWarn(`usage-billing: charge request failed for request_id=${payload.request_id}: ${String(err)}`);
  }
}

function resolveCachedBalanceError(): UsageCreditsExhaustedError | null {
  if (!balanceCache || balanceCache.allowed) {
    return null;
  }
  return new UsageCreditsExhaustedError({
    creditsAvailable: balanceCache.creditsAvailable,
    hardLimitExceeded: balanceCache.hardLimitExceeded,
  });
}

function cacheBalance(params: {
  allowed: boolean;
  creditsAvailable: number;
  hardLimitExceeded: boolean;
}) {
  balanceCache = {
    expiresAt: Date.now() + BALANCE_CACHE_TTL_MS,
    allowed: params.allowed,
    creditsAvailable: params.creditsAvailable,
    hardLimitExceeded: params.hardLimitExceeded,
  };
}

function clearBalanceCache() {
  balanceCache = null;
}

export async function assertUsageCreditsAvailable(
  params: BalanceCheckParams = {},
): Promise<void> {
  const config = resolveConfig();
  if (!config.enabled || !config.apiBaseUrl || !config.internalToken || !config.userId) {
    return;
  }

  if (balanceCache && balanceCache.expiresAt > Date.now()) {
    const cachedError = resolveCachedBalanceError();
    if (cachedError) {
      throw cachedError;
    }
    return;
  }

  if (!balanceCheckInFlight) {
    balanceCheckInFlight = (async () => {
      try {
        const timeoutSignal =
          typeof AbortSignal.timeout === "function"
            ? AbortSignal.timeout(config.timeoutMs)
            : undefined;
        const response = await fetch(
          `${config.apiBaseUrl.replace(/\/+$/, "")}/internal/usage/user/${encodeURIComponent(config.userId)}/balance`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${config.internalToken}`,
            },
            signal: timeoutSignal,
          },
        );

        if (!response.ok) {
          const detail = await response.text().catch(() => "");
          logWarn(
            `usage-billing: balance precheck returned ${response.status} for user_id=${config.userId}${detail ? ` body=${detail}` : ""}`,
          );
          cacheBalance({
            allowed: true,
            creditsAvailable: 0,
            hardLimitExceeded: false,
          });
          return;
        }

        const balance = (await response.json().catch(() => ({}))) as CreditBalanceResponse;
        const creditsAvailableRaw = balance.credits_available;
        const creditsAvailable =
          typeof creditsAvailableRaw === "number" && Number.isFinite(creditsAvailableRaw)
            ? Math.floor(creditsAvailableRaw)
            : 0;
        const hardLimitExceeded = balance.hard_limit_exceeded === true;
        const allowed = !hardLimitExceeded && creditsAvailable > 0;

        cacheBalance({
          allowed,
          creditsAvailable,
          hardLimitExceeded,
        });

        if (!allowed) {
          logInfo(
            `usage-billing: blocked request_id=${params.requestId ?? "unknown"} source=${params.source ?? "unknown"} session_key=${params.sessionKey ?? "unknown"} user_id=${config.userId} credits_available=${creditsAvailable} hard_limit_exceeded=${String(hardLimitExceeded)}`,
          );
          throw new UsageCreditsExhaustedError({
            creditsAvailable,
            hardLimitExceeded,
          });
        }
      } catch (err) {
        if (isUsageCreditsExhaustedError(err)) {
          throw err;
        }
        logWarn(
          `usage-billing: balance precheck failed for user_id=${config.userId}: ${String(err)}`,
        );
        cacheBalance({
          allowed: true,
          creditsAvailable: 0,
          hardLimitExceeded: false,
        });
      }
    })().finally(() => {
      balanceCheckInFlight = null;
    });
  }

  await balanceCheckInFlight;

  const cachedError = resolveCachedBalanceError();
  if (cachedError) {
    throw cachedError;
  }
}
