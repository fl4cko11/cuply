import { html, nothing } from "lit";
import {
  AUTOMATION_PRESETS,
  resolveAutomationPresetKeyFromCronJob,
  type AutomationPresetKey,
} from "../../../../src/shared/automation-presets.js";
import { formatNextRun } from "../presenter.ts";
import type { AgentsListResult, CronJob, CronRunLogEntry, CronStatus } from "../types.ts";
import {
  CRON_JOBS_OVERLAY_TOGGLE_ID,
  CRON_FORM_OVERLAY_TOGGLE_ID,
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
};

const PRESETS_OVERLAY_TOGGLE_ID = "automation-presets-overlay-toggle";

function openOverlay(toggleId: string) {
  const input = document.getElementById(toggleId) as HTMLInputElement | null;
  if (input) {
    input.checked = true;
  }
}

function closeOverlay(toggleId: string) {
  const input = document.getElementById(toggleId) as HTMLInputElement | null;
  if (input) {
    input.checked = false;
  }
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

  if (props.automationView === "index") {
    return html`
      <div class="automations-page">
        <section class="automation-hero">
          <div class="automation-hero__copy">
            <div class="automation-hero__eyebrow">Automation Library</div>
            <h3 class="automation-hero__title">Create reliable routines without extra clutter.</h3>
            <div class="automation-hero__sub">
              Start from a preset when you want the fastest path, or open the Cron Jobs workspace
              when you need full control over schedules and delivery.
            </div>
          </div>
          <div class="automation-hero__actions">
            <button class="btn primary" @click=${props.onOpenCronWorkspace}>Open Cron Jobs</button>
            <div class="automation-hero__stats">
              <span class="automation-hero__stat">
                <span class="automation-hero__stat-value">${allJobs.length}</span>
                <span class="automation-hero__stat-label">jobs</span>
              </span>
              <span class="automation-hero__stat">
                <span class="automation-hero__stat-value">${allRuns.length}</span>
                <span class="automation-hero__stat-label">recent runs</span>
              </span>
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
        <section class="automation-system-grid">
          <button class="automation-system-card automation-system-card--primary" @click=${props.onOpenCronWorkspace}>
            <div class="automation-system-card__top">
              <span class="automation-system-card__eyebrow">Available now</span>
              <span class="ov-status-pill ov-status-pill--off">1 system</span>
            </div>
            <h4 class="automation-system-card__title">Cron Jobs</h4>
            <p class="automation-system-card__description">
              Presets, schedules, and run history live in one workspace so the user always knows
              where to go next.
            </p>
            <div class="automation-system-card__meta">
              <span>${allJobs.length} jobs</span>
              <span>${allRuns.length} recent runs</span>
            </div>
            <div class="automation-system-card__cta">Open workspace</div>
          </button>
        </section>
      </div>
    `;
  }

  return html`
    <div class="automations-page">
      <section class="automation-hero automation-hero--workspace">
        <div class="automation-hero__copy">
            <div class="automations-page__backline">
              <button class="btn btn--sm" @click=${props.onBackToIndex}>Back</button>
              <span class="automations-page__path">Automations / Cron Jobs</span>
            </div>
            <h3 class="automation-hero__title">Cron Jobs</h3>
            <div class="automation-hero__sub">
              Manage schedules and run history. Choose the target assistant inside each cron job
              when you create or edit it.
            </div>
        </div>
        <div class="automation-hero__actions">
          <div class="automation-hero__stats">
            <span class="automation-hero__stat">
              <span class="automation-hero__stat-value">${allJobs.length}</span>
              <span class="automation-hero__stat-label">jobs</span>
            </span>
            <span class="automation-hero__stat">
              <span class="automation-hero__stat-value">${allRuns.length}</span>
              <span class="automation-hero__stat-label">recent runs</span>
            </span>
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

      <input
        id=${PRESETS_OVERLAY_TOGGLE_ID}
        class="cron-overlay-toggle"
        type="checkbox"
        hidden
      />
      <label
        for=${PRESETS_OVERLAY_TOGGLE_ID}
        class="cron-overlay-backdrop cron-overlay-backdrop--presets"
      ></label>
      <section class="card automation-presets-overlay">
        <div class="row automation-presets-overlay__head">
          <div>
            <div class="card-title">Presets</div>
            <div class="card-sub">
              Create one of the built-in automations, then choose the target assistant in the
              schedule form.
            </div>
          </div>
          <button
            class="btn btn--sm"
            @click=${() => closeOverlay(PRESETS_OVERLAY_TOGGLE_ID)}
          >
            Close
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
                        props.onEditPreset(job);
                      } else {
                        props.onCreatePreset(preset.key);
                      }
                      closeOverlay(PRESETS_OVERLAY_TOGGLE_ID);
                      openOverlay(CRON_FORM_OVERLAY_TOGGLE_ID);
                    }}
                  >
                    ${job ? "Manage schedule" : "Create schedule"}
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
                Opens the same scheduler with an empty starting point.
              </div>
              <button
                class="btn btn--sm primary"
                ?disabled=${props.automationLocked}
                @click=${() => {
                  props.cronProps.onQuickCreate?.();
                  closeOverlay(PRESETS_OVERLAY_TOGGLE_ID);
                  openOverlay(CRON_FORM_OVERLAY_TOGGLE_ID);
                }}
              >
                Create custom preset
              </button>
            </div>
          </section>
        </div>
      </section>
      <section class="ov-panel automation-launchers">
        <button
          class="automation-launcher-card"
          @click=${() => openOverlay(PRESETS_OVERLAY_TOGGLE_ID)}
        >
          <div class="automation-launcher-card__eyebrow">Library</div>
          <h4 class="automation-launcher-card__title">Presets</h4>
          <p class="automation-launcher-card__description">
            Browse built-in automations and create a schedule from a ready-made template.
          </p>
        </button>
        <button
          class="automation-launcher-card"
          @click=${() => openOverlay(CRON_JOBS_OVERLAY_TOGGLE_ID)}
        >
          <div class="automation-launcher-card__eyebrow">Workspace</div>
          <h4 class="automation-launcher-card__title">Your Cron Jobs</h4>
          <p class="automation-launcher-card__description">
            Open the full list of schedules, edit them, and review their setup.
          </p>
        </button>
      </section>
      <div class="agent-panels">
        ${renderCron({
          ...props.cronProps,
          basePath: props.basePath,
          embeddedMode: true,
          onOpenPresets: () => openOverlay(PRESETS_OVERLAY_TOGGLE_ID),
          status: props.cronStatus,
          jobs: allJobs,
          jobsTotal: allJobs.length,
          runs: allRuns,
          runsTotal: allRuns.length,
        })}
      </div>
    </div>
  `;
}
