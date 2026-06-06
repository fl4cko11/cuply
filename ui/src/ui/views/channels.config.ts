import { html } from "lit";
import { t } from "../../i18n/index.ts";
import type { ConfigUiHints } from "../types.ts";
import { formatChannelExtraValue, resolveChannelConfigValue } from "./channel-config-extras.ts";
import type { ChannelsProps } from "./channels.types.ts";
import { analyzeConfigSchema, renderNode, schemaType, type JsonSchema } from "./config-form.ts";

type GuidedChannelField =
  | { type: "text" | "password"; key: string; label: string; placeholder?: string; help?: string }
  | {
      type: "textarea";
      key: string;
      label: string;
      placeholder?: string;
      help?: string;
      rows?: number;
    }
  | {
      type: "select";
      key: string;
      label: string;
      help?: string;
      options: Array<{ value: string; label: string }>;
    };

type GuidedChannelSetup = {
  title: string;
  docsUrl: string;
  summary: string;
  prerequisites?: string[];
  steps: string[];
  fields: GuidedChannelField[];
};

type ChannelConfigFormProps = {
  channelId: string;
  configValue: Record<string, unknown> | null;
  schema: unknown;
  uiHints: ConfigUiHints;
  disabled: boolean;
  onPatch: (path: Array<string | number>, value: unknown) => void;
};

function resolveSchemaNode(
  schema: JsonSchema | null,
  path: Array<string | number>,
): JsonSchema | null {
  let current = schema;
  for (const key of path) {
    if (!current) {
      return null;
    }
    const type = schemaType(current);
    if (type === "object") {
      const properties = current.properties ?? {};
      if (typeof key === "string" && properties[key]) {
        current = properties[key];
        continue;
      }
      const additional = current.additionalProperties;
      if (typeof key === "string" && additional && typeof additional === "object") {
        current = additional;
        continue;
      }
      const patternEntries = Object.values(current.patternProperties ?? {}).filter(
        (entry): entry is JsonSchema => Boolean(entry && typeof entry === "object"),
      );
      if (typeof key === "string" && patternEntries.length > 0) {
        current = patternEntries[0] ?? null;
        continue;
      }
      return null;
    }
    if (type === "array") {
      if (typeof key !== "number") {
        return null;
      }
      const items = Array.isArray(current.items) ? current.items[0] : current.items;
      current = items ?? null;
      continue;
    }
    return null;
  }
  return current;
}

function resolveChannelValue(
  config: Record<string, unknown>,
  channelId: string,
): Record<string, unknown> {
  return resolveChannelConfigValue(config, channelId) ?? {};
}

const EXTRA_CHANNEL_FIELDS = ["groupPolicy", "streamMode", "dmPolicy"] as const;

function renderExtraChannelFields(value: Record<string, unknown>) {
  const entries = EXTRA_CHANNEL_FIELDS.flatMap((field) => {
    if (!(field in value)) {
      return [];
    }
    return [[field, value[field]]] as Array<[string, unknown]>;
  });
  if (entries.length === 0) {
    return null;
  }
  return html`
    <div class="status-list" style="margin-top: 12px;">
      ${entries.map(
        ([field, raw]) => html`
          <div>
            <span class="label">${field}</span>
            <span>${formatChannelExtraValue(raw)}</span>
          </div>
        `,
      )}
    </div>
  `;
}

export function renderChannelConfigForm(props: ChannelConfigFormProps) {
  const analysis = analyzeConfigSchema(props.schema);
  const normalized = analysis.schema;
  const node = normalized ? resolveSchemaNode(normalized, ["channels", props.channelId]) : null;
  if (!node) {
    return renderGuidedChannelSetup(props);
  }
  const configValue = props.configValue ?? {};
  const value = resolveChannelValue(configValue, props.channelId);
  return html`
    ${renderGuidedChannelSetup(props)}
    <div class="config-form">
      ${renderNode({
        schema: node,
        value,
        path: ["channels", props.channelId],
        hints: props.uiHints,
        unsupported: new Set(analysis.unsupportedPaths),
        disabled: props.disabled,
        showLabel: false,
        onPatch: props.onPatch,
      })}
    </div>
    ${renderExtraChannelFields(value)}
  `;
}

export function renderChannelConfigSection(params: { channelId: string; props: ChannelsProps }) {
  const { channelId, props } = params;
  const disabled = props.configSaving || props.configSchemaLoading;
  return html`
    <section class="channel-config-section">
      <div class="channel-config-section__head">
        <div class="channel-config-section__title">Settings</div>
        <div class="channel-config-section__sub">
          Connection details and advanced options for this channel.
        </div>
      </div>
      ${props.configSchemaLoading
        ? html` <div class="muted">Loading settings…</div> `
        : renderChannelConfigForm({
            channelId,
            configValue: props.configForm,
            schema: props.configSchema,
            uiHints: props.configUiHints,
            disabled,
            onPatch: props.onConfigPatch,
          })}
      <div class="row channel-config-section__actions">
        <button
          type="button"
          class="btn primary"
          ?disabled=${disabled || !props.configFormDirty}
          @click=${() => props.onConfigSave()}
        >
          ${props.configSaving ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          class="btn"
          ?disabled=${disabled}
          @click=${() => props.onConfigReload()}
        >
          ${t("common.reload")}
        </button>
      </div>
    </section>
  `;
}

