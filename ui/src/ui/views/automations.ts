import { html, nothing } from "lit";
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

type AutomationAccent = "lime" | "cyan" | "pink" | "amber";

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
  accent: AutomationAccent;
};

type StoreAutomationEntry = AutomationPreview & {
  presetKey: AutomationPresetKey | null;
  connectedJob: CronJob | null;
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
    accent: "amber",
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
    accent: "lime",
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
    accent: "pink",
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
    accent: "cyan",
  },
};

function ensureDialogOpen(el?: Element | null) {
  if (!(el instanceof HTMLDialogElement) || el.open) {
    return;
  }
  el.showModal();
}

function accentClass(accent: AutomationAccent) {
  return `automation-card--${accent}`;
}

function buildStoreEntries(cronJobs: CronJob[]): StoreAutomationEntry[] {
  const presetJobs = new Map<AutomationPresetKey, CronJob>();
  for (const job of cronJobs) {
    const presetKey = resolveAutomationPresetKeyFromCronJob(job);
    if (presetKey && !presetJobs.has(presetKey)) {
      presetJobs.set(presetKey, job);
    }
  }

  const entries: StoreAutomationEntry[] = [
    {
      id: "custom-cron",
      presetKey: null,
      connectedJob: cronJobs.find((job) => !resolveAutomationPresetKeyFromCronJob(job)) ?? null,
      ...PREVIEW_COPY["custom-cron"],
    },
    ...AUTOMATION_PRESETS.map((preset) => ({
      id: preset.key,
      presetKey: preset.key,
      connectedJob: presetJobs.get(preset.key) ?? null,
      ...PREVIEW_COPY[preset.key],
    })),
  ];

  return entries;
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
      description:
        preview.description ??
        (job.description?.trim() || "Connected automation ready to run on schedule."),
    };
  });
}

function renderAutomationMedia(entry: StoreAutomationEntry) {
  return html`
    <div class="automation-card__media ${accentClass(entry.accent)}">
      <div class="automation-card__orb"></div>
      <div class="automation-card__glow"></div>
      <div class="automation-card__mini-grid">
        ${Array.from({ length: 9 }).map(() => html`<span></span>`)}
      </div>
    </div>
  `;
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
      class="automation-card ${accentClass(entry.accent)}"
      @click=${(event: Event) => {
        const root = (event.currentTarget as HTMLElement).closest(".automations-page");
        const dialog = root?.querySelector<HTMLDialogElement>(
          `[data-automation-preview="${entry.id}"]`,
        );
        ensureDialogOpen(dialog);
      }}
    >
      ${renderAutomationMedia(entry)}
      <div class="automation-card__body">
        <div class="automation-card__top">
          <span class="automation-card__eyebrow">${mode === "connected" ? "Your automation" : entry.eyebrow}</span>
          <span
            class="ov-status-pill ov-status-pill--${connected ? "ok" : "off"} automation-card__status"
          >
            ${connected ? "Connected" : "Available"}
          </span>
        </div>
        <h3 class="automation-card__title">${entry.title}</h3>
        <p class="automation-card__description">${entry.description}</p>
        <div class="automation-card__footer">
          <span class="automation-card__meta">${meta}</span>
          <span class="automation-card__cta">${cta}</span>
        </div>
      </div>
    </button>
  `;
}

function renderAutomationPreviewDialog(params: {
  entry: StoreAutomationEntry;
  automationLocked: boolean;
  onStartCustomInChat: () => void;
  onStartPresetInChat: (key: AutomationPresetKey) => void;
  onStartEditInChat: (job: CronJob) => void;
  onStartCloneInChat: (job: CronJob) => void;
}) {
  const { entry } = params;
  const connectedJob = entry.connectedJob;
  return html`
    <dialog
      class="md-preview-dialog automation-preview-dialog"
      data-automation-preview=${entry.id}
      @click=${(e: Event) => {
        const dialog = e.currentTarget as HTMLDialogElement;
        if (e.target === dialog) {
          dialog.close();
        }
      }}
    >
      <div class="md-preview-dialog__panel automation-preview-dialog__panel">
        <div class="automation-preview-dialog__backline">
          <button
            type="button"
            class="btn btn--sm automation-preview-dialog__back"
            @click=${(e: Event) => {
              (e.currentTarget as HTMLElement).closest("dialog")?.close();
            }}
          >
            Back to marketplace
          </button>
        </div>
        <div class="automation-preview-dialog__hero">
          <div class="automation-preview-dialog__visual ${accentClass(entry.accent)}">
            <div class="automation-preview-dialog__orb"></div>
          </div>
          <div class="automation-preview-dialog__copy">
            <div class="automation-preview-dialog__eyebrow">${entry.eyebrow}</div>
            <h2 class="automation-preview-dialog__title">${entry.title}</h2>
            <div class="automation-preview-dialog__subtitle">${entry.subtitle}</div>
            <div class="automation-preview-dialog__chips">
              ${entry.tags.map((tag) => html`<span class="chip">${tag}</span>`)}
            </div>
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
              ${connectedJob
                ? html`
                    <button
                      type="button"
                      class="btn primary automation-preview-dialog__primary"
                      ?disabled=${params.automationLocked}
                      @click=${() => params.onStartEditInChat(connectedJob)}
                    >
                      Edit in chat
                    </button>
                    <button
                      type="button"
                      class="btn automation-preview-dialog__secondary"
                      ?disabled=${params.automationLocked}
                      @click=${() => params.onStartCloneInChat(connectedJob)}
                    >
                      Clone in chat
                    </button>
                  `
                : entry.presetKey
                  ? html`
                      <button
                        type="button"
                        class="btn primary automation-preview-dialog__primary"
                        ?disabled=${params.automationLocked}
                        @click=${() => params.onStartPresetInChat(entry.presetKey as AutomationPresetKey)}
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
          </div>
        </div>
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
        subtitle: "Connected automations live here. Open one to review it or edit it through chat.",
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
        }),
      )}
    </div>
  `;
}
