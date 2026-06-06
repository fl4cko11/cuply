import { html, nothing } from "lit";
import { t } from "../../i18n/index.ts";
import { formatRelativeTimestamp, formatDurationHuman } from "../format.ts";
import type { WhatsAppStatus } from "../types.ts";
import { renderChannelConfigSection } from "./channels.config.ts";
import {
  formatNullableBoolean,
  renderSingleAccountChannelCard,
  resolveChannelConfigured,
} from "./channels.shared.ts";
import type { ChannelsProps } from "./channels.types.ts";

export function renderWhatsAppCard(params: {
  props: ChannelsProps;
  whatsapp?: WhatsAppStatus;
  accountCountLabel: unknown;
}) {
  const { props, whatsapp, accountCountLabel } = params;
  const configured = resolveChannelConfigured("whatsapp", props);
  const isConnected = whatsapp?.connected === true;
  const isLinked = whatsapp?.linked === true;
  const connectLabel = props.whatsappBusy
    ? t("common.working")
    : isConnected || isLinked
      ? t("common.showQr")
      : "Connect WhatsApp";
  const friendlyError =
    whatsapp?.lastError === "GatewayRequestError: web login provider is not available"
      ? "Direct browser login is not available in this workspace right now. Use the QR code to link WhatsApp from your phone."
      : whatsapp?.lastError;

  return renderSingleAccountChannelCard({
    title: "WhatsApp",
    subtitle: "Link your phone once, then keep an eye on connection health here.",
    accountCountLabel,
    statusRows: [
      { label: t("common.configured"), value: formatNullableBoolean(configured) },
      { label: t("common.linked"), value: whatsapp?.linked ? t("common.yes") : t("common.no") },
      { label: t("common.running"), value: whatsapp?.running ? t("common.yes") : t("common.no") },
      {
        label: t("common.connected"),
        value: whatsapp?.connected ? t("common.yes") : t("common.no"),
      },
      {
        label: t("common.lastConnect"),
        value: whatsapp?.lastConnectedAt
          ? formatRelativeTimestamp(whatsapp.lastConnectedAt)
          : t("common.na"),
      },
      {
        label: t("common.lastMessage"),
        value: whatsapp?.lastMessageAt
          ? formatRelativeTimestamp(whatsapp.lastMessageAt)
          : t("common.na"),
      },
      {
        label: t("common.authAge"),
        value:
          whatsapp?.authAgeMs != null ? formatDurationHuman(whatsapp.authAgeMs) : t("common.na"),
      },
    ],
    lastError: friendlyError,
    secondaryCallout:
      props.whatsappQrDataUrl || props.whatsappMessage
        ? nothing
        : html`<div class="callout info">
            ${isConnected
              ? "This channel is already connected. Use the actions below if you want to relink it."
              : "Tap Connect WhatsApp to generate a QR code, then scan it from the WhatsApp app on your phone."}
          </div>`,
    extraContent: html`
      ${props.whatsappMessage
        ? html`<div class="callout info">${props.whatsappMessage}</div>`
        : nothing}
      ${props.whatsappQrDataUrl
        ? html`
            <div class="channel-qr-panel">
              <div class="channel-qr-panel__copy">
                <div class="channel-qr-panel__title">Scan to connect</div>
                <div class="channel-qr-panel__sub">
                  Open WhatsApp on your phone, go to Linked Devices, and scan this code.
                </div>
              </div>
              <div class="qr-wrap">
                <img src=${props.whatsappQrDataUrl} alt="WhatsApp QR" />
              </div>
            </div>
          `
        : nothing}
    `,
    configSection: renderChannelConfigSection({ channelId: "whatsapp", props }),
    footer: html`<div class="row channel-detail-card__actions">
      <button
        type="button"
        class="btn primary"
        ?disabled=${props.whatsappBusy}
        @click=${() => props.onWhatsAppStart(false)}
      >
        ${connectLabel}
      </button>
      <button
        type="button"
        class="btn"
        ?disabled=${props.whatsappBusy}
        @click=${() => props.onWhatsAppStart(true)}
      >
        ${t("common.relink")}
      </button>
      <button
        type="button"
        class="btn"
        ?disabled=${props.whatsappBusy}
        @click=${() => props.onWhatsAppWait()}
      >
        ${t("common.waitForScan")}
      </button>
      <button
        type="button"
        class="btn danger"
        ?disabled=${props.whatsappBusy || (!isConnected && !isLinked)}
        @click=${() => props.onWhatsAppLogout()}
      >
        ${t("common.logout")}
      </button>
      <button type="button" class="btn" @click=${() => props.onRefresh(true)}>
        ${t("common.refresh")}
      </button>
    </div>`,
  });
}
