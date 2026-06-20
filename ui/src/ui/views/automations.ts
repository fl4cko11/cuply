import { html, nothing } from "lit";
import type { CronJobPatch } from "../../../../src/cron/types.js";
import {
  AUTOMATION_PRESETS,
  resolveAutomationPresetKeyFromCronJob,
  type AutomationPresetKey,
} from "../../../../src/shared/automation-presets.js";
import { formatNextRun } from "../presenter.ts";
import type { AgentsListResult, CronJob, CronRunLogEntry, CronStatus } from "../types.ts";
import type { CronProps } from "./cron.ts";

export type AutomationView =
  | "index"
  | "your-automations"
  | "available-automations"
  | "available-cron-jobs"
  | "your-cron-jobs"
  | "your-cron-runs";

type AutomationPreview = {
  id: string;
  title: string;
  eyebrow: string;
  subtitle: string;
  description: string;
  tags: string[];
  features: string[];
  sampleTitle: string;
  sampleLines: string[];
  stats: {
    usage: string;
    generations: string;
    users: string;
  };
};

type StoreAutomationEntry = AutomationPreview & {
  presetKey: AutomationPresetKey | null;
  connectedJob: CronJob | null;
};

type ConnectedAutomationDraft = {
  name: string;
  description: string;
  enabled: boolean;
  prompt: string;
  scheduleKind: "at" | "every" | "cron";
  scheduleValue: string;
  scheduleTimezone: string;
  deliveryMode: "none" | "announce" | "webhook";
  deliveryChannel: string;
  deliveryTarget: string;
};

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
  onRemoveConnectedAutomation: (job: CronJob) => void;
  onUpdateConnectedAutomation: (job: CronJob, patch: CronJobPatch) => void;
  onPreviewStateChange: () => void;
};

const PREVIEW_COPY: Record<AutomationPresetKey | "custom-cron", Omit<AutomationPreview, "id">> = {
  "custom-cron": {
    title: "Custom Cron Job",
    eyebrow: "Automation",
    subtitle: "Build any recurring workflow from scratch",
    description:
      "Create your own scheduled automation with a custom prompt, delivery, cadence, and agent.",
    tags: ["custom", "schedule", "workflow"],
    features: [
      "Define your own schedule, timezone, and delivery route.",
      "Use any agent prompt instead of a preset workflow.",
      "Clone and iterate without rebuilding the automation from zero.",
    ],
    sampleTitle: "Example output",
    sampleLines: [
      "09:00 Europe/Berlin",
      "Action: check pipeline failures and summarize blockers",
      "Result: one concise update delivered back into chat",
    ],
    stats: {
      usage: "Flexible",
      generations: "Any cadence",
      users: "Manual design",
    },
  },
  "daily-news-summary": {
    title: "Daily News Summary",
    eyebrow: "Research",
    subtitle: "A curated briefing from your chosen sources",
    description:
      "Tracks key stories, removes duplicates, and produces a short business-ready briefing every day.",
    tags: ["briefing", "research", "sources"],
    features: [
      "Summarizes the most relevant stories without noise.",
      "Can prioritize approved publications and industries.",
      "Formats the result into clear takeaways and watch items.",
    ],
    sampleTitle: "Example result",
    sampleLines: [
      "Top stories",
      "1. AI hiring demand jumped across enterprise software.",
      "2. Cloud margins improved at two major vendors this week.",
      "Watch next: model pricing pressure in infrastructure.",
    ],
    stats: {
      usage: "Daily",
      generations: "8 AM brief",
      users: "Exec teams",
    },
  },
  "message-summary": {
    title: "Message Summary",
    eyebrow: "Communication",
    subtitle: "A compact digest from inboxes and chats",
    description:
      "Pulls the important parts from Gmail, Telegram, and similar channels into one concise summary.",
    tags: ["inbox", "digest", "messages"],
    features: [
      "Groups related threads into urgent and important buckets.",
      "Highlights next actions instead of dumping raw messages.",
      "Reduces inbox review time without auto-replying for you.",
    ],
    sampleTitle: "Example result",
    sampleLines: [
      "Urgent messages",
      "Alex: contract review needed before 4 PM.",
      "Waiting on others",
      "Finance: invoice confirmation promised tomorrow morning.",
    ],
    stats: {
      usage: "Evening",
      generations: "Inbox digest",
      users: "Founders",
    },
  },
  "calendar-assistant": {
    title: "Calendar Assistant",
    eyebrow: "Planning",
    subtitle: "Prepare for meetings and spot schedule risks",
    description:
      "Reviews upcoming events, detects conflicts, and suggests meeting prep or rescheduling actions.",
    tags: ["calendar", "meetings", "planning"],
    features: [
      "Flags overlaps, overload, and missing prep buffers.",
      "Surfaces upcoming priorities in one quick sweep.",
      "Helps you act before the day gets messy.",
    ],
    sampleTitle: "Example result",
    sampleLines: [
      "Upcoming priorities",
      "11:00 Product sync needs agenda notes.",
      "Potential conflicts",
      "13:30 and 14:00 blocks leave no transition time.",
    ],
    stats: {
      usage: "Morning",
      generations: "Day prep",
      users: "Operators",
    },
  },
};

