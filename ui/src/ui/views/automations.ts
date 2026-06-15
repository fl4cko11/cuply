import { html, nothing } from "lit";
import {
  AUTOMATION_PRESETS,
  resolveAutomationPresetKeyFromCronJob,
  type AutomationPresetKey,
} from "../../../../src/shared/automation-presets.js";
import type { AgentsListResult, CronJob, CronRunLogEntry, CronStatus } from "../types.ts";
import { renderCron, type CronProps } from "./cron.ts";

export type AutomationView =
  | "index"
  | "your-automations"
  | "available-automations"
  | "available-cron-jobs"
  | "your-cron-jobs"
  | "your-cron-runs";

export type AutomationsProps = {
  basePath: string;
  loading: boolean;
  automationLocked: boolean;
  automationView: AutomationView;
  agentsList: AgentsListResult | null;
  cronStatus: CronStatus | null;
  cronJobs: CronJob[];
  cronRuns: CronRunLogEntry[];
  cronProps: CronProps;
  onOpenYourAutomations: () => void;
  onOpenAvailableAutomations: () => void;
  onOpenAvailableCronJobs: () => void;
  onOpenYourCronJobs: () => void;
  onOpenYourCronRuns: () => void;
  onBackToIndex: () => void;
  onCreatePreset: (key: AutomationPresetKey) => void;
  onEditPreset: (job: CronJob) => void;
  onStartPresetInChat: (key: AutomationPresetKey) => void;
  onStartCustomInChat: () => void;
  onStartEditInChat: (job: CronJob) => void;
  onStartCloneInChat: (job: CronJob) => void;
};

function renderTopLevelCards(props: AutomationsProps) {
  return html`
    <section class="automation-top-grid">
      <button type="button" class="automation-entry-card" @click=${props.onOpenYourAutomations}>
        <span class="automation-entry-card__eyebrow">Connected workspace</span>
        <span class="automation-entry-card__title">Your automations</span>
      </button>
      <button
        type="button"
        class="automation-entry-card"
        @click=${props.onOpenAvailableAutomations}
      >
        <span class="automation-entry-card__eyebrow">Automation library</span>
        <span class="automation-entry-card__title">Available automations</span>
      </button>
    </section>
  `;
}

function renderSectionTabs(params: {
  items: Array<{ label: string; active: boolean; onClick: () => void }>;
}) {
  return html`
    <nav class="automation-section-tabs" aria-label="Automation navigation">
      ${params.items.map(
        (item) => html`
          <button
            type="button"
            class="automation-section-tab ${item.active ? "automation-section-tab--active" : ""}"
            @click=${item.onClick}
          >
            ${item.label}
          </button>
        `,
      )}
    </nav>
  `;
}

function renderConnectedAutomationTypeCards(params: {
  cronJobs: CronJob[];
  onOpenYourCronJobs: () => void;
}) {
  const enabledJobs = params.cronJobs.filter((job) => job.enabled).length;
  return html`
    <section class="automation-type-grid">
      <button type="button" class="automation-type-card" @click=${params.onOpenYourCronJobs}>
        <div class="automation-type-card__top">
          <span class="automation-type-card__eyebrow">Connected automation</span>
          <span class="ov-status-pill ov-status-pill--ok">
            ${enabledJobs > 0 ? `${enabledJobs} active` : "Connected"}
          </span>
        </div>
        <h4 class="automation-type-card__title">Cron jobs</h4>
        <p class="automation-type-card__description">
          Open the cron jobs workspace with saved schedules and run history.
        </p>
        <div class="automation-type-card__meta">
          <span>${params.cronJobs.length} job${params.cronJobs.length === 1 ? "" : "s"}</span>
        </div>
      </button>
    </section>
  `;
}

function renderConnectedEmptyState(props: AutomationsProps) {
  return html`
    <section class="card automation-empty-state">
      <div class="automation-empty-state__eyebrow">Your automations</div>
      <h3 class="automation-empty-state__title">No automations yet</h3>
      <p class="automation-empty-state__description">
        Add your first automation in Available automations first.
      </p>
      <button type="button" class="btn primary" @click=${props.onOpenAvailableAutomations}>
        Open available automations
      </button>
    </section>
  `;
}

