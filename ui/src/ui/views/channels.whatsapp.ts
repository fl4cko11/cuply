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
  const friendlyError =
    whatsapp?.lastError === "GatewayRequestError: web login provider is not available"
      ? "Web login is not part of the hosted WhatsApp setup. Save your Cloud API credentials instead."
      : whatsapp?.lastError;

  return renderSingleAccountChannelCard({
    title: "WhatsApp",
    subtitle: "Paste the hosted WhatsApp Cloud API credentials and allowed numbers, then save.",
    accountCountLabel,
    statusRows: [],
    lastError: friendlyError,
    configSection: renderChannelConfigSection({ channelId: "whatsapp", props }),
  });
}
