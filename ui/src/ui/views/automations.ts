import { html, nothing } from "lit";
import {
  AUTOMATION_PRESETS,
  resolveAutomationPresetKeyFromCronJob,
  type AutomationPresetKey,
} from "../../../../src/shared/automation-presets.js";
import { formatNextRun } from "../presenter.ts";
import type { AgentsListResult, CronJob, CronRunLogEntry, CronStatus } from "../types.ts";
import { renderCron, type CronProps } from "./cron.ts";

export type AutomationsProps = {
  basePath: string;
  loading: boolean;
  automationLocked: boolean;
  agentsList: AgentsListResult | null;
  selectedAgentId: string | null;
  cronStatus: CronStatus | null;
  cronJobs: CronJob[];
  cronRuns: CronRunLogEntry[];
  cronProps: CronProps;
  onSelectAgent: (agentId: string) => void;
  onCreatePreset: (key: AutomationPresetKey) => void;
  onEditPreset: (job: CronJob) => void;
};

export function renderAutomations(props: AutomationsProps) {
  const agents = props.agentsList?.agents ?? [];
  const selectedAgentId = props.selectedAgentId ?? props.agentsList?.defaultId ?? agents[0]?.id ?? null;
  const selectedAgent = selectedAgentId
    ? agents.find((agent) => agent.id === selectedAgentId) ?? null
    : null;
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

  return html`
    <div class="automations-page">
      <section class="ov-panel">
        <div class="ov-panel__head">
          <div class="ov-panel__heading">
            <h3 class="ov-panel__title">Automations</h3>
            <div class="ov-panel__sub">
              Manage your built-in recurring automations and the cron jobs that power them.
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

        ${!selectedAgent
          ? html`<div class="ov-panel__empty muted">No agent selected yet.</div>`
          : html`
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
                          @click=${() =>
                            job ? props.onEditPreset(job) : props.onCreatePreset(preset.key)}
                        >
                          ${job ? "Manage schedule" : "Create schedule"}
                        </button>
                      </div>
                    </section>
                  `;
                })}
              </div>
            `}
      </section>

      ${selectedAgentId
        ? html`
            <div class="agent-panels">
              ${renderCron({
                ...props.cronProps,
                basePath: props.basePath,
                forcedAgentId: selectedAgentId,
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
