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

  return html`
    <button
      type="button"
      class="profile-menu__backdrop"
      aria-label="Close profile menu"
      @click=${props.onClose}
    ></button>
    <div class="profile-menu__panel profile-menu__panel--${props.anchor ?? "sidebar"}">
      <section class="profile-menu__metrics">
        <div
          class="profile-menu__metric profile-menu__fan-item profile-menu__island profile-menu__island--metric"
          style="--fan-order: 0; --fan-from-x: 132px; --fan-from-y: -114px; --fan-from-rotate: 18deg;"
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
          style="--fan-order: 1; --fan-from-x: 98px; --fan-from-y: -142px; --fan-from-rotate: 11deg;"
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
              style=${`--fan-order: ${index + 2}; --fan-from-x: ${72 - index * 18}px; --fan-from-y: ${
                -162 + index * 24
              }px; --fan-from-rotate: ${14 - index * 6}deg;`}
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