function readGuidedValue(
  configValue: Record<string, unknown> | null,
  key: string,
  fallback = "",
): string {
  const raw = configValue?.[key];
  if (typeof raw === "string") {
    return raw;
  }
  if (typeof raw === "number" || typeof raw === "boolean") {
    return String(raw);
  }
  if (Array.isArray(raw)) {
    return raw
      .map((entry) => (typeof entry === "string" || typeof entry === "number" ? String(entry) : ""))
      .filter(Boolean)
      .join("\n");
  }
  return fallback;
}

function parseGuidedValue(field: GuidedChannelField, rawValue: string): unknown {
  if (field.type === "textarea" && /allowFrom/i.test(field.key)) {
    return rawValue
      .split(/\r?\n|,/)
      .map((value) => value.trim())
      .filter(Boolean);
  }
  return rawValue;
}

function renderGuidedField(
  field: GuidedChannelField,
  props: ChannelConfigFormProps,
  configValue: Record<string, unknown> | null,
) {
  const fieldPath = ["channels", props.channelId, field.key];
  const commonLabel = html`<span>${field.label}</span>`;
  if (field.type === "select") {
    return html`
      <label class="field channel-guide__field">
        ${commonLabel}
        <select
          .value=${readGuidedValue(configValue, field.key, field.options[0]?.value ?? "")}
          ?disabled=${props.disabled}
          @change=${(event: Event) =>
            props.onPatch(fieldPath, (event.target as HTMLSelectElement).value)}
        >
          ${field.options.map(
            (option) => html`<option value=${option.value}>${option.label}</option>`,
          )}
        </select>
        ${field.help ? html`<div class="cron-help">${field.help}</div>` : null}
      </label>
    `;
  }
  if (field.type === "textarea") {
    return html`
      <label class="field channel-guide__field channel-guide__field--full">
        ${commonLabel}
        <textarea
          rows=${field.rows ?? 3}
          placeholder=${field.placeholder ?? ""}
          .value=${readGuidedValue(configValue, field.key)}
          ?disabled=${props.disabled}
          @input=${(event: Event) =>
            props.onPatch(
              fieldPath,
              parseGuidedValue(field, (event.target as HTMLTextAreaElement).value),
            )}
        ></textarea>
        ${field.help ? html`<div class="cron-help">${field.help}</div>` : null}
      </label>
    `;
  }
  return html`
    <label class="field channel-guide__field">
      ${commonLabel}
      <input
        type=${field.type}
        placeholder=${field.placeholder ?? ""}
        .value=${readGuidedValue(configValue, field.key)}
        ?disabled=${props.disabled}
        @input=${(event: Event) =>
          props.onPatch(
            fieldPath,
            parseGuidedValue(field, (event.target as HTMLInputElement).value),
          )}
      />
      ${field.help ? html`<div class="cron-help">${field.help}</div>` : null}
    </label>
  `;
}