function renderAvailableAutomationsScreen(
  props: AutomationsProps,
) {
  return html`
    <div class="automations-page">
      ${props.automationLocked
        ? html`
            <div class="callout warn">
              Automations are paused until this account has credits again.
            </div>
          `
        : nothing}

      ${renderSectionTabs({
        items: [
          {
            label: "Your automations",
            active: false,
            onClick: props.onOpenYourAutomations,
          },
          {
            label: "Available automations",
            active: true,
            onClick: props.onOpenAvailableAutomations,
          },
        ],
      })}

      <section class="card automation-library-card">
        <div class="card-title">Available automations</div>
        <div class="card-sub">
          This is the automation library. Right now it contains cron jobs, and more automation
          types can be added later.
        </div>
        <section class="automation-type-grid">
          <button
            type="button"
            class="automation-type-card"
            @click=${props.onOpenAvailableCronJobs}
          >
            <div class="automation-type-card__top">
              <span class="automation-type-card__eyebrow">Library item</span>
              <span class="ov-status-pill ov-status-pill--off">Available</span>
            </div>
            <h4 class="automation-type-card__title">Cron jobs</h4>
            <p class="automation-type-card__description">
              Open the cron jobs library to connect scheduled automations.
            </p>
            <div class="automation-type-card__meta">
              <span>${AUTOMATION_PRESETS.length + 1} setup path${AUTOMATION_PRESETS.length === 0 ? "" : "s"}</span>
            </div>
          </button>
        </section>
      </section>
    </div>
  `;
}

function renderAvailableCronJobsScreen(
  props: AutomationsProps,
  presetJobs: Map<AutomationPresetKey, CronJob>,
) {
  return html`
    <div class="automations-page">
      ${props.automationLocked
        ? html`
            <div class="callout warn">
              Automations are paused until this account has credits again.
            </div>
          `
        : nothing}

      ${renderSectionTabs({
        items: [
          {
            label: "Your automations",
            active: false,
            onClick: props.onOpenYourAutomations,
          },
          {
            label: "Available automations",
            active: true,
            onClick: props.onOpenAvailableAutomations,
          },
        ],
      })}

      ${renderSectionTabs({
        items: [
          {
            label: "Cron jobs",
            active: true,
            onClick: props.onOpenAvailableCronJobs,
          },
        ],
      })}

      <section class="card automation-presets-inline">
        <div class="row automation-presets-overlay__head">
          <div>
            <div class="card-title">Cron jobs</div>
            <div class="card-sub">
              Connect a cron automation here. After setup, it appears in Your automations.
            </div>
          </div>
        </div>
        <div class="automation-preset-grid">
          <section class="automation-preset-card automation-preset-card--off">
            <div class="automation-preset-card__top">
              <div class="automation-preset-card__eyebrow">Custom</div>
              <span class="ov-status-pill ov-status-pill--off">Blank</span>
            </div>
            <h4 class="automation-preset-card__title">Custom cron job</h4>
            <p class="automation-preset-card__description">
              Create a cron automation from scratch with your own name, schedule, prompt, and
              delivery settings.
            </p>
            <div class="automation-preset-card__tags">
              <span class="automation-preset-card__tag">custom</span>
              <span class="automation-preset-card__tag">schedule</span>
              <span class="automation-preset-card__tag">from scratch</span>
            </div>
            <div class="automation-preset-card__footer">
              <div class="automation-preset-card__next">No preset applied</div>
              <button
                class="btn btn--sm primary"
                ?disabled=${props.automationLocked}
                @click=${props.onStartCustomInChat}
              >
                Create in chat
              </button>
            </div>
          </section>
          ${AUTOMATION_PRESETS.map((preset) => {
            const job = presetJobs.get(preset.key) ?? null;
            const enabled = job?.enabled === true;
            const statusTone = job ? (enabled ? "ok" : "warn") : "off";
            const statusText = job ? "Connected" : "Available";
            return html`
              <section class="automation-preset-card automation-preset-card--${statusTone}">
                <div class="automation-preset-card__top">
                  <div class="automation-preset-card__eyebrow">${preset.category}</div>
                  <span class="ov-status-pill ov-status-pill--${statusTone}">
                    ${statusText}
                  </span>
                </div>
                <h4 class="automation-preset-card__title">${preset.title}</h4>
                <p class="automation-preset-card__description">${preset.description}</p>
                <div class="automation-preset-card__tags">
                  ${preset.tags.map(
                    (tag) => html`<span class="automation-preset-card__tag">${tag}</span>`,
                  )}
                </div>
                <div class="automation-preset-card__footer">
                  <div class="automation-preset-card__next">
                    ${job ? "Already connected" : "Ready to connect"}
                  </div>
                  <button
                    class="btn btn--sm primary"
                    ?disabled=${props.automationLocked}
                    @click=${() =>
                      job ? props.onStartEditInChat(job) : props.onStartPresetInChat(preset.key)}
                  >
                    ${job ? "Edit in chat" : "Connect in chat"}
                  </button>
                </div>
              </section>
            `;
          })}
        </div>
      </section>
    </div>
  `;
}