let editingConnectedAutomationId: string | null = null;
let connectedAutomationDrafts: Record<string, ConnectedAutomationDraft> = {};

function ensureDialogOpen(el?: Element | null) {
  if (!(el instanceof HTMLDialogElement) || el.open) {
    return;
  }
  el.showModal();
}

function buildStoreEntries(cronJobs: CronJob[]): StoreAutomationEntry[] {
  const presetJobs = new Map<AutomationPresetKey, CronJob>();
  for (const job of cronJobs) {
    const presetKey = resolveAutomationPresetKeyFromCronJob(job);
    if (presetKey && !presetJobs.has(presetKey)) {
      presetJobs.set(presetKey, job);
    }
  }

  return [
    {
      id: "custom-cron",
      presetKey: null,
      connectedJob: null,
      ...PREVIEW_COPY["custom-cron"],
    },
    ...AUTOMATION_PRESETS.map((preset) => ({
      id: preset.key,
      presetKey: preset.key,
      connectedJob: presetJobs.get(preset.key) ?? null,
      ...PREVIEW_COPY[preset.key],
    })),
  ];
}

function buildConnectedEntries(cronJobs: CronJob[]): StoreAutomationEntry[] {
  return cronJobs.map((job, index) => {
    const presetKey = resolveAutomationPresetKeyFromCronJob(job);
    const preview = presetKey ? PREVIEW_COPY[presetKey] : PREVIEW_COPY["custom-cron"];
    return {
      id: `connected-${job.id}-${index}`,
      presetKey,
      connectedJob: job,
      ...preview,
      title: job.name || preview.title,
      subtitle: preview.subtitle,
      description: job.description?.trim() || "Connected automation ready to run on schedule.",
    };
  });
}

function resolvePayloadPrompt(job: CronJob): string {
  return job.payload.kind === "agentTurn" ? job.payload.message : job.payload.text;
}

function resolveScheduleDraft(job: CronJob): Pick<
  ConnectedAutomationDraft,
  "scheduleKind" | "scheduleValue" | "scheduleTimezone"
> {
  if (job.schedule.kind === "at") {
    return {
      scheduleKind: "at",
      scheduleValue: job.schedule.at,
      scheduleTimezone: "",
    };
  }
  if (job.schedule.kind === "every") {
    return {
      scheduleKind: "every",
      scheduleValue: String(Math.max(1, Math.round(job.schedule.everyMs / 60_000))),
      scheduleTimezone: "",
    };
  }
  return {
    scheduleKind: "cron",
    scheduleValue: job.schedule.expr,
    scheduleTimezone: job.schedule.tz ?? "",
  };
}

function ensureConnectedAutomationDraft(job: CronJob): ConnectedAutomationDraft {
  const existing = connectedAutomationDrafts[job.id];
  if (existing) {
    return existing;
  }
  const schedule = resolveScheduleDraft(job);
  const draft: ConnectedAutomationDraft = {
    name: job.name,
    description: job.description ?? "",
    enabled: job.enabled,
    prompt: resolvePayloadPrompt(job),
    scheduleKind: schedule.scheduleKind,
    scheduleValue: schedule.scheduleValue,
    scheduleTimezone: schedule.scheduleTimezone,
    deliveryMode: job.delivery?.mode ?? "none",
    deliveryChannel: job.delivery?.channel ?? "last",
    deliveryTarget: job.delivery?.to ?? "",
  };
  connectedAutomationDrafts[job.id] = draft;
  return draft;
}

