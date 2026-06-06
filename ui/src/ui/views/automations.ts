import { html, nothing } from "lit";
import {
  AUTOMATION_PRESETS,
  resolveAutomationPresetKeyFromCronJob,
  type DailyNewsSourcesConfig,
  type AutomationPresetKey,
} from "../../../../src/shared/automation-presets.js";
import { formatNextRun } from "../presenter.ts";
import type { AgentsListResult, CronJob, CronRunLogEntry, CronStatus } from "../types.ts";
import type { AutomationDailyNewsSourcesFormState } from "../ui-types.ts";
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
  selectedAgentId: string | null;
  cronStatus: CronStatus | null;
  cronJobs: CronJob[];
  cronRuns: CronRunLogEntry[];
  cronProps: CronProps;
  dailyNewsSources: AutomationDailyNewsSourcesFormState;
  onSelectAgent: (agentId: string) => void;
  onOpenCronWorkspace: () => void;
  onBackToIndex: () => void;
  onDailyNewsSourcesChange: (patch: Partial<AutomationDailyNewsSourcesFormState>) => void;
  onCreatePreset: (key: AutomationPresetKey, config?: DailyNewsSourcesConfig) => void;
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

function normalizeDailyNewsSourcesConfig(
  form: AutomationDailyNewsSourcesFormState,
): DailyNewsSourcesConfig {
  return {
    searchAcrossWeb: form.searchAcrossWeb,
    siteUrls: form.siteUrlsText
      .split(/\r?\n|,/)
      .map((value) => value.trim())
      .filter(Boolean),
  };
}

