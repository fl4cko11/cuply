export type BillingCreditAccount = {
  user_id: string;
  credits_available: number;
  credits_used_current_period: number;
  credits_granted_current_period: number;
  hard_limit_exceeded: boolean;
};

type BillingHistoryItem = {
  credits_charged: number;
  created_at: string;
};

type BillingHistoryResponse = {
  items?: BillingHistoryItem[];
};

type BillingState = {
  billingLoading: boolean;
  billingError: string | null;
  billingBalance: BillingCreditAccount | null;
  billingLastRequestCredits: number | null;
  billingLastRequestAt: string | null;
};

const DEFAULT_USAGE_API_BASE = "https://api-usage.lumeris.online";

function resolveUsageApiBaseUrl(): string {
  const runtime = globalThis as typeof globalThis & {
    __LUMERIS_USAGE_API_BASE__?: string;
    LUMERIS_USAGE_API_BASE?: string;
    window?: { LUMERIS_USAGE_API_BASE?: string };
  };
  const candidates = [
    runtime.window?.LUMERIS_USAGE_API_BASE,
    runtime.LUMERIS_USAGE_API_BASE,
    runtime.__LUMERIS_USAGE_API_BASE__,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim().replace(/\/+$/, "");
    }
  }
  return DEFAULT_USAGE_API_BASE;
}

async function requestUsageApi<T>(path: string): Promise<T> {
  const response = await fetch(`${resolveUsageApiBaseUrl()}${path}`, {
    method: "GET",
    credentials: "include",
    headers: {
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    let detail = `${response.status} ${response.statusText}`.trim();
    try {
      const payload = (await response.json()) as { detail?: unknown };
      if (typeof payload?.detail === "string" && payload.detail.trim()) {
        detail = payload.detail.trim();
      }
    } catch {
      // Ignore non-JSON errors and keep the HTTP status text.
    }
    throw new Error(detail);
  }

  return (await response.json()) as T;
}

export async function loadBillingStatus(
  state: BillingState,
  opts?: { background?: boolean },
): Promise<void> {
  if (!opts?.background) {
    state.billingLoading = true;
  }
  state.billingError = null;

  try {
    const [balanceResult, historyResult] = await Promise.allSettled([
      requestUsageApi<BillingCreditAccount>("/usage/balance"),
      requestUsageApi<BillingHistoryResponse>("/usage/history?limit=1"),
    ]);

    if (balanceResult.status === "fulfilled") {
      state.billingBalance = balanceResult.value;
    } else {
      state.billingBalance = null;
    }

    if (historyResult.status === "fulfilled") {
      const lastEntry = Array.isArray(historyResult.value.items)
        ? historyResult.value.items[0] ?? null
        : null;
      state.billingLastRequestCredits =
        lastEntry && Number.isFinite(lastEntry.credits_charged) ? lastEntry.credits_charged : null;
      state.billingLastRequestAt = lastEntry?.created_at ?? null;
    } else {
      state.billingLastRequestCredits = null;
      state.billingLastRequestAt = null;
    }

    if (balanceResult.status === "rejected" && historyResult.status === "rejected") {
      throw balanceResult.reason instanceof Error
        ? balanceResult.reason
        : historyResult.reason instanceof Error
          ? historyResult.reason
          : new Error(String(balanceResult.reason ?? historyResult.reason ?? "Billing request failed"));
    }

    if (balanceResult.status === "rejected") {
      state.billingError =
        balanceResult.reason instanceof Error
          ? balanceResult.reason.message
          : String(balanceResult.reason);
    } else if (historyResult.status === "rejected") {
      state.billingError =
        historyResult.reason instanceof Error
          ? historyResult.reason.message
          : String(historyResult.reason);
    }
  } catch (err) {
    state.billingError = err instanceof Error ? err.message : String(err);
  } finally {
    state.billingLoading = false;
  }
}