function getGuidedChannelSetup(channelId: string): GuidedChannelSetup | null {
  switch (channelId) {
    case "discord":
      return {
        title: "Discord quick setup",
        docsUrl: "https://docs.openclaw.ai/channels/discord",
        summary:
          "Create a Discord bot, enable Message Content Intent, invite it to your server, then paste the bot token here.",
        steps: [
          "Open the Discord Developer Portal and create a new application with a bot.",
          "Enable Message Content Intent. Server Members Intent is recommended.",
          "Generate an invite URL with bot + applications.commands and add the bot to your server.",
          "Copy the bot token and paste it below. Then save, start the gateway, and DM the bot to pair.",
        ],
        fields: [
          {
            type: "password",
            key: "token",
            label: "Bot token",
            placeholder: "Paste your Discord bot token",
            help: "This is the secret token from the Bot page in the Discord Developer Portal.",
          },
          {
            type: "text",
            key: "applicationId",
            label: "Application ID (optional)",
            placeholder: "123456789012345678",
            help: "Useful if the host cannot resolve app metadata during startup.",
          },
        ],
      };
    case "telegram":
      return {
        title: "Telegram quick setup",
        docsUrl: "https://docs.openclaw.ai/channels/telegram",
        summary:
          "Create a bot with @BotFather, paste the bot token here, save, then message the bot in Telegram.",
        steps: [
          "Open Telegram and chat with @BotFather.",
          "Run /newbot, follow the prompts, and copy the bot token.",
          "Paste the token below and save.",
          "Start the gateway and send your bot a message to trigger pairing.",
        ],
        fields: [
          {
            type: "password",
            key: "botToken",
            label: "Bot token",
            placeholder: "123456789:ABCDEF...",
            help: "Telegram bot token from BotFather.",
          },
          {
            type: "select",
            key: "dmPolicy",
            label: "DM access policy",
            options: [
              { value: "pairing", label: "Pairing (recommended)" },
              { value: "allowlist", label: "Allowlist" },
              { value: "open", label: "Open" },
              { value: "disabled", label: "Disabled" },
            ],
            help: "Pairing is the safest default for a first setup.",
          },
        ],
      };
    case "slack":
      return {
        title: "Slack quick setup",
        docsUrl: "https://docs.openclaw.ai/channels/slack",
        summary:
          "Install the Slack plugin, create a Slack app, use Socket Mode by default, then paste the app token and bot token here.",
        prerequisites: [
          "Install the plugin first: `openclaw plugins install @openclaw/slack`.",
        ],
        steps: [
          "Create a new Slack app from a manifest at api.slack.com/apps.",
          "Use Socket Mode unless you specifically need public HTTP webhooks.",
          "Copy the App-Level Token and Bot User OAuth Token from the Slack app settings.",
          "Paste them below, save, then start or restart the gateway.",
        ],
        fields: [
          {
            type: "select",
            key: "mode",
            label: "Connection mode",
            options: [
              { value: "socket", label: "Socket Mode (recommended)" },
              { value: "http", label: "HTTP Request URLs" },
            ],
            help: "Socket Mode is the easiest setup for a single gateway host.",
          },
          {
            type: "password",
            key: "appToken",
            label: "App token",
            placeholder: "xapp-...",
            help: "Needed for Socket Mode.",
          },
          {
            type: "password",
            key: "botToken",
            label: "Bot token",
            placeholder: "xoxb-...",
            help: "Slack Bot User OAuth Token.",
          },
          {
            type: "password",
            key: "signingSecret",
            label: "Signing secret (HTTP mode only)",
            placeholder: "Paste Slack signing secret",
          },
          {
            type: "text",
            key: "webhookPath",
            label: "Webhook path (HTTP mode only)",
            placeholder: "/slack/events",
          },
        ],
      };
    case "googlechat":
      return {
        title: "Google Chat quick setup",
        docsUrl: "https://docs.openclaw.ai/channels/googlechat",
        summary:
          "Create a Google Chat app backed by a service account, point it at your gateway `/googlechat` webhook, then paste the service account path here.",
        steps: [
          "Create a Google Cloud project and enable the Google Chat API.",
          "Create a service account, generate a JSON key, and store that file on the gateway host.",
          "Create a Google Chat app and set its HTTP endpoint to your public gateway URL plus /googlechat.",
          "Paste the service-account file path and audience settings below, save, then start the gateway.",
        ],
        fields: [
          {
            type: "text",
            key: "serviceAccountFile",
            label: "Service account JSON file",
            placeholder: "~/.openclaw/googlechat-service-account.json",
            help: "Path on the gateway host, not on your local laptop unless that is the gateway.",
          },
          {
            type: "select",
            key: "audienceType",
            label: "Audience type",
            options: [
              { value: "project-number", label: "Project number" },
              { value: "app-url", label: "App URL" },
            ],
          },
          {
            type: "text",
            key: "audience",
            label: "Audience value",
            placeholder: "123456789012 or https://chat.googleapis.com/...",
          },
          {
            type: "text",
            key: "webhookPath",
            label: "Webhook path",
            placeholder: "/googlechat",
          },
        ],
      };
    case "signal":
      return {
        title: "Signal quick setup",
        docsUrl: "https://docs.openclaw.ai/channels/signal",
        summary:
          "Set up signal-cli first, link or register the Signal account, then paste the Signal number and CLI path here.",
        steps: [
          "Install signal-cli on the gateway host.",
          "Link with `signal-cli link -n \"OpenClaw\"` or register a dedicated number.",
          "Paste the Signal number and CLI path below, save, then restart the gateway.",
          "Send the first DM and approve the pairing code.",
        ],
        fields: [
          {
            type: "text",
            key: "account",
            label: "Signal account number",
            placeholder: "+15551234567",
            help: "Use E.164 format.",
          },
          {
            type: "text",
            key: "cliPath",
            label: "signal-cli path",
            placeholder: "signal-cli",
          },
          {
            type: "text",
            key: "httpUrl",
            label: "signal-cli HTTP URL (optional)",
            placeholder: "http://127.0.0.1:8080",
          },
          {
            type: "select",
            key: "dmPolicy",
            label: "DM access policy",
            options: [
              { value: "pairing", label: "Pairing (recommended)" },
              { value: "allowlist", label: "Allowlist" },
              { value: "open", label: "Open" },
              { value: "disabled", label: "Disabled" },
            ],
          },
          {
            type: "textarea",
            key: "allowFrom",
            label: "Allowed senders (optional)",
            placeholder: "+15557654321\nuuid:123e4567-e89b-12d3-a456-426614174000",
            help: "One phone number or UUID per line if you use allowlist/open policies.",
          },
        ],
      };
    case "whatsapp":
      return {
        title: "WhatsApp quick setup",
        docsUrl: "https://docs.openclaw.ai/channels/whatsapp",
        summary:
          "Save your access policy first, then use Connect WhatsApp above to generate and scan a QR code.",
        steps: [
          "Set your DM and group access rules below and save.",
          "Press Connect WhatsApp above to generate a QR code.",
          "Open WhatsApp on your phone, go to Linked Devices, and scan the QR code.",
          "Wait for the channel to report connected, then send a first message to pair if needed.",
        ],
        fields: [
          {
            type: "select",
            key: "dmPolicy",
            label: "DM access policy",
            options: [
              { value: "pairing", label: "Pairing (recommended)" },
              { value: "allowlist", label: "Allowlist" },
              { value: "open", label: "Open" },
              { value: "disabled", label: "Disabled" },
            ],
          },
          {
            type: "textarea",
            key: "allowFrom",
            label: "Allowed DM senders",
            placeholder: "+15551234567",
            help: "One number per line. Use * only if you intentionally want open access.",
          },
          {
            type: "select",
            key: "groupPolicy",
            label: "Group access policy",
            options: [
              { value: "allowlist", label: "Allowlist (recommended)" },
              { value: "open", label: "Open" },
              { value: "disabled", label: "Disabled" },
            ],
          },
          {
            type: "textarea",
            key: "groupAllowFrom",
            label: "Allowed group senders",
            placeholder: "+15551234567",
            help: "Used when groupPolicy is allowlist.",
          },
        ],
      };
    case "imessage":
      return {
        title: "iMessage quick setup",
        docsUrl: "https://docs.openclaw.ai/channels/index",
        summary:
          "This legacy iMessage path needs a macOS bridge on the gateway host. For new setups, OpenClaw recommends BlueBubbles.",
        steps: [
          "Run the gateway on a Mac that has access to Messages.",
          "Install and verify the iMessage bridge tool on that Mac.",
          "Paste the CLI path and database path below, save, then restart the gateway.",
        ],
        fields: [
          {
            type: "text",
            key: "cliPath",
            label: "Bridge CLI path",
            placeholder: "/usr/local/bin/imsg",
          },
          {
            type: "text",
            key: "dbPath",
            label: "Messages DB path (optional)",
            placeholder: "~/Library/Messages/chat.db",
          },
          {
            type: "select",
            key: "dmPolicy",
            label: "DM access policy",
            options: [
              { value: "pairing", label: "Pairing (recommended)" },
              { value: "allowlist", label: "Allowlist" },
              { value: "open", label: "Open" },
              { value: "disabled", label: "Disabled" },
            ],
          },
        ],
      };
    default:
      return null;
  }
}

