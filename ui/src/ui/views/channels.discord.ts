import { html, nothing } from "lit";
import { t } from "../../i18n/index.ts";
import type { DiscordStatus } from "../types.ts";
import { renderChannelConfigSection } from "./channels.config.ts";
import { renderSingleAccountChannelCard } from "./channels.shared.ts";
import type { ChannelsProps } from "./channels.types.ts";

export function renderDiscordCard(params: {
  props: ChannelsProps;
  discord?: DiscordStatus | null;
  accountCountLabel: unknown;
}) {
  const { props, discord, accountCountLabel } = params;

  return renderSingleAccountChannelCard({
    title: "Discord",
    subtitle: "Bot status and channel configuration.",
    accountCountLabel,
    statusRows: [],
    lastError: discord?.lastError,
    secondaryCallout: discord?.probe
      ? html`<div class="callout" style="margin-top: 12px;">
          ${discord.probe.ok ? t("common.probeOk") : t("common.probeFailed")} ·
          ${discord.probe.status ?? ""} ${discord.probe.error ?? ""}
        </div>`
      : nothing,
    configSection: renderChannelConfigSection({ channelId: "discord", props }),
  });
}
