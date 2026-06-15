import { html, nothing } from "lit";
import {
  AUTOMATION_PRESETS,
  resolveAutomationPresetKeyFromCronJob,
  type AutomationPresetKey,
} from "../../../../src/shared/automation-presets.js";
import { formatNextRun } from "../presenter.ts";
import type { AgentsListResult, CronJob, CronRunLogEntry, CronStatus } from "../types.ts";
import {
  renderCron,
  type CronProps,
} from "./cron.ts";

export type AutomationsProps = {
  basePath: string;
  loading: boolean;
  automationLocked: boolean;
  automationView: "index" | "cron-library" | "cron-jobs";
  agentsList: AgentsListResult | null;
  cronStatus: CronStatus | null;
  cronJobs: CronJob[];
  cronRuns: CronRunLogEntry[];
  cronProps: CronProps;
  onOpenConnectedCronWorkspace: () => void;
  onOpenAvailableCronWorkspace: () => void;
  onBackToIndex: () => void;
  onCreatePreset: (key: AutomationPresetKey) => void;
  onEditPreset: (job: CronJob) => void;
  onStartPresetInChat: (key: AutomationPresetKey) => void;
  onStartCustomInChat: () => void;
  onStartEditInChat: (job: CronJob) => void;
  onStartCloneInChat: (job: CronJob) => void;
};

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
  const enabledJobs = allJobs.filter((job) => job.enabled).length;
  const latestRun = allRuns.toSorted((a, b) => b.ts - a.ts)[0] ?? null;
  const hasConnectedAutomations = allJobs.length > 0;

  if (props.automationView === "index") {
    return html`
      <div class="automations-page">
        ${props.automationLocked
          ? html`
              <div class="callout warn">
                Automations are paused until this account has credits again.
              </div>
            `
          : nothing}

        <section class="automation-section">
          <div class="automation-section__head">
            <div>
              <div class="automation-section__eyebrow">Your Automations</div>
              <h4 class="automation-section__title">Your automations</h4>
            </div>
          </div>
          ${hasConnectedAutomations
            ? html`
                <div class="automation-system-grid automation-system-grid--connected">
                  <button
                    class="automation-system-card automation-system-card--primary"
                    @click=${props.onOpenConnectedCronWorkspace}
                  >
                    <div class="automation-system-card__top">
                      <span class="automation-system-card__eyebrow">Connected</span>
                      <span class="ov-status-pill ov-status-pill--ok">
                        ${enabledJobs > 0 ? `${enabledJobs} active` : "Ready"}
                      </span>
                    </div>
                    <h4 class="automation-system-card__title">Cron Jobs</h4>
                    <p class="automation-system-card__description">
                      Open the automation the user already connected. This section only shows
                      connected automations.
                    </p>
                    <div class="automation-system-card__meta">
                      <span>${allJobs.length} total jobs</span>
                      <span>${latestRun ? "Connected" : "Ready"}</span>
                    </div>
                    <div class="automation-system-card__cta">Open automation</div>
                  </button>
                </div>
              `
            : html`
                <section class="card automation-empty-state">
                  <div class="card-title">Your automations</div>
                  <div class="card-sub">
                    Nothing is connected yet. Add an automation from Available automations below.
                  </div>
                </section>
              `}
        </section>

        <section class="automation-section">
          <div class="automation-section__head">
            <div>
              <div class="automation-section__eyebrow">Automation Library</div>
              <h4 class="automation-section__title">Available automations</h4>
            </div>
          </div>
          <div class="automation-system-grid">
            <button
              class="automation-system-card"
              @click=${props.onOpenAvailableCronWorkspace}
            >
              <div class="automation-system-card__top">
                <span class="automation-system-card__eyebrow">Available now</span>
                <span class="ov-status-pill ov-status-pill--off">Catalog</span>
              </div>
              <h4 class="automation-system-card__title">Cron Jobs</h4>
              <p class="automation-system-card__description">
                Connect scheduled agent work here. After you open and use this automation, it
                appears above in Your automations.
              </p>
              <div class="automation-system-card__meta">
                <span>${AUTOMATION_PRESETS.length} preset flows</span>
                <span>Connect from here</span>
              </div>
              <div class="automation-system-card__cta">
                ${allJobs.length > 0 ? "Manage automation" : "Connect automation"}
              </div>
            </button>
          </div>
        </section>
      </div>
    `;
  }

  if (props.automationView === "cron-library") {
    return html`
      <div class="automations-page">
        ${props.automationLocked
          ? html`
              <div class="callout warn">
                Automations are paused until this account has credits again.
              </div>
            `
          : nothing}

        <section class="card automation-presets-inline">
          <div class="row automation-presets-overlay__head">
            <div>
              <div class="card-title">Cron presets</div>
              <div class="card-sub">
                Pick a preset and connect it in chat. After the user creates it, it appears in
                Your automations.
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

  return html`
    <div class="automations-page">
      ${props.automationLocked
        ? html`
            <div class="callout warn">
              Automations are paused until this account has credits again.
            </div>
          `
        : nothing}

      <section class="card automation-presets-inline">
        <div class="row automation-presets-overlay__head">
          <div>
            <div class="card-title">Cron presets</div>
            <div class="card-sub">
              Only connected preset slots are shown here.
            </div>
          </div>
        </div>
        <div class="automation-preset-grid">
          ${AUTOMATION_PRESETS.map((preset) => {
            const job = presetJobs.get(preset.key) ?? null;
            if (!job) {
              return nothing;
            }
            const enabled = job?.enabled === true;
            const statusTone = job ? (enabled ? "ok" : "warn") : "off";
            const statusText = job ? (enabled ? preset.badge : "Paused") : "Not set up";
            const nextRun = job ? formatNextRun(job) : null;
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
                    ${nextRun ? `Next run ${nextRun}` : "No schedule yet"}
                  </div>
                  <button
                    class="btn btn--sm primary"
                    ?disabled=${props.automationLocked}
                    @click=${() => {
                      props.onStartEditInChat(job);
                    }}
                  >
                    Edit in chat
                  </button>
                </div>
              </section>
            `;
          })}
          ${presetJobs.size === 0
            ? html`
                <section class="automation-preset-card automation-preset-card--off">
                  <div class="automation-preset-card__top">
                    <div class="automation-preset-card__eyebrow">Connected</div>
                    <span class="ov-status-pill ov-status-pill--off">Empty</span>
                  </div>
                  <h4 class="automation-preset-card__title">No connected cron automations yet</h4>
                  <p class="automation-preset-card__description">
                    Create a cron automation from Available automations first. It will appear here
                    after the user connects it.
                  </p>
                </section>
              `
            : nothing}
        </div>
      </section>
      <div class="agent-panels">
        ${renderCron({
          ...props.cronProps,
          basePath: props.basePath,
          embeddedMode: true,
          chatSetupMode: true,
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