function renderGuidedChannelSetup(props: ChannelConfigFormProps) {
  const setup = getGuidedChannelSetup(props.channelId);
  if (!setup) {
    return html`
      <div class="channel-config-empty">
        <div class="channel-config-empty__title">Guided settings are not available here yet.</div>
        <div class="channel-config-empty__sub">
          This channel does not expose a custom setup guide in the Control UI yet.
        </div>
      </div>
    `;
  }
  const configValue = resolveChannelValue(props.configValue ?? {}, props.channelId);
  return html`
    <div class="channel-guide">
      <div class="channel-guide__header">
        <div>
          <div class="channel-guide__title">${setup.title}</div>
          <div class="channel-guide__summary">${setup.summary}</div>
        </div>
        <a
          class="btn btn--sm"
          href=${setup.docsUrl}
          target="_blank"
          rel="noreferrer"
        >
          Open official docs
        </a>
      </div>
      ${setup.prerequisites?.length
        ? html`
            <div class="channel-guide__note">
              <div class="channel-guide__note-title">Before you start</div>
              <ul class="channel-guide__list">
                ${setup.prerequisites.map((item) => html`<li>${item}</li>`)}
              </ul>
            </div>
          `
        : null}
      <div class="channel-guide__note">
        <div class="channel-guide__note-title">Quick setup</div>
        <ol class="channel-guide__list">
          ${setup.steps.map((step) => html`<li>${step}</li>`)}
        </ol>
      </div>
      <div class="channel-guide__form">
        ${setup.fields.map((field) => renderGuidedField(field, props, configValue))}
      </div>
    </div>
  `;
}
