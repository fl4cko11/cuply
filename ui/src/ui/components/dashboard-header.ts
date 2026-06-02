import { LitElement, html, nothing } from "lit";
import { property } from "lit/decorators.js";
import type { Tab } from "../navigation.js";

export class DashboardHeader extends LitElement {
  override createRenderRoot() {
    return this;
  }

  @property() tab: Tab = "overview";

  // Inline content rendered to the right of the breadcrumb.
  // Light-DOM components don't get real <slot>, so consumers pass a
  // Lit template directly via `.actions=${...}`.
  @property({ attribute: false }) actions: unknown = nothing;

  override render() {
    return html`
      <div class="dashboard-header">
        <div class="dashboard-header__actions">${this.actions}</div>
      </div>
    `;
  }
}

if (!customElements.get("dashboard-header")) {
  customElements.define("dashboard-header", DashboardHeader);
}
