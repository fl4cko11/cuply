import { html, nothing } from "lit";
import { icons } from "../icons.ts";

function formatCredits(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }
  return value.toLocaleString();
}

type ProfileMenuLink = {
  label: string;
  href: string;
  icon: unknown;
};

const PROFILE_LINKS: ProfileMenuLink[] = [
  {
    label: "My account",
    href: "https://www.lumeris.online/profile.html",
    icon: icons.user,
  },
  {
    label: "Billing",
    href: "https://www.lumeris.online/profile.html#billing",
    icon: icons.wallet,
  },
  {
    label: "Usage",
    href: "https://www.lumeris.online/profile.html#usage",
    icon: icons.barChart,
  },
];

export type ProfileMenuProps = {
  open: boolean;
  assistantName: string;
  assistantAvatarUrl: string | null;
  subtitle: string;
  billingCreditsAvailable: number | null;
  billingLastRequestCredits: number | null;
  onClose: () => void;
};

function renderAvatar(props: Pick<ProfileMenuProps, "assistantName" | "assistantAvatarUrl">) {
  if (props.assistantAvatarUrl) {
    return html`<img class="profile-menu__avatar-image" src=${props.assistantAvatarUrl} alt="" />`;
  }
  const letter = props.assistantName.trim().charAt(0).toUpperCase() || "L";
  return html`<span class="profile-menu__avatar-fallback">${letter}</span>`;
}

export function renderProfileMenu(props: ProfileMenuProps) {
  if (!props.open) {
    return nothing;
  }
  const subtitle = props.subtitle.trim();
  const showSubtitle = subtitle.length > 0 && subtitle.toLowerCase() !== "main";

  return html`
    <button
      type="button"
      class="profile-menu__backdrop"
      aria-label="Close profile menu"
      @click=${props.onClose}
    ></button>
    <div class="profile-menu__panel">
      <section class="profile-menu__island profile-menu__island--hero">
        <div class="profile-menu__user">
          <span class="profile-menu__avatar">${renderAvatar(props)}</span>
          <span class="profile-menu__user-copy">
            <span class="profile-menu__user-name">${props.assistantName || "Lumeris"}</span>
            ${showSubtitle
              ? html`<span class="profile-menu__user-subtitle">${subtitle}</span>`
              : nothing}
          </span>
        </div>
      </section>

      <section class="profile-menu__metrics">
        <div class="profile-menu__metric profile-menu__island profile-menu__island--metric">
          <span class="profile-menu__metric-icon">${icons.wallet}</span>
          <span class="profile-menu__metric-copy">
            <span class="profile-menu__metric-label">Credits</span>
            <strong class="profile-menu__metric-value"
              >${formatCredits(props.billingCreditsAvailable)}</strong
            >
          </span>
        </div>
        <div class="profile-menu__metric profile-menu__island profile-menu__island--metric">
          <span class="profile-menu__metric-icon">${icons.terminal}</span>
          <span class="profile-menu__metric-copy">
            <span class="profile-menu__metric-label">Last request</span>
            <strong class="profile-menu__metric-value"
              >${formatCredits(props.billingLastRequestCredits)}</strong
            >
          </span>
        </div>
      </section>

      <nav class="profile-menu__fan" aria-label="Profile links">
        ${PROFILE_LINKS.map(
          (link, index) => html`
            <a
              class="profile-menu__link profile-menu__island profile-menu__island--link"
              data-fan-index=${String(index)}
              style=${`--fan-index: ${index};`}
              href=${link.href}
              @click=${props.onClose}
            >
              <span class="profile-menu__link-icon">${link.icon}</span>
              <span>${link.label}</span>
            </a>
          `,
        )}
      </nav>
    </div>
  `;
}
