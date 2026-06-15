import {
  loadChannels,
  logoutChannel,
  logoutWhatsApp,
  startWhatsAppLogin,
  waitWhatsAppLogin,
  type ChannelsState,
} from "./controllers/channels.ts";
import {
  loadConfig,
  removeConfigFormValue,
  saveConfig,
  type ConfigState,
  updateConfigFormValue,
} from "./controllers/config.ts";
import { normalizeOptionalString } from "./string-coerce.ts";
import type { NostrProfile } from "./types.ts";
import { createNostrProfileFormState } from "./views/channels.nostr-profile-form.ts";

type NostrProfileFormState = ReturnType<typeof createNostrProfileFormState> | null;

type ChannelsActionHost = ChannelsState &
  ConfigState & {
    hello?: { auth?: { deviceToken?: string | null } | null } | null;
    password?: string;
    settings: { token?: string };
    nostrProfileFormState: NostrProfileFormState;
    nostrProfileAccountId: string | null;
  };

type HostedChannelId = "telegram" | "discord" | "slack" | "whatsapp";

function parseAllowList(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .map((entry) => (typeof entry === "string" || typeof entry === "number" ? String(entry) : ""))
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function normalizeTextField(raw: unknown): string {
  return typeof raw === "string" ? raw.trim() : "";
}

function parseOptionalIntField(raw: unknown): number | undefined {
  const normalized = normalizeTextField(raw);
  if (!normalized) {
    return undefined;
  }
  const parsed = Number.parseInt(normalized, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function getChannelDraft(
  host: ChannelsActionHost,
  channelId: HostedChannelId,
): Record<string, unknown> {
  const channels = (host.configForm as { channels?: Record<string, unknown> } | null)?.channels;
  const draft = channels?.[channelId];
  return draft && typeof draft === "object" && !Array.isArray(draft)
    ? (draft as Record<string, unknown>)
    : {};
}

function applyHostedChannelPreset(host: ChannelsActionHost, channelId: HostedChannelId) {
  const draft = getChannelDraft(host, channelId);
  const allowFrom = parseAllowList(draft.allowFrom);
  updateConfigFormValue(host as ConfigState, ["channels", channelId, "enabled"], true);
  updateConfigFormValue(host as ConfigState, ["channels", channelId, "allowFrom"], allowFrom);

  if (channelId === "telegram") {
    updateConfigFormValue(host as ConfigState, ["channels", channelId, "botToken"], normalizeTextField(draft.botToken));
    updateConfigFormValue(host as ConfigState, ["channels", channelId, "dmPolicy"], "allowlist");
    updateConfigFormValue(
      host as ConfigState,
      ["channels", channelId, "execApprovals", "enabled"],
      false,
    );
    return;
  }

  if (channelId === "discord") {
    updateConfigFormValue(host as ConfigState, ["channels", channelId, "token"], normalizeTextField(draft.token));
    updateConfigFormValue(host as ConfigState, ["channels", channelId, "dmPolicy"], "allowlist");
    return;
  }

  if (channelId === "slack") {
    updateConfigFormValue(host as ConfigState, ["channels", channelId, "mode"], "socket");
    updateConfigFormValue(host as ConfigState, ["channels", channelId, "botToken"], normalizeTextField(draft.botToken));
    updateConfigFormValue(host as ConfigState, ["channels", channelId, "appToken"], normalizeTextField(draft.appToken));
    updateConfigFormValue(
      host as ConfigState,
      ["channels", channelId, "signingSecret"],
      normalizeTextField(draft.signingSecret),
    );
    updateConfigFormValue(host as ConfigState, ["channels", channelId, "dmPolicy"], "allowlist");
    updateConfigFormValue(host as ConfigState, ["channels", channelId, "commands", "native"], "auto");
    return;
  }

  updateConfigFormValue(host as ConfigState, ["channels", channelId, "token"], normalizeTextField(draft.token));
  updateConfigFormValue(
    host as ConfigState,
    ["channels", channelId, "phoneNumberId"],
    parseOptionalIntField(draft.phoneNumberId),
  );
  updateConfigFormValue(
    host as ConfigState,
    ["channels", channelId, "businessAccountId"],
    parseOptionalIntField(draft.businessAccountId),
  );
  updateConfigFormValue(host as ConfigState, ["channels", channelId, "dmPolicy"], "allowlist");
}

export async function handleWhatsAppStart(host: ChannelsActionHost, force: boolean) {
  await startWhatsAppLogin(host as ChannelsState, force);
  await loadChannels(host as ChannelsState, true);
}

export async function handleWhatsAppWait(host: ChannelsActionHost) {
  await waitWhatsAppLogin(host as ChannelsState);
  await loadChannels(host as ChannelsState, true);
}

export async function handleWhatsAppLogout(host: ChannelsActionHost) {
  await logoutWhatsApp(host as ChannelsState);
  await loadChannels(host as ChannelsState, true);
}

export async function handleChannelConfigSave(
  host: ChannelsActionHost,
  channelId?: HostedChannelId,
) {
  if (channelId) {
    applyHostedChannelPreset(host, channelId);
  }
  await saveConfig(host as ConfigState);
  await loadConfig(host as ConfigState);
  await loadChannels(host as ChannelsState, true);
}

export async function handleChannelConfigReload(host: ChannelsActionHost) {
  await loadConfig(host as ConfigState);
  await loadChannels(host as ChannelsState, true);
}

export async function handleChannelDelete(
  host: ChannelsActionHost,
  channelId: HostedChannelId,
) {
  await logoutChannel(host as ChannelsState, channelId);
  removeConfigFormValue(host as ConfigState, ["channels", channelId]);
  await saveConfig(host as ConfigState);
  await loadConfig(host as ConfigState);
  await loadChannels(host as ChannelsState, true);
}

function parseValidationErrors(details: unknown): Record<string, string> {
  if (!Array.isArray(details)) {
    return {};
  }
  const errors: Record<string, string> = {};
  for (const entry of details) {
    if (typeof entry !== "string") {
      continue;
    }
    const [rawField, ...rest] = entry.split(":");
    if (!rawField || rest.length === 0) {
      continue;
    }
    const field = rawField.trim();
    const message = rest.join(":").trim();
    if (field && message) {
      errors[field] = message;
    }
  }
  return errors;
}

function resolveNostrAccountId(host: ChannelsActionHost): string {
  const accounts = host.channelsSnapshot?.channelAccounts?.nostr ?? [];
  return accounts[0]?.accountId ?? host.nostrProfileAccountId ?? "default";
}

function buildNostrProfileUrl(accountId: string, suffix = ""): string {
  return `/api/channels/nostr/${encodeURIComponent(accountId)}/profile${suffix}`;
}

function resolveGatewayHttpAuthHeader(host: ChannelsActionHost): string | null {
  const deviceToken = normalizeOptionalString(host.hello?.auth?.deviceToken);
  if (deviceToken) {
    return `Bearer ${deviceToken}`;
  }
  const token = normalizeOptionalString(host.settings.token);
  if (token) {
    return `Bearer ${token}`;
  }
  const password = normalizeOptionalString(host.password);
  if (password) {
    return `Bearer ${password}`;
  }
  return null;
}

function buildGatewayHttpHeaders(host: ChannelsActionHost): Record<string, string> {
  const authorization = resolveGatewayHttpAuthHeader(host);
  return authorization ? { Authorization: authorization } : {};
}

export function handleNostrProfileEdit(
  host: ChannelsActionHost,
  accountId: string,
  profile: NostrProfile | null,
) {
  host.nostrProfileAccountId = accountId;
  host.nostrProfileFormState = createNostrProfileFormState(profile ?? undefined);
}

export function handleNostrProfileCancel(host: ChannelsActionHost) {
  host.nostrProfileFormState = null;
  host.nostrProfileAccountId = null;
}

export function handleNostrProfileFieldChange(
  host: ChannelsActionHost,
  field: keyof NostrProfile,
  value: string,
) {
  const state = host.nostrProfileFormState;
  if (!state) {
    return;
  }
  host.nostrProfileFormState = {
    ...state,
    values: {
      ...state.values,
      [field]: value,
    },
    fieldErrors: {
      ...state.fieldErrors,
      [field]: "",
    },
  };
}

export function handleNostrProfileToggleAdvanced(host: ChannelsActionHost) {
  const state = host.nostrProfileFormState;
  if (!state) {
    return;
  }
  host.nostrProfileFormState = {
    ...state,
    showAdvanced: !state.showAdvanced,
  };
}

export async function handleNostrProfileSave(host: ChannelsActionHost) {
  const state = host.nostrProfileFormState;
  if (!state || state.saving) {
    return;
  }
  const accountId = resolveNostrAccountId(host);

  host.nostrProfileFormState = {
    ...state,
    saving: true,
    error: null,
    success: null,
    fieldErrors: {},
  };

  try {
    const response = await fetch(buildNostrProfileUrl(accountId), {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...buildGatewayHttpHeaders(host),
      },
      body: JSON.stringify(state.values),
    });
    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      details?: unknown;
      persisted?: boolean;
    } | null;

    if (!response.ok || data?.ok === false || !data) {
      const errorMessage = data?.error ?? `Profile update failed (${response.status})`;
      host.nostrProfileFormState = {
        ...state,
        saving: false,
        error: errorMessage,
        success: null,
        fieldErrors: parseValidationErrors(data?.details),
      };
      return;
    }

    if (!data.persisted) {
      host.nostrProfileFormState = {
        ...state,
        saving: false,
        error: "Profile publish failed on all relays.",
        success: null,
      };
      return;
    }

    host.nostrProfileFormState = {
      ...state,
      saving: false,
      error: null,
      success: "Profile published to relays.",
      fieldErrors: {},
      original: { ...state.values },
    };
    await loadChannels(host as ChannelsState, true);
  } catch (err) {
    host.nostrProfileFormState = {
      ...state,
      saving: false,
      error: `Profile update failed: ${String(err)}`,
      success: null,
    };
  }
}

export async function handleNostrProfileImport(host: ChannelsActionHost) {
  const state = host.nostrProfileFormState;
  if (!state || state.importing) {
    return;
  }
  const accountId = resolveNostrAccountId(host);

  host.nostrProfileFormState = {
    ...state,
    importing: true,
    error: null,
    success: null,
  };

  try {
    const response = await fetch(buildNostrProfileUrl(accountId, "/import"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...buildGatewayHttpHeaders(host),
      },
      body: JSON.stringify({ autoMerge: true }),
    });
    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      imported?: NostrProfile;
      merged?: NostrProfile;
      saved?: boolean;
    } | null;

    if (!response.ok || data?.ok === false || !data) {
      const errorMessage = data?.error ?? `Profile import failed (${response.status})`;
      host.nostrProfileFormState = {
        ...state,
        importing: false,
        error: errorMessage,
        success: null,
      };
      return;
    }

    const merged = data.merged ?? data.imported ?? null;
    const nextValues = merged ? { ...state.values, ...merged } : state.values;
    const showAdvanced = Boolean(
      nextValues.banner || nextValues.website || nextValues.nip05 || nextValues.lud16,
    );

    host.nostrProfileFormState = {
      ...state,
      importing: false,
      values: nextValues,
      error: null,
      success: data.saved
        ? "Profile imported from relays. Review and publish."
        : "Profile imported. Review and publish.",
      showAdvanced,
    };

    if (data.saved) {
      await loadChannels(host, true);
    }
  } catch (err) {
    host.nostrProfileFormState = {
      ...state,
      importing: false,
      error: `Profile import failed: ${String(err)}`,
      success: null,
    };
  }
}
