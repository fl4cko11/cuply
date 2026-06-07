import { html } from "lit";
import { t } from "../../i18n/index.ts";
import type { ConfigUiHints } from "../types.ts";
import { resolveChannelConfigValue } from "./channel-config-extras.ts";
import type { ChannelsProps } from "./channels.types.ts";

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

export type GuidedChannelSetup = {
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

function resolveChannelValue(
  config: Record<string, unknown>,
  channelId: string,
): Record<string, unknown> {
  return resolveChannelConfigValue(config, channelId) ?? {};
}

export function renderChannelConfigForm(props: ChannelConfigFormProps) {
  return renderGuidedChannelSetup(props);
}

export function renderChannelConfigSection(params: { channelId: string; props: ChannelsProps }) {
  const { channelId, props } = params;
  const disabled = props.configSaving || props.configSchemaLoading;
  return html`
    <section class="channel-config-section">
      <div class="channel-config-section__head">
        <div class="channel-config-section__title">Settings</div>
        <div class="channel-config-section__sub">
          Fill the minimum required fields, save them, then finish the connection using the action
          for this channel.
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
          class="btn danger"
          ?disabled=${disabled}
          @click=${() => props.onConfigDelete(channelId)}
        >
          Delete channel
        </button>
        <button
          type="button"
          class="btn primary"
          ?disabled=${disabled || !props.configFormDirty}
          @click=${() => props.onConfigSave(channelId)}
        >
          ${props.configSaving ? "Saving…" : "Save"}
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

export function getGuidedChannelSetup(channelId: string): GuidedChannelSetup | null {
  switch (channelId) {
    case "discord":
      return {
        title: "Discord quick setup",
        docsUrl: "https://docs.openclaw.ai/channels/discord",
        summary: "Paste the bot token and the Discord user IDs you want to allow, then save.",
        messageSummaryOutcome:
          "After save, Lumeris enables Discord, switches DM access to allowlist mode, and stores your allowed users.",
        connectSteps: [
          "Open the Discord Developer Portal and create a new application with a bot.",
          "Enable Message Content Intent for the bot.",
          "Generate an invite URL with bot + applications.commands and add the bot to the server you need.",
          "Copy the bot token and the Discord user IDs you want to allow.",
          "Paste them below and press Save.",
        ],
        chatAccessSteps: [
          "Make sure the bot can read message history in the target DMs or server channels.",
          "Send one real message from every allowed user or target chat after saving.",
          "If the bot is inside a private server, keep its permissions for View Channels and Read Message History.",
        ],
        verificationSteps: [
          "Press Refresh after saving.",
          "Send a real Discord message from an allowed account.",
          "If the message reaches the bot, the channel is ready.",
        ],
        fields: [
          {
            type: "password",
            key: "token",
            label: "Bot token",
            placeholder: "Paste your Discord bot token",
            help: "Bot token from the Discord Developer Portal.",
          },
          {
            type: "textarea",
            key: "allowFrom",
            label: "Allowed Discord user IDs",
            placeholder: "123456789012345678",
            rows: 3,
            help: "One Discord user ID per line.",
          },
        ],
      };
    case "telegram":
      return {
        title: "Telegram quick setup",
        docsUrl: "https://docs.openclaw.ai/channels/telegram",
        summary: "Paste the BotFather token and the Telegram user IDs you want to allow, then save.",
        messageSummaryOutcome:
          "After save, Lumeris enables Telegram, switches DM access to allowlist mode, disables Telegram exec approvals, and stores your allowed users.",
        connectSteps: [
          "Open Telegram and chat with @BotFather.",
          "Run /newbot, follow the prompts, and copy the bot token.",
          "Copy the Telegram user IDs that should be allowed to talk to the bot.",
          "Paste everything below and press Save.",
        ],
        chatAccessSteps: [
          "Have each allowed user send one real message to the bot after saving.",
          "If you later need groups, add the bot to the group and make sure it can receive messages there.",
          "Turn off BotFather privacy mode only if you want broader group visibility.",
        ],
        verificationSteps: [
          "Press Refresh after saving.",
          "Send a real Telegram message from an allowed user.",
          "If the bot receives it, the channel is ready.",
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
            type: "textarea",
            key: "allowFrom",
            label: "Allowed Telegram user IDs",
            placeholder: "123456789",
            rows: 3,
            help: "One Telegram numeric user ID per line.",
          },
        ],
      };
    case "slack":
      return {
        title: "Slack quick setup",
        docsUrl: "https://docs.openclaw.ai/channels/slack",
        summary:
          "Paste the Slack app credentials and the Slack user or channel IDs you want to allow, then save.",
        messageSummaryOutcome:
          'After save, Lumeris enables Slack, forces Socket Mode, switches DM access to allowlist mode, and sets `commands.native` to "auto".',
        connectSteps: [
          "Create a new Slack app from a manifest at api.slack.com/apps.",
          "Enable Socket Mode for the app.",
          "Copy the App-Level Token, Bot User OAuth Token, and Signing Secret.",
          "Copy the Slack user IDs or channel IDs you want to allow.",
          "Paste them below and press Save.",
        ],
        chatAccessSteps: [
          "Install the app into the Slack workspace where the messages live.",
          "Invite the app into every channel you want it to read.",
          "Send one real DM or channel message after saving.",
        ],
        verificationSteps: [
          "Press Refresh after saving.",
          "Send a real Slack message from an allowed source.",
          "If the app receives it, the channel is ready.",
        ],
        fields: [
          {
            type: "password",
            key: "appToken",
            label: "App token",
            placeholder: "xapp-...",
            help: "Slack App-Level Token.",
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
            label: "Signing secret",
            placeholder: "Paste Slack signing secret",
          },
          {
            type: "textarea",
            key: "allowFrom",
            label: "Allowed Slack user or channel IDs",
            placeholder: "U01234567\nC01234567",
            rows: 3,
            help: "One Slack user ID or channel ID per line.",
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
          "Paste the hosted WhatsApp API credentials and allowed numbers here, then save.",
        messageSummaryOutcome:
          "After save, Lumeris writes the same WhatsApp fields as the hosted api_orch flow: token, phone number id, business account id, allowlist mode, and allowed senders.",
        connectSteps: [
          "Open your Meta WhatsApp app settings and copy the permanent access token.",
          "Copy the Phone Number ID and Business Account ID from the same WhatsApp Cloud API setup.",
          "Collect the allowed sender numbers you want this channel to accept.",
          "Paste everything below and press Save.",
        ],
        chatAccessSteps: [
          "Have each allowed sender send one real inbound message after setup.",
          "Keep numbers in E.164 format so the allowlist matches reliably.",
          "Without one real inbound message, Message Summary has nothing to summarize yet.",
        ],
        verificationSteps: [
          "Press Refresh after saving.",
          "Send a real WhatsApp message from an allowed number.",
          "If the message arrives, the channel is ready.",
        ],
        fields: [
          {
            type: "password",
            key: "token",
            label: "Access token",
            placeholder: "EAA...",
            help: "WhatsApp Cloud API permanent access token.",
          },
          {
            type: "text",
            key: "phoneNumberId",
            label: "Phone Number ID",
            placeholder: "123456789012345",
          },
          {
            type: "text",
            key: "businessAccountId",
            label: "Business Account ID",
            placeholder: "123456789012345",
          },
          {
            type: "textarea",
            key: "allowFrom",
            label: "Allowed WhatsApp numbers",
            placeholder: "+15551234567",
            rows: 3,
            help: "One E.164 number per line.",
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
  return html`
    <div class="channel-guide">
      <div class="channel-guide__header">
        <div>
          <div class="channel-guide__title">${setup.title}</div>
          <div class="channel-guide__summary">
            ${setup.summary}
          </div>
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
        <div class="channel-guide__note-title">Setup pipeline</div>
        <ol class="channel-guide__list">
          ${setup.connectSteps.map((step) => html`<li>${step}</li>`)}
        </ol>
      </div>
      <div class="channel-guide__form">
        ${setup.fields.map((field) => renderGuidedField(field, props, configValue))}
      </div>
    </div>
  `;
}
