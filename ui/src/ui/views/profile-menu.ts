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
  anchor?: "sidebar" | "topbar";
  onClose: () => void;
};

export function renderProfileMenu(props: ProfileMenuProps) {
  if (!props.open) {
    return nothing;
  }
  void props.assistantName;
  void props.assistantAvatarUrl;
  void props.subtitle;
  const isSidebar = (props.anchor ?? "sidebar") === "sidebar";
  const metricBaseYOffset = isSidebar ? 18 : 72;
  const metricStepYOffset = isSidebar ? 12 : 12;
  const linkBaseYOffset = isSidebar ? 12 : 96;
  const linkStepYOffset = isSidebar ? 12 : 16;

  return html`
    ${isSidebar
      ? nothing
      : html`<button
          type="button"
          class="profile-menu__backdrop"
          aria-label="Close profile menu"
          @click=${props.onClose}
        ></button>`}
    <div class="profile-menu__panel profile-menu__panel--${props.anchor ?? "sidebar"}">
      <section class="profile-menu__metrics">
        <div
          class="profile-menu__metric profile-menu__fan-item profile-menu__island profile-menu__island--metric"
          style=${`--fan-order: ${isSidebar ? 3 : 0}; --fan-from-x: ${isSidebar ? 0 : 18}px; --fan-from-y: ${metricBaseYOffset}px; --fan-from-rotate: ${isSidebar ? 0 : -5}deg;`}
        >
          <span class="profile-menu__metric-icon">${icons.wallet}</span>
          <span class="profile-menu__metric-copy">
            <span class="profile-menu__metric-label">Credits</span>
            <strong class="profile-menu__metric-value"
              >${formatCredits(props.billingCreditsAvailable)}</strong
            >
          </span>
        </div>
        <div
          class="profile-menu__metric profile-menu__fan-item profile-menu__island profile-menu__island--metric"
          style=${`--fan-order: ${isSidebar ? 4 : 1}; --fan-from-x: ${isSidebar ? 0 : 32}px; --fan-from-y: ${metricBaseYOffset + metricStepYOffset}px; --fan-from-rotate: ${isSidebar ? 0 : -3}deg;`}
        >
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
              class="profile-menu__link profile-menu__fan-item profile-menu__island profile-menu__island--link"
              data-fan-index=${String(index)}
              style=${`--fan-order: ${isSidebar ? index : index + 2}; --fan-from-x: ${isSidebar ? 0 : 12 + index * 6}px; --fan-from-y: ${
                linkBaseYOffset + index * linkStepYOffset
              }px; --fan-from-rotate: ${isSidebar ? 0 : -2 - index * 2}deg;`}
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