function updateConnectedAutomationDraft(
  jobId: string,
  patch: Partial<ConnectedAutomationDraft>,
): ConnectedAutomationDraft {
  const next = {
    ...(connectedAutomationDrafts[jobId] ?? {
      name: "",
      description: "",
      enabled: true,
      prompt: "",
      scheduleKind: "cron" as const,
      scheduleValue: "",
      scheduleTimezone: "",
      deliveryMode: "none" as const,
      deliveryChannel: "last",
      deliveryTarget: "",
    }),
    ...patch,
  };
  connectedAutomationDrafts = {
    ...connectedAutomationDrafts,
    [jobId]: next,
  };
  return next;
}

function resetConnectedAutomationDraft(job: CronJob): ConnectedAutomationDraft {
  delete connectedAutomationDrafts[job.id];
  return ensureConnectedAutomationDraft(job);
}

function buildConnectedAutomationPatch(
  job: CronJob,
  draft: ConnectedAutomationDraft,
): CronJobPatch | null {
  const name = draft.name.trim();
  const prompt = draft.prompt.trim();
  if (!name || !prompt) {
    return null;
  }

  let schedule: CronJobPatch["schedule"];
  if (draft.scheduleKind === "at") {
    const at = draft.scheduleValue.trim();
    if (!at || !Number.isFinite(Date.parse(at))) {
      return null;
    }
    schedule = { kind: "at", at };
  } else if (draft.scheduleKind === "every") {
    const everyMinutes = Number(draft.scheduleValue.trim());
    if (!Number.isFinite(everyMinutes) || everyMinutes <= 0) {
      return null;
    }
    schedule = {
      kind: "every",
      everyMs: Math.round(everyMinutes * 60_000),
    };
  } else {
    const expr = draft.scheduleValue.trim();
    if (!expr) {
      return null;
    }
    schedule = {
      kind: "cron",
      expr,
      ...(draft.scheduleTimezone.trim() ? { tz: draft.scheduleTimezone.trim() } : {}),
    };
  }

  if (draft.deliveryMode === "webhook" && !draft.deliveryTarget.trim()) {
    return null;
  }

  const delivery: CronJobPatch["delivery"] =
    draft.deliveryMode === "none"
      ? { mode: "none" }
      : draft.deliveryMode === "announce"
        ? {
            mode: "announce",
            channel: draft.deliveryChannel.trim() || "last",
            ...(draft.deliveryTarget.trim() ? { to: draft.deliveryTarget.trim() } : {}),
          }
        : {
            mode: "webhook",
            to: draft.deliveryTarget.trim(),
          };

  const payload: CronJobPatch["payload"] =
    job.payload.kind === "agentTurn"
      ? {
          ...job.payload,
          message: prompt,
        }
      : {
          ...job.payload,
          text: prompt,
        };

  return {
    name,
    description: draft.description.trim(),
    enabled: draft.enabled,
    schedule,
    delivery,
    payload,
  };
}

function formatConnectedDelivery(job: CronJob): string {
  const delivery = job.delivery;
  if (!delivery || delivery.mode === "none") {
    return "No automatic delivery";
  }
  if (delivery.mode === "webhook") {
    return delivery.to?.trim() ? `Webhook to ${delivery.to}` : "Webhook delivery";
  }
  const channel = delivery.channel?.trim() || "last channel";
  const target = delivery.to?.trim();
  return target ? `${channel} to ${target}` : `${channel} delivery`;
}

