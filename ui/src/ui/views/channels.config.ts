import { html } from "lit";
import { t } from "../../i18n/index.ts";
import type { ConfigUiHints } from "../types.ts";
import { formatChannelExtraValue, resolveChannelConfigValue } from "./channel-config-extras.ts";
import type { ChannelsProps } from "./channels.types.ts";
import { resolveDefaultChannelAccount } from "./channels.shared.ts";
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
  messageSummaryOutcome: string;
  prerequisites?: string[];
  connectSteps: string[];
  chatAccessSteps: string[];
  verificationSteps: string[];
  fields: GuidedChannelField[];
};

type ChannelConfigFormProps = {
  channelId: string;
  snapshot: ChannelsProps["snapshot"];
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
          Connection details, access rules, and chat visibility settings for this channel.
        </div>
      </div>
      ${props.configSchemaLoading
        ? html` <div class="muted">Loading settings…</div> `
        : renderChannelConfigForm({
            channelId,
            snapshot: props.snapshot,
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
          "Connect a Discord bot first, then expose the exact DMs or server channels you want the agent to summarize.",
        messageSummaryOutcome:
          "Message Summary can only read Discord conversations that already reached this bot through an allowed DM or allowed server channel.",
        connectSteps: [
          "Open the Discord Developer Portal and create a new application with a bot.",
          "Enable Message Content Intent. Server Members Intent is recommended if you plan to use server allowlists.",
          "Generate an invite URL with bot + applications.commands, then grant at least View Channels, Send Messages, and Read Message History.",
          "Copy the bot token, paste it below, save, and start or restart the gateway.",
        ],
        chatAccessSteps: [
          "For DMs: keep DM access on pairing, allow Direct Messages in your server privacy settings, then DM the bot and approve the pairing code.",
          "For server channels: add the bot to your private server, then allow the target server or channel in the Settings form below before expecting summaries from it.",
          "If you want passive summaries from a private server, disable mention-only behavior for that server in advanced settings. Otherwise the bot mainly sees mention-triggered activity.",
          "Send one real message in every DM or server channel you want included. No first inbound message means nothing to summarize yet.",
        ],
        verificationSteps: [
          'Press "Check connection" and confirm the channel is running.',
          "After you send a real message, refresh this modal and look for recent activity on the account.",
          "Once the bot has received at least one real inbound message from the target chat, Message Summary can include that chat.",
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
          "Create the bot, save the token, then explicitly expose the exact DMs or groups you want Message Summary to read.",
        messageSummaryOutcome:
          "Message Summary can only read Telegram chats that the bot is allowed to receive and that have already sent at least one inbound message.",
        connectSteps: [
          "Open Telegram and chat with @BotFather.",
          "Run /newbot, follow the prompts, and copy the bot token.",
          "Paste the token below and save.",
          "Start the gateway and send your bot a DM to trigger pairing.",
        ],
        chatAccessSteps: [
          "For DMs: pairing mode is the safest first setup. DM the bot, approve the pairing code, then send a normal message from every person/chat you want summarized.",
          "For groups: add the bot to the group, then allow that group in Settings below. If you want the bot to see all group messages, disable BotFather privacy mode or make the bot a group admin, then remove and re-add it to the group.",
          "Telegram DM pairing does not automatically grant group access. Group authorization still comes from explicit group settings and allowlists.",
          "Send one real message in each target DM or group after setup so the agent has actual inbound history to summarize.",
        ],
        verificationSteps: [
          'Press "Check connection" and confirm the bot is running.',
          "If group messages never appear, double-check privacy mode, bot membership, and the group allowlist.",
          "Message Summary is ready for Telegram only after the bot has received a real inbound message from the target chat.",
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
          "Connect the Slack app in Socket Mode first, then make the exact DMs or channels visible to the agent.",
        messageSummaryOutcome:
          "Message Summary can only read Slack conversations that the app is installed into, permitted to read, and that have already delivered real messages to OpenClaw.",
        prerequisites: [
          "Install the plugin first: `openclaw plugins install @openclaw/slack`.",
        ],
        connectSteps: [
          "Create a new Slack app from a manifest at api.slack.com/apps.",
          "Use Socket Mode unless you specifically need public HTTP webhooks.",
          "Copy the App-Level Token and Bot User OAuth Token from the Slack app settings.",
          "Paste them below, save, then start or restart the gateway.",
        ],
        chatAccessSteps: [
          "Install the app into the workspace where the messages live.",
          "For DMs: open a DM with the app and send a real message. If your DM policy uses pairing, approve the pairing code first.",
          "For channels: invite the app into every channel you want summarized, and keep the history/read scopes from the Slack manifest so it can read messages.",
          "If you use Slack allowlists, add the target channel IDs or allowed users in the Settings form below before expecting Message Summary to include them.",
        ],
        verificationSteps: [
          'Press "Check connection" and confirm the app is running.',
          "After the app receives a real DM or channel message, refresh this modal and confirm the account shows recent activity.",
          "No installed app, no channel invite, or no first inbound message means nothing from that Slack chat will appear in Message Summary.",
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
        messageSummaryOutcome:
          "This channel only becomes readable after the app is configured, reachable, and has already received real inbound chat events.",
        connectSteps: [
          "Create a Google Cloud project and enable the Google Chat API.",
          "Create a service account, generate a JSON key, and store that file on the gateway host.",
          "Create a Google Chat app and set its HTTP endpoint to your public gateway URL plus /googlechat.",
          "Paste the service-account file path and audience settings below, save, then start the gateway.",
        ],
        chatAccessSteps: [
          "Add the app to the spaces you want the agent to read.",
          "Send a real inbound message in each target space after setup.",
        ],
        verificationSteps: [
          'Press "Check connection" and confirm the app is running.',
          "Refresh after the first inbound message reaches the gateway.",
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
        messageSummaryOutcome:
          "This channel only contributes to Message Summary after signal-cli is linked and a real inbound conversation has reached the agent.",
        connectSteps: [
          "Install signal-cli on the gateway host.",
          "Link with `signal-cli link -n \"OpenClaw\"` or register a dedicated number.",
          "Paste the Signal number and CLI path below, save, then restart the gateway.",
        ],
        chatAccessSteps: [
          "Send the first DM from every Signal chat you want summarized.",
          "Approve the pairing code if your DM policy requires it.",
        ],
        verificationSteps: [
          'Press "Check connection" and confirm the bridge is running.',
          "Refresh this modal after the first inbound message arrives.",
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
          "Link the WhatsApp account, then make sure the exact DMs or groups you care about are allowed and have already sent a message.",
        messageSummaryOutcome:
          "Message Summary can only read WhatsApp chats that are linked to this account, allowed by policy, and already have real inbound traffic.",
        connectSteps: [
          "Set your DM and group access rules below and save.",
          "Press Connect WhatsApp above to generate a QR code.",
          "Open WhatsApp on your phone, go to Linked Devices, and scan the QR code.",
          "Wait for the channel to report connected.",
        ],
        chatAccessSteps: [
          "For DMs: keep DM access on pairing or allowlist, then send a first real message from each phone number you want summarized. Approve pairing if prompted.",
          "For groups: add the linked WhatsApp account to the group, then set the group access rules below so the group and its senders are allowed.",
          "If mention gating stays enabled in groups, mention the bot or reply to it when sending the first real message so the conversation becomes visible in context.",
          "No first inbound message from a DM or group means Message Summary has no real WhatsApp conversation to digest yet.",
        ],
        verificationSteps: [
          'Use "Connect WhatsApp" and then "Refresh" until the channel shows connected.',
          "After a real incoming message arrives, refresh this modal and check the recent message timestamp.",
          "When the linked account is connected and has recent inbound activity from the target chat, Message Summary can include it.",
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
        messageSummaryOutcome:
          "This channel only contributes to Message Summary after the bridge is running and real inbound messages are flowing into OpenClaw.",
        connectSteps: [
          "Run the gateway on a Mac that has access to Messages.",
          "Install and verify the iMessage bridge tool on that Mac.",
          "Paste the CLI path and database path below, save, then restart the gateway.",
        ],
        chatAccessSteps: [
          "Send a real inbound iMessage from every chat you want summarized.",
        ],
        verificationSteps: [
          'Press "Check connection" and confirm the bridge is healthy.',
          "Refresh after inbound messages reach the agent.",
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
  const channels = (props.snapshot?.channels ?? null) as Record<string, unknown> | null;
  const channelStatus = (channels?.[props.channelId] ?? null) as Record<string, unknown> | null;
  const defaultAccount = resolveDefaultChannelAccount(props.channelId, {
    snapshot: props.snapshot,
  } as ChannelsProps);
  const configured = Boolean(
    typeof channelStatus?.configured === "boolean"
      ? channelStatus.configured
      : defaultAccount?.configured ?? Object.keys(configValue).length > 0,
  );
  const running = Boolean(
    typeof channelStatus?.running === "boolean" ? channelStatus.running : defaultAccount?.running,
  );
  const connected = Boolean(
    typeof channelStatus?.connected === "boolean"
      ? channelStatus.connected
      : defaultAccount?.connected,
  );
  const linked = Boolean(
    typeof channelStatus?.linked === "boolean" ? channelStatus.linked : defaultAccount?.linked,
  );
  const hasInbound = Boolean(
    typeof defaultAccount?.lastInboundAt === "number" ||
      typeof channelStatus?.lastInboundAt === "number" ||
      typeof channelStatus?.lastMessageAt === "number",
  );
  const connectionReady = connected || linked || running;
  const messageSummaryReady = configured && connectionReady && hasInbound;
  const readinessItems = [
    {
      done: configured,
      label: "Settings saved",
      detail: "Save the token, QR link, or access policy for this channel first.",
    },
    {
      done: connectionReady,
      label: "Channel online",
      detail: "The channel must be running or connected before the agent can read messages.",
    },
    {
      done: hasInbound,
      label: "Real chat already reached the agent",
      detail:
        "Send one real inbound message from every DM, group, or channel you want Message Summary to include.",
    },
    {
      done: messageSummaryReady,
      label: "Ready for Message Summary",
      detail:
        "Once the first three items are true, this channel can contribute real message history to the summary.",
    },
  ];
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
      <div class="channel-guide__note">
        <div class="channel-guide__note-title">What Message Summary can read</div>
        <div class="channel-guide__body">${setup.messageSummaryOutcome}</div>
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
        <div class="channel-guide__note-title">1. Connect the channel</div>
        <ol class="channel-guide__list">
          ${setup.connectSteps.map((step) => html`<li>${step}</li>`)}
        </ol>
      </div>
      <div class="channel-guide__note">
        <div class="channel-guide__note-title">2. Make specific chats visible</div>
        <ol class="channel-guide__list">
          ${setup.chatAccessSteps.map((step) => html`<li>${step}</li>`)}
        </ol>
      </div>
      <div class="channel-guide__note">
        <div class="channel-guide__note-title">3. Verify Message Summary readiness</div>
        <ol class="channel-guide__list">
          ${setup.verificationSteps.map((step) => html`<li>${step}</li>`)}
        </ol>
      </div>
      <div class="channel-guide__note">
        <div class="channel-guide__note-title">Live readiness</div>
        <ul class="channel-guide__list channel-guide__readiness-list">
          ${readinessItems.map(
            (item) => html`
              <li class=${item.done ? "is-done" : "is-pending"}>
                <strong>${item.done ? "Done" : "Next"}:</strong> ${item.label}. ${item.detail}
              </li>
            `,
          )}
        </ul>
      </div>
      <div class="channel-guide__form">
        ${setup.fields.map((field) => renderGuidedField(field, props, configValue))}
      </div>
    </div>
  `;
}
