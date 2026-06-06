export type BillingCreditAccount = {
  user_id: string;
  credits_available: number;
  credits_used_current_period: number;
  credits_granted_current_period: number;
  hard_limit_exceeded: boolean;
};

type BillingState = {
  connected?: boolean;
  client?: {
    request<T>(method: string, params: Record<string, unknown>): Promise<T>;
  } | null;
  billingLoading: boolean;
  billingError: string | null;
  billingBalance: BillingCreditAccount | null;
  billingCreditsUsedToday: number | null;
  billingLastRequestCredits: number | null;
  billingLastRequestAt: string | null;
};

type GatewayBillingSnapshot = {
  credits_available?: unknown;
  credits_used_current_period?: unknown;
  credits_granted_current_period?: unknown;
  credits_used_today?: unknown;
  hard_limit_exceeded?: unknown;
  last_request_credits?: unknown;
  last_request_at?: unknown;
};

const EMPTY_BILLING_RETRY_DELAY_MS = 500;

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

function applyBillingSnapshot(state: BillingState, snapshot: GatewayBillingSnapshot) {
  const creditsAvailable = normalizeFiniteNumber(snapshot.credits_available);
  const creditsUsedCurrentPeriod = normalizeFiniteNumber(snapshot.credits_used_current_period);
  const creditsGrantedCurrentPeriod = normalizeFiniteNumber(snapshot.credits_granted_current_period);
  state.billingCreditsUsedToday = normalizeFiniteNumber(snapshot.credits_used_today);
  state.billingBalance =
    creditsAvailable === null &&
    creditsUsedCurrentPeriod === null &&
    creditsGrantedCurrentPeriod === null &&
    snapshot.hard_limit_exceeded !== true
      ? null
      : {
          user_id: "",
          credits_available: creditsAvailable ?? 0,
          credits_used_current_period: creditsUsedCurrentPeriod ?? 0,
          credits_granted_current_period: creditsGrantedCurrentPeriod ?? 0,
          hard_limit_exceeded: snapshot.hard_limit_exceeded === true,
        };
  state.billingLastRequestCredits = normalizeFiniteNumber(snapshot.last_request_credits);
  state.billingLastRequestAt =
    typeof snapshot.last_request_at === "string" ? snapshot.last_request_at : null;
}

function hasGatewayBillingData(snapshot: GatewayBillingSnapshot | null): boolean {
  if (!snapshot) {
    return false;
  }
  return (
    normalizeFiniteNumber(snapshot.credits_available) !== null ||
    normalizeFiniteNumber(snapshot.credits_used_current_period) !== null ||
    normalizeFiniteNumber(snapshot.credits_granted_current_period) !== null ||
    normalizeFiniteNumber(snapshot.credits_used_today) !== null ||
    normalizeFiniteNumber(snapshot.last_request_credits) !== null ||
    typeof snapshot.last_request_at === "string" ||
    snapshot.hard_limit_exceeded === true
  );
}

async function requestGatewayBilling(state: BillingState): Promise<GatewayBillingSnapshot | null> {
  if (!state.connected || !state.client) {
    throw new Error("Gateway is not connected");
  }
  return await state.client.request<GatewayBillingSnapshot>("usage.billing", {});
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export async function loadBillingStatus(
  state: BillingState,
  opts?: { background?: boolean; retryOnEmpty?: boolean },
): Promise<void> {
  if (!opts?.background) {
    state.billingLoading = true;
  }
  state.billingError = null;

  try {
    let gatewaySnapshot = await requestGatewayBilling(state);
    if (!hasGatewayBillingData(gatewaySnapshot) && opts?.retryOnEmpty !== false) {
      await sleep(EMPTY_BILLING_RETRY_DELAY_MS);
      gatewaySnapshot = await requestGatewayBilling(state);
    }
    if (!hasGatewayBillingData(gatewaySnapshot)) {
      state.billingBalance = null;
      state.billingCreditsUsedToday = null;
      state.billingLastRequestCredits = null;
      state.billingLastRequestAt = null;
      state.billingError = "Gateway did not return billing data";
      return;
    }
    applyBillingSnapshot(state, gatewaySnapshot);
  } catch (err) {
    state.billingBalance = null;
    state.billingCreditsUsedToday = null;
    state.billingLastRequestCredits = null;
    state.billingLastRequestAt = null;
    state.billingError = err instanceof Error ? err.message : String(err);
  } finally {
    state.billingLoading = false;
  }
}