function renderAutomationCard(params: {
  entry: StoreAutomationEntry;
  mode: "connected" | "store";
}) {
  const { entry, mode } = params;
  const connected = entry.connectedJob != null;
  const cta = mode === "connected" ? "Open automation" : connected ? "Open connected" : "Preview";
  const meta =
    mode === "connected" && entry.connectedJob
      ? formatNextRun(entry.connectedJob) ?? "No next run yet"
      : entry.subtitle;
  return html`
    <button
      type="button"
      class="automation-card"
      @click=${(event: Event) => {
        const root = (event.currentTarget as HTMLElement).closest(".automations-page");
        const dialog = root?.querySelector<HTMLDialogElement>(
          `[data-automation-preview="${entry.id}"]`,
        );
        ensureDialogOpen(dialog);
      }}
    >
      <div class="automation-card__body">
        <div class="automation-card__top">
          <span class="automation-card__eyebrow">
            ${mode === "connected" ? "Your automation" : entry.eyebrow}
          </span>
          <span
            class="ov-status-pill ov-status-pill--${connected ? "ok" : "off"} automation-card__status"
          >
            ${connected ? "Connected" : "Available"}
          </span>
        </div>
        <h3 class="automation-card__title">${entry.title}</h3>
        <p class="automation-card__description">${entry.description}</p>
        <div class="automation-card__tags">
          ${entry.tags.map((tag) => html`<span class="chip">${tag}</span>`)}
        </div>
        <div class="automation-card__footer">
          <span class="automation-card__meta">${meta}</span>
          <span class="automation-card__cta">${cta}</span>
        </div>
      </div>
    </button>
  `;
}

