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
  const presetReadyCount = presetJobs.size;
  const latestRun = allRuns.toSorted((a, b) => b.ts - a.ts)[0] ?? null;

  if (props.automationView === "index") {
    return html`
      <div class="automations-page">
        <section class="automation-hero automation-hero--index">
          <div class="automation-hero__eyebrow">Automation Control</div>
          <h3 class="automation-hero__title">Automations let Lumeris handle recurring work for you.</h3>
          <div class="automation-hero__sub">
            Connect one automation system once, choose what should run on schedule, and then let
            your workspace keep moving in the background.
          </div>
          <div class="automation-hero__stats">
            <div class="automation-hero__stat">
              <div class="automation-hero__stat-value">${enabledJobs}</div>
              <div class="automation-hero__stat-label">Active schedules</div>
            </div>
            <div class="automation-hero__stat">
              <div class="automation-hero__stat-value">${presetReadyCount}</div>
              <div class="automation-hero__stat-label">Preset workflows</div>
            </div>
            <div class="automation-hero__stat">
              <div class="automation-hero__stat-value">${allRuns.length}</div>
              <div class="automation-hero__stat-label">Recorded runs</div>
            </div>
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
              <h4 class="automation-section__title">Connected automations</h4>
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
                Schedule recurring agent work, monitor runs, and manage presets from a single
                workspace.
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
              <div class="automation-section__eyebrow">Available Systems</div>
              <h4 class="automation-section__title">Automation library</h4>
            </div>
          </div>
          <div class="automation-system-grid">
            <button
              class="automation-system-card"
              @click=${props.onOpenCronWorkspace}
            >
              <div class="automation-system-card__top">
                <span class="automation-system-card__eyebrow">Available now</span>
                <span class="ov-status-pill ov-status-pill--off">1 system</span>
              </div>
              <h4 class="automation-system-card__title">Cron Jobs</h4>
              <p class="automation-system-card__description">
                The current automation surface for Lumeris. Use it for recurring tasks, recurring
                reports, and scheduled assistant runs.
              </p>
              <div class="automation-system-card__cta">Explore cron jobs</div>
            </button>
          </div>
        </section>
      </div>
    `;
  }

  return html`
    <div class="automations-page">
      <section class="automation-hero automation-hero--workspace">
        <div class="automations-page__backline">
          <button class="btn btn--sm" @click=${props.onBackToIndex}>Back</button>
          <span class="automations-page__path">Automations / Cron Jobs</span>
        </div>
        <div class="automation-hero__eyebrow">Cron Workspace</div>
        <h3 class="automation-hero__title">Choose a cron template or manage the schedules already running.</h3>
        <div class="automation-hero__sub">
          New cron jobs are configured inside agent chat, step by step, and then saved
          automatically when you confirm.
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
              Start with a ready workflow or open a blank cron setup directly in chat.
            </div>
          </div>
          <button class="btn primary" ?disabled=${props.automationLocked} @click=${props.onStartCustomInChat}>
            New cron job in chat
          </button>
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
          <section class="automation-preset-card automation-preset-card--off automation-preset-card--create">
            <div class="automation-preset-card__top">
              <div class="automation-preset-card__eyebrow">Custom</div>
              <span class="ov-status-pill ov-status-pill--off">Blank preset</span>
            </div>
            <h4 class="automation-preset-card__title">Create your own preset</h4>
            <p class="automation-preset-card__description">
              Start from a clean schedule if you want to build a custom recurring workflow.
            </p>
            <div class="automation-preset-card__footer">
              <div class="automation-preset-card__next">
                Launches a blank setup flow in the current agent chat.
              </div>
              <button
                class="btn btn--sm primary"
                ?disabled=${props.automationLocked}
                @click=${props.onStartCustomInChat}
              >
                Create in chat
              </button>
            </div>
          </section>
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