function renderYourAutomationsScreen(props: AutomationsProps, allJobs: CronJob[]) {
  return html`
    <div class="automations-page">
      ${props.automationLocked
        ? html`
            <div class="callout warn">
              Automations are paused until this account has credits again.
            </div>
          `
        : nothing}

      ${renderSectionTabs({
        items: [
          {
            label: "Your automations",
            active: true,
            onClick: props.onOpenYourAutomations,
          },
          {
            label: "Available automations",
            active: false,
            onClick: props.onOpenAvailableAutomations,
          },
        ],
      })}

      ${allJobs.length === 0
        ? renderConnectedEmptyState(props)
        : html`
            <section class="card automation-library-card">
              <div class="card-title">Your automations</div>
              <div class="card-sub">
                Connected automations appear here by type. Open one to manage it.
              </div>
              ${renderConnectedAutomationTypeCards({
                cronJobs: allJobs,
                onOpenYourCronJobs: props.onOpenYourCronJobs,
              })}
            </section>
          `}
    </div>
  `;
}

function renderCronWorkspaceScreen(params: {
  props: AutomationsProps;
  allJobs: CronJob[];
  allRuns: CronRunLogEntry[];
  active: "jobs" | "runs";
}) {
  const { props, allJobs, allRuns, active } = params;
  return html`
    <div class="automations-page">
      ${props.automationLocked
        ? html`
            <div class="callout warn">
              Automations are paused until this account has credits again.
            </div>
          `
        : nothing}

      ${renderSectionTabs({
        items: [
          {
            label: "Your automations",
            active: true,
            onClick: props.onOpenYourAutomations,
          },
          {
            label: "Available automations",
            active: false,
            onClick: props.onOpenAvailableAutomations,
          },
        ],
      })}

      ${renderSectionTabs({
        items: [
          {
            label: "Cron jobs",
            active: true,
            onClick: props.onOpenYourCronJobs,
          },
        ],
      })}

      ${renderSectionTabs({
        items: [
          {
            label: "Your cron jobs",
            active: active === "jobs",
            onClick: props.onOpenYourCronJobs,
          },
          {
            label: "Run history",
            active: active === "runs",
            onClick: props.onOpenYourCronRuns,
          },
        ],
      })}

      <div class="agent-panels">
        ${renderCron({
          ...props.cronProps,
          basePath: props.basePath,
          embeddedMode: true,
          chatSetupMode: true,
          chatSetupScreen: active,
          status: props.cronStatus,
          jobs: allJobs,
          jobsTotal: allJobs.length,
          runs: allRuns,
          runsTotal: allRuns.length,
          onStartCustomInChat: props.onStartCustomInChat,
          onStartEditInChat: props.onStartEditInChat,
          onStartCloneInChat: props.onStartCloneInChat,
        })}
      </div>
    </div>
  `;
}

export function renderAutomations(props: AutomationsProps) {
  const allJobs = props.cronJobs;
  const runsJobIds = new Set(allJobs.map((job) => job.id));
  const allRuns = props.cronRuns.filter((entry) => runsJobIds.has(entry.jobId));
  const presetJobs = new Map<AutomationPresetKey, CronJob>();
  for (const job of allJobs) {
    const presetKey = resolveAutomationPresetKeyFromCronJob(job);
    if (presetKey && !presetJobs.has(presetKey)) {
      presetJobs.set(presetKey, job);
    }
  }

  if (props.automationView === "available-automations") {
    return renderAvailableAutomationsScreen(props);
  }

  if (props.automationView === "available-cron-jobs") {
    return renderAvailableCronJobsScreen(props, presetJobs);
  }

  if (props.automationView === "your-automations") {
    return renderYourAutomationsScreen(props, allJobs);
  }

  if (props.automationView === "your-cron-jobs") {
    return renderCronWorkspaceScreen({
      props,
      allJobs,
      allRuns,
      active: "jobs",
    });
  }

  if (props.automationView === "your-cron-runs") {
    return renderCronWorkspaceScreen({
      props,
      allJobs,
      allRuns,
      active: "runs",
    });
  }

  return html`
    <div class="automations-page">
      ${props.automationLocked
        ? html`
            <div class="callout warn">
              Automations are paused until this account has credits again.
            </div>
          `
        : nothing}
      ${renderTopLevelCards(props)}
    </div>
  `;
}