function renderConnectedAutomationEditor(params: {
  job: CronJob;
  draft: ConnectedAutomationDraft;
  editing: boolean;
  automationLocked: boolean;
  onStartEditInChat: (job: CronJob) => void;
  onStartCloneInChat: (job: CronJob) => void;
  onRemoveConnectedAutomation: (job: CronJob) => void;
  onUpdateConnectedAutomation: (job: CronJob, patch: CronJobPatch) => void;
  onPreviewStateChange: () => void;
}) {
  const { draft, job } = params;
  return html`
    <div class="automation-preview-dialog__features">
      <div class="automation-preview-dialog__feature">
        <span class="automation-preview-dialog__feature-dot"></span>
        <span>${formatNextRun(job) ?? "No next run scheduled yet"}</span>
      </div>
      <div class="automation-preview-dialog__feature">
        <span class="automation-preview-dialog__feature-dot"></span>
        <span>${formatConnectedDelivery(job)}</span>
      </div>
      <div class="automation-preview-dialog__feature">
        <span class="automation-preview-dialog__feature-dot"></span>
        <span>${draft.enabled ? "Enabled and ready to run" : "Disabled until you turn it back on"}</span>
      </div>
    </div>

    ${params.editing
      ? html`
          <div class="automation-preview-dialog__edit-grid">
            <label class="field">
              <span>Name</span>
              <input
                .value=${draft.name}
                @input=${(event: Event) => {
                  updateConnectedAutomationDraft(job.id, {
                    name: (event.currentTarget as HTMLInputElement).value,
                  });
                }}
              />
            </label>
            <label class="field">
              <span>Description</span>
              <input
                .value=${draft.description}
                @input=${(event: Event) => {
                  updateConnectedAutomationDraft(job.id, {
                    description: (event.currentTarget as HTMLInputElement).value,
                  });
                }}
              />
            </label>
            <div class="field automation-preview-dialog__toggle">
              <span>State</span>
              <label class="field-inline checkbox">
                <input
                  type="checkbox"
                  .checked=${draft.enabled}
                  @change=${(event: Event) => {
                    updateConnectedAutomationDraft(job.id, {
                      enabled: (event.currentTarget as HTMLInputElement).checked,
                    });
                    params.onPreviewStateChange();
                  }}
                />
                <span>Enabled</span>
              </label>
            </div>
            <label class="field" style="grid-column: 1 / -1;">
              <span>Prompt</span>
              <textarea
                rows="6"
                .value=${draft.prompt}
                @input=${(event: Event) => {
                  updateConnectedAutomationDraft(job.id, {
                    prompt: (event.currentTarget as HTMLTextAreaElement).value,
                  });
                }}
              ></textarea>
            </label>
            <label class="field">
              <span>Schedule type</span>
              <select
                .value=${draft.scheduleKind}
                @change=${(event: Event) => {
                  updateConnectedAutomationDraft(job.id, {
                    scheduleKind: (event.currentTarget as HTMLSelectElement)
                      .value as ConnectedAutomationDraft["scheduleKind"],
                  });
                  params.onPreviewStateChange();
                }}
              >
                <option value="cron">Cron</option>
                <option value="every">Every N minutes</option>
                <option value="at">Run once</option>
              </select>
            </label>
            <label class="field">
              <span>
                ${draft.scheduleKind === "cron"
                  ? "Cron expression"
                  : draft.scheduleKind === "every"
                    ? "Minutes"
                    : "ISO datetime"}
              </span>
              <input
                .value=${draft.scheduleValue}
                @input=${(event: Event) => {
                  updateConnectedAutomationDraft(job.id, {
                    scheduleValue: (event.currentTarget as HTMLInputElement).value,
                  });
                }}
              />
            </label>
            ${draft.scheduleKind === "cron"
              ? html`
                  <label class="field">
                    <span>Timezone</span>
                    <input
                      .value=${draft.scheduleTimezone}
                      @input=${(event: Event) => {
                        updateConnectedAutomationDraft(job.id, {
                          scheduleTimezone: (event.currentTarget as HTMLInputElement).value,
                        });
                      }}
                    />
                  </label>
                `
              : nothing}
            <label class="field">
              <span>Delivery</span>
              <select
                .value=${draft.deliveryMode}
                @change=${(event: Event) => {
                  updateConnectedAutomationDraft(job.id, {
                    deliveryMode: (event.currentTarget as HTMLSelectElement)
                      .value as ConnectedAutomationDraft["deliveryMode"],
                  });
                  params.onPreviewStateChange();
                }}
              >
                <option value="none">None</option>
                <option value="announce">Announce</option>
                <option value="webhook">Webhook</option>
              </select>
            </label>
            ${draft.deliveryMode === "announce"
              ? html`
                  <label class="field">
                    <span>Channel</span>
                    <input
                      .value=${draft.deliveryChannel}
                      @input=${(event: Event) => {
                        updateConnectedAutomationDraft(job.id, {
                          deliveryChannel: (event.currentTarget as HTMLInputElement).value,
                        });
                      }}
                    />
                  </label>
                `
              : nothing}
            ${draft.deliveryMode !== "none"
              ? html`
                  <label class="field" style="grid-column: 1 / -1;">
                    <span>${draft.deliveryMode === "webhook" ? "Webhook URL" : "Target"}</span>
                    <input
                      .value=${draft.deliveryTarget}
                      @input=${(event: Event) => {
                        updateConnectedAutomationDraft(job.id, {
                          deliveryTarget: (event.currentTarget as HTMLInputElement).value,
                        });
                      }}
                    />
                  </label>
                `
              : nothing}
          </div>
        `
      : html`
          <div class="automation-preview-dialog__sample">
            <div class="automation-preview-dialog__sample-title">Saved prompt</div>
            <div class="automation-preview-dialog__sample-body">
              <div>${draft.prompt || "No prompt saved yet."}</div>
            </div>
          </div>
        `}

    <div class="automation-preview-dialog__actions">
      ${params.editing
        ? html`
            <button
              type="button"
              class="btn primary automation-preview-dialog__primary"
              ?disabled=${params.automationLocked}
              @click=${() => {
                const patch = buildConnectedAutomationPatch(job, draft);
                if (!patch) {
                  return;
                }
                params.onUpdateConnectedAutomation(job, patch);
                editingConnectedAutomationId = null;
                params.onPreviewStateChange();
              }}
            >
              Save changes
            </button>
            <button
              type="button"
              class="btn automation-preview-dialog__secondary"
              @click=${() => {
                resetConnectedAutomationDraft(job);
                editingConnectedAutomationId = null;
                params.onPreviewStateChange();
              }}
            >
              Cancel
            </button>
          `
        : html`
            <button
              type="button"
              class="btn primary automation-preview-dialog__primary"
              ?disabled=${params.automationLocked}
              @click=${() => {
                editingConnectedAutomationId = job.id;
                params.onPreviewStateChange();
              }}
            >
              Edit here
            </button>
            <button
              type="button"
              class="btn automation-preview-dialog__secondary"
              ?disabled=${params.automationLocked}
              @click=${() => params.onStartEditInChat(job)}
            >
              Edit in chat
            </button>
            <button
              type="button"
              class="btn automation-preview-dialog__secondary"
              ?disabled=${params.automationLocked}
              @click=${() => params.onStartCloneInChat(job)}
            >
              Clone in chat
            </button>
            <button
              type="button"
              class="btn automation-preview-dialog__secondary automation-preview-dialog__danger"
              ?disabled=${params.automationLocked}
              @click=${() => params.onRemoveConnectedAutomation(job)}
            >
              Delete automation
            </button>
          `}
    </div>
  `;
}

