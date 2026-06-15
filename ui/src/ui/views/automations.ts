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
  automationView: "index" | "cron-jobs";
  agentsList: AgentsListResult | null;
  cronStatus: CronStatus | null;
  cronJobs: CronJob[];
  cronRuns: CronRunLogEntry[];
  cronProps: CronProps;
  onOpenCronWorkspace: () => void;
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

  if (props.automationView === "index") {
    return html`
      <div class="automations-page">
        <section class="automation-hero automation-hero--index">
          <div class="automation-hero__eyebrow">Automation Control</div>
          <h3 class="automation-hero__title">Automations let Lumeris handle recurring work for you.</h3>
          <div class="automation-hero__sub">
            This screen is where recurring workflows live. Connect the automation surface you want,
            review what is already running, and keep long-running work organized outside the chat
            stream.
          </div>
          ${props.automationLocked
            ? html`
                <div class="callout warn">
                  Automations are paused until this account has credits again.
                </div>
              `
            : nothing}
        </section>

        <section class="automation-section">
          <div class="automation-section__head">
            <div>
              <div class="automation-section__eyebrow">Your Automations</div>
              <h4 class="automation-section__title">Your automations</h4>
            </div>
          </div>
          <div class="automation-system-grid automation-system-grid--connected">
            <button
              class="automation-system-card automation-system-card--primary"
              @click=${props.onOpenCronWorkspace}
            >
              <div class="automation-system-card__top">
                <span class="automation-system-card__eyebrow">Connected</span>
                <span class="ov-status-pill ov-status-pill--ok">
                  ${enabledJobs > 0 ? `${enabledJobs} active` : "Ready"}
                </span>
              </div>
              <h4 class="automation-system-card__title">Cron Jobs</h4>
              <p class="automation-system-card__description">
                This is your connected cron workspace. Open it to review the schedules, presets,
                and run history already attached to this account.
              </p>
              <div class="automation-system-card__meta">
                <span>${allJobs.length} total jobs</span>
                <span>${latestRun ? "History available" : "No runs yet"}</span>
              </div>
              <div class="automation-system-card__cta">Open cron workspace</div>
            </button>
          </div>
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
              @click=${props.onOpenCronWorkspace}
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

  return html`
    <div class="automations-page">
      <section class="automation-hero automation-hero--workspace">
        <div class="automation-hero__back">
          <button class="btn btn--sm" type="button" @click=${props.onBackToIndex}>Back</button>
        </div>
        <div class="automation-hero__eyebrow">Cron Workspace</div>
        <h3 class="automation-hero__title">Your cron workspace</h3>
        <div class="automation-hero__sub">
          Presets live here first. Open one to review the schedules you already connected, then use
          its history to inspect what actually ran.
        </div>

        ${props.automationLocked
          ? html`
              <div class="callout warn">
                Automations are paused until this account has credits again.
              </div>
            `
          : nothing}
      </section>

      <section class="card automation-presets-inline">
        <div class="row automation-presets-overlay__head">
          <div>
            <div class="card-title">Cron presets</div>
            <div class="card-sub">
              Connected presets first, arranged as a vertical workspace.
            </div>
          </div>
        </div>
        <div class="automation-preset-grid">
          ${AUTOMATION_PRESETS.map((preset) => {
            const job = presetJobs.get(preset.key) ?? null;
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
                      if (job) {
                        props.onStartEditInChat(job);
                      } else {
                        props.onStartPresetInChat(preset.key);
                      }
                    }}
                  >
                    ${job ? "Edit in chat" : "Create in chat"}
                  </button>
                </div>
              </section>
            `;
          })}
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
