import { html, nothing } from "lit";
import type { WhatsAppStatus } from "../types.ts";
import { renderChannelConfigSection } from "./channels.config.ts";
import { renderSingleAccountChannelCard } from "./channels.shared.ts";
import type { ChannelsProps } from "./channels.types.ts";

export function renderWhatsAppCard(params: {
  props: ChannelsProps;
  whatsapp?: WhatsAppStatus;
  accountCountLabel: unknown;
}) {
  const { props, whatsapp, accountCountLabel } = params;
  const isConnected = whatsapp?.connected === true;
  const friendlyError =
    whatsapp?.lastError === "GatewayRequestError: web login provider is not available"
      ? "Direct browser login is not available in this workspace right now. Use the QR code to link WhatsApp from your phone."
      : whatsapp?.lastError;

  return renderSingleAccountChannelCard({
    title: "WhatsApp",
    subtitle: "Link your phone once, then keep an eye on connection health here.",
    accountCountLabel,
    statusRows: [],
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
  });
}