function renderAutomationPreviewDialog(params: {
  entry: StoreAutomationEntry;
  automationLocked: boolean;
  onStartCustomInChat: () => void;
  onStartPresetInChat: (key: AutomationPresetKey) => void;
  onStartEditInChat: (job: CronJob) => void;
  onStartCloneInChat: (job: CronJob) => void;
  onRemoveConnectedAutomation: (job: CronJob) => void;
  onUpdateConnectedAutomation: (job: CronJob, patch: CronJobPatch) => void;
  onPreviewStateChange: () => void;
}) {
  const { entry } = params;
  const connectedJob = entry.connectedJob;
  const connectedDraft = connectedJob ? ensureConnectedAutomationDraft(connectedJob) : null;
  const editingConnected = Boolean(connectedJob && editingConnectedAutomationId === connectedJob.id);

  return html`
    <dialog
      class="md-preview-dialog automation-preview-dialog"
      data-automation-preview=${entry.id}
      @click=${(event: Event) => {
        const dialog = event.currentTarget as HTMLDialogElement;
        if (event.target === dialog) {
          dialog.close();
        }
      }}
    >
      <div class="md-preview-dialog__panel automation-preview-dialog__panel">
        <div class="automation-preview-dialog__backline">
          <button
            type="button"
            class="btn btn--sm automation-preview-dialog__back"
            @click=${(event: Event) => {
              (event.currentTarget as HTMLElement).closest("dialog")?.close();
            }}
          >
            Back to marketplace
          </button>
        </div>
        <div class="automation-preview-dialog__hero">
          <div class="automation-preview-dialog__copy">
            <div class="automation-preview-dialog__eyebrow">
              ${connectedJob ? "Your automation" : entry.eyebrow}
            </div>
            <h2 class="automation-preview-dialog__title">
              ${connectedDraft ? connectedDraft.name || entry.title : entry.title}
            </h2>
            <div class="automation-preview-dialog__subtitle">
              ${connectedJob
                ? connectedDraft?.description?.trim() ||
                  "Saved automation configuration for this workspace."
                : entry.subtitle}
            </div>
            <div class="automation-preview-dialog__chips">
              ${entry.tags.map((tag) => html`<span class="chip">${tag}</span>`)}
            </div>

            ${connectedJob && connectedDraft
              ? renderConnectedAutomationEditor({
                  job: connectedJob,
                  draft: connectedDraft,
                  editing: editingConnected,
                  automationLocked: params.automationLocked,
                  onStartEditInChat: params.onStartEditInChat,
                  onStartCloneInChat: params.onStartCloneInChat,
                  onRemoveConnectedAutomation: params.onRemoveConnectedAutomation,
                  onUpdateConnectedAutomation: params.onUpdateConnectedAutomation,
                  onPreviewStateChange: params.onPreviewStateChange,
                })
              : html`
                  <div class="automation-preview-dialog__features">
                    ${entry.features.map(
                      (feature) => html`
                        <div class="automation-preview-dialog__feature">
                          <span class="automation-preview-dialog__feature-dot"></span>
                          <span>${feature}</span>
                        </div>
                      `,
                    )}
                  </div>
                  <div class="automation-preview-dialog__actions">
                    ${entry.presetKey
                      ? html`
                          <button
                            type="button"
                            class="btn primary automation-preview-dialog__primary"
                            ?disabled=${params.automationLocked}
                            @click=${() =>
                              params.onStartPresetInChat(entry.presetKey as AutomationPresetKey)}
                          >
                            Add in chat
                          </button>
                        `
                      : html`
                          <button
                            type="button"
                            class="btn primary automation-preview-dialog__primary"
                            ?disabled=${params.automationLocked}
                            @click=${params.onStartCustomInChat}
                          >
                            Add in chat
                          </button>
                        `}
                  </div>
                `}
          </div>
        </div>

        ${connectedJob
          ? html`
              <div class="automation-preview-dialog__metrics">
                <div class="automation-preview-dialog__metric">
                  <div class="automation-preview-dialog__metric-value">
                    ${connectedDraft?.enabled ? "Active" : "Paused"}
                  </div>
                  <div class="automation-preview-dialog__metric-label">State</div>
                </div>
                <div class="automation-preview-dialog__metric">
                  <div class="automation-preview-dialog__metric-value">
                    ${connectedDraft?.scheduleKind === "every"
                      ? "Every"
                      : connectedDraft?.scheduleKind === "at"
                        ? "Once"
                        : "Cron"}
                  </div>
                  <div class="automation-preview-dialog__metric-label">Schedule</div>
                </div>
                <div class="automation-preview-dialog__metric">
                  <div class="automation-preview-dialog__metric-value">
                    ${connectedDraft?.deliveryMode === "announce"
                      ? "Announce"
                      : connectedDraft?.deliveryMode === "webhook"
                        ? "Webhook"
                        : "None"}
                  </div>
                  <div class="automation-preview-dialog__metric-label">Delivery</div>
                </div>
              </div>
            `
          : html`
              <div class="automation-preview-dialog__metrics">
                <div class="automation-preview-dialog__metric">
                  <div class="automation-preview-dialog__metric-value">${entry.stats.usage}</div>
                  <div class="automation-preview-dialog__metric-label">Usage style</div>
                </div>
                <div class="automation-preview-dialog__metric">
                  <div class="automation-preview-dialog__metric-value">${entry.stats.generations}</div>
                  <div class="automation-preview-dialog__metric-label">Cadence</div>
                </div>
                <div class="automation-preview-dialog__metric">
                  <div class="automation-preview-dialog__metric-value">${entry.stats.users}</div>
                  <div class="automation-preview-dialog__metric-label">Best for</div>
                </div>
              </div>
              <div class="automation-preview-dialog__sample">
                <div class="automation-preview-dialog__sample-title">${entry.sampleTitle}</div>
                <div class="automation-preview-dialog__sample-body">
                  ${entry.sampleLines.map((line) => html`<div>${line}</div>`)}
                </div>
              </div>
            `}
      </div>
    </dialog>
  `;
}

