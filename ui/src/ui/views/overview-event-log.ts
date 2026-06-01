import { html, nothing } from "lit";
import { t } from "../../i18n/index.ts";
import type { EventLogEntry } from "../app-events.ts";
import { icons } from "../icons.ts";

export type OverviewEventLogProps = {
  events: EventLogEntry[];
};

function describeEvent(entry: EventLogEntry): { title: string; detail: string | null } {
  const event = entry.event.trim().toLowerCase();
  if (event === "health") {
    return { title: "System check completed", detail: null };
  }
  if (event === "tick") {
    return { title: "Background sync", detail: null };
  }
  if (event === "connected") {
    return { title: "Connection restored", detail: null };
  }
  if (event === "disconnected") {
    return { title: "Connection lost", detail: null };
  }
  const title = entry.event
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
  return { title, detail: null };
}

export function renderOverviewEventLog(props: OverviewEventLogProps) {
  if (props.events.length === 0) {
    return nothing;
  }

  const visible = props.events.slice(0, 20);

  return html`
    <details class="card ov-event-log" open>
      <summary class="ov-expandable-toggle">
        <span class="nav-item__icon">${icons.radio}</span>
        ${t("overview.eventLog.title")}
        <span class="ov-count-badge">${props.events.length}</span>
      </summary>
      <div class="ov-event-log-list">
        ${visible.map((entry) => {
          const described = describeEvent(entry);
          return html`
            <div class="ov-event-log-entry">
              <span class="ov-event-log-ts">${new Date(entry.ts).toLocaleTimeString()}</span>
              <span class="ov-event-log-name">${described.title}</span>
              ${described.detail
                ? html`<span class="ov-event-log-payload muted">${described.detail}</span>`
                : nothing}
            </div>
          `;
        })}
      </div>
    </details>
  `;
}