export function renderAutomations(props: AutomationsProps) {
  const agents = props.agentsList?.agents ?? [];
  const selectedAgentId = props.selectedAgentId ?? props.agentsList?.defaultId ?? agents[0]?.id ?? null;
  const agentJobs = selectedAgentId
    ? props.cronJobs.filter((job) => job.agentId === selectedAgentId)
    : [];
  const runsJobIds = new Set(agentJobs.map((job) => job.id));
  const agentRuns = props.cronRuns.filter((entry) => runsJobIds.has(entry.jobId));
  const presetJobs = new Map<AutomationPresetKey, CronJob>();
  for (const job of agentJobs) {
    const presetKey = resolveAutomationPresetKeyFromCronJob(job);
    if (presetKey && !presetJobs.has(presetKey)) {
      presetJobs.set(presetKey, job);
    }
  }

  if (props.automationView === "index") {
    return html`
      <div class="automations-page">
        <section class="ov-panel">
          <div class="ov-panel__head">
            <div class="ov-panel__heading">
              <h3 class="ov-panel__title">Automation Library</h3>
              <div class="ov-panel__sub">
                Choose the automation system you want to manage. More sections can be added here
                later.
              </div>
            </div>
            <label class="field automations-page__agent-select">
              <span>Agent</span>
              <select
                .value=${selectedAgentId ?? ""}
                ?disabled=${agents.length <= 1}
                @change=${(event: Event) => {
                  const next = (event.target as HTMLSelectElement).value;
                  if (next) {
                    props.onSelectAgent(next);
                  }
                }}
              >
                ${agents.map(
                  (agent) => html`<option value=${agent.id}>${agent.name || agent.id}</option>`,
                )}
              </select>
            </label>
          </div>

          ${props.automationLocked
            ? html`
                <div class="callout warn" style="margin: 0 0 18px 0;">
                  Automations are paused until this account has credits again.
                </div>
              `
            : nothing}

          <div class="automation-system-grid">
            <button class="automation-system-card" @click=${props.onOpenCronWorkspace}>
              <div class="automation-system-card__top">
                <span class="automation-system-card__eyebrow">Available now</span>
                <span class="ov-status-pill ov-status-pill--off">1 system</span>
              </div>
              <h4 class="automation-system-card__title">Cron Jobs</h4>
              <p class="automation-system-card__description">
                Scheduled runs, preset automations, and delivery history for the selected agent.
              </p>
              <div class="automation-system-card__meta">
                <span>${agentJobs.length} jobs</span>
                <span>${agentRuns.length} recent runs</span>
              </div>
            </button>
          </div>
        </section>
      </div>
    `;
  }

  return html`
    <div class="automations-page">
      <section class="ov-panel">
        <div class="ov-panel__head">
          <div class="ov-panel__heading">
            <div class="automations-page__backline">
              <button class="btn btn--sm" @click=${props.onBackToIndex}>Back</button>
              <span class="automations-page__path">Automations / Cron Jobs</span>
            </div>
            <h3 class="ov-panel__title">Cron Jobs</h3>
            <div class="ov-panel__sub">
              Manage schedules and run history for the selected agent. Presets are tucked into
              their own panel so the main workspace stays clean.
            </div>
          </div>
          <label class="field automations-page__agent-select">
            <span>Agent</span>
            <select
              .value=${selectedAgentId ?? ""}
              ?disabled=${agents.length <= 1}
              @change=${(event: Event) => {
                const next = (event.target as HTMLSelectElement).value;
                if (next) {
                  props.onSelectAgent(next);
                }
              }}
            >
              ${agents.map(
                (agent) => html`<option value=${agent.id}>${agent.name || agent.id}</option>`,
              )}
            </select>
          </label>
        </div>

        ${props.automationLocked
          ? html`
              <div class="callout warn" style="margin: 0 0 18px 0;">
                Automations are paused until this account has credits again.
              </div>
            `
          : nothing}
      </section>

      ${selectedAgentId
        ? html`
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
                  <div class="card-sub">Create one of the built-in automations for this agent.</div>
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
                  const isDailyNews = preset.key === "daily-news-summary";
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
                      ${isDailyNews
                        ? html`
                            <div class="automation-preset-card__settings">
                              <div class="automation-preset-card__settings-title">News sources</div>
                              <label class="field checkbox cron-checkbox">
                                <input
                                  type="checkbox"
                                  .checked=${props.dailyNewsSources.searchAcrossWeb}
                                  @change=${(event: Event) =>
                                    props.onDailyNewsSourcesChange({
                                      searchAcrossWeb: (event.target as HTMLInputElement).checked,
                                    })}
                                />
                                <span class="field-checkbox__label">Search across the web</span>
                                <div class="cron-help">
                                  Use all available web search providers and recent public sources.
                                </div>
                              </label>
                              <label class="field">
                                <span>Preferred websites</span>
                                <textarea
                                  .value=${props.dailyNewsSources.siteUrlsText}
                                  @input=${(event: Event) =>
                                    props.onDailyNewsSourcesChange({
                                      siteUrlsText: (event.target as HTMLTextAreaElement).value,
                                    })}
                                  rows="4"
                                  placeholder="https://www.nytimes.com&#10;https://techcrunch.com&#10;https://www.ft.com"
                                ></textarea>
                                <div class="cron-help">
                                  Add one website per line if you want the briefing to prioritize
                                  specific publications.
                                </div>
                              </label>
                            </div>
                          `
                        : nothing}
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
                              props.onCreatePreset(
                                preset.key,
                                isDailyNews
                                  ? normalizeDailyNewsSourcesConfig(props.dailyNewsSources)
                                  : undefined,
                              );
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
                  Open the full list of this agent's schedules, edit them, and review their setup.
                </p>
              </button>
            </section>
            <div class="agent-panels">
              ${renderCron({
                ...props.cronProps,
                basePath: props.basePath,
                forcedAgentId: selectedAgentId,
                onOpenPresets: () => openOverlay(PRESETS_OVERLAY_TOGGLE_ID),
                status: props.cronStatus,
                jobs: agentJobs,
                jobsTotal: agentJobs.length,
                form: {
                  ...props.cronProps.form,
                  agentId: selectedAgentId,
                  clearAgent: false,
                },
                runs: agentRuns,
                runsTotal: agentRuns.length,
                agentSuggestions: [selectedAgentId],
                onFormChange: (patch) =>
                  props.cronProps.onFormChange({
                    ...patch,
                    agentId: selectedAgentId,
                    clearAgent: false,
                  }),
              })}
            </div>
          `
        : nothing}
    </div>
  `;
}