function renderSection(params: {
  title: string;
  subtitle: string;
  entries: StoreAutomationEntry[];
  mode: "connected" | "store";
  emptyText?: string;
}) {
  return html`
    <section class="automation-market-section">
      <div class="automation-market-section__head">
        <div class="automation-market-section__title">${params.title}</div>
        <div class="automation-market-section__sub">${params.subtitle}</div>
      </div>
      ${params.entries.length === 0
        ? html`
            <div class="automation-market-empty">
              <div class="automation-market-empty__title">${params.emptyText ?? "Nothing here yet."}</div>
            </div>
          `
        : html`
            <div class="automation-market-grid automation-market-grid--${params.mode}">
              ${params.entries.map((entry) => renderAutomationCard({ entry, mode: params.mode }))}
            </div>
          `}
    </section>
  `;
}

export function renderAutomations(props: AutomationsProps) {
  const storeEntries = buildStoreEntries(props.cronJobs);
  const connectedEntries = buildConnectedEntries(props.cronJobs);
  const previewEntries = [...storeEntries, ...connectedEntries];

  return html`
    <div class="automations-page automation-marketplace">
      ${props.automationLocked
        ? html`
            <div class="callout warn">
              Automations are paused until this account has credits again.
            </div>
          `
        : nothing}

      ${renderSection({
        title: "Your Automations",
        subtitle: "Connected automations live here. Open one to review it or edit it directly.",
        entries: connectedEntries,
        mode: "connected",
        emptyText: "Add your first automation from the Automations Store below.",
      })}

      ${renderSection({
        title: "Automations Store",
        subtitle: "Browse available automations, preview how they work, then add them through chat.",
        entries: storeEntries,
        mode: "store",
      })}

      ${previewEntries.map((entry) =>
        renderAutomationPreviewDialog({
          entry,
          automationLocked: props.automationLocked,
          onStartCustomInChat: props.onStartCustomInChat,
          onStartPresetInChat: props.onStartPresetInChat,
          onStartEditInChat: props.onStartEditInChat,
          onStartCloneInChat: props.onStartCloneInChat,
          onRemoveConnectedAutomation: props.onRemoveConnectedAutomation,
          onUpdateConnectedAutomation: props.onUpdateConnectedAutomation,
          onPreviewStateChange: props.onPreviewStateChange,
        }),
      )}
    </div>
  `;
}
