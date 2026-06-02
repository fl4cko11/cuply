import { applyPreviewTheme } from "@create-markdown/preview";
import DOMPurify from "dompurify";
import { html, nothing } from "lit";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { marked } from "marked";
import { t } from "../../i18n/index.ts";
import {
  parseAutomationsMarkdown,
  setAutomationEnabledState,
} from "../automations-markdown.ts";
import { formatRelativeTimestamp } from "../format.ts";
import { icons } from "../icons.ts";
import type {
  AgentsFilesListResult,
  CronRunLogEntry,
} from "../types.ts";
import {
  renderChannelDetail,
  resolveChannelLabel,
  resolveChannelOrder,
} from "./channels.ts";
import type { ChannelsProps } from "./channels.types.ts";
import { renderCron, type CronProps } from "./cron.ts";
import { formatBytes } from "./agents-utils.ts";
import type { AgentsPanel } from "./agents.types.ts";

export function renderAgentChannels(params: {
  channelsProps: ChannelsProps;
}) {
  const { channelsProps } = params;
  const channelOrder = resolveChannelOrder(channelsProps.snapshot);
  const accounts = channelsProps.snapshot?.channelAccounts ?? {};
  const rows = channelOrder.map((id) => {
    const label = resolveChannelLabel(channelsProps.snapshot, id);
    const channelAccounts = accounts[id] ?? [];
    const connected = channelAccounts.some((account) => account.connected === true);
    const active = channelAccounts.some(
      (account) => account.running === true || account.linked === true,
    );
    const broken = channelAccounts.some((account) => Boolean(account.lastError));
    const status: "ok" | "warn" | "danger" | "off" = connected
      ? "ok"
      : active
        ? "warn"
        : broken
          ? "danger"
          : "off";
    const accountLabel =
      channelAccounts.find((account) => account.accountId)?.accountId ??
      channelAccounts[0]?.name ??
      "Not connected yet";
    return {
      id,
      label,
      status,
      count: channelAccounts.length,
      accountLabel,
    };
  });

  return html`
    <div class="agent-panels agent-channels-browser">
      <section class="ov-panel">
        <div class="ov-panel__head">
          <div class="ov-panel__heading">
            <h3 class="ov-panel__title">Channels</h3>
            <div class="ov-panel__sub">
              Open a channel to view its status, connection tools, and settings.
            </div>
          </div>
          <button
            class="btn btn--sm"
            ?disabled=${channelsProps.loading}
            @click=${() => channelsProps.onRefresh(false)}
          >
            ${channelsProps.loading ? "Loading…" : "Refresh"}
          </button>
        </div>

        ${channelsProps.lastError
          ? html`<div class="callout danger" style="margin: 0 0 16px 0;">
              ${channelsProps.lastError}
            </div>`
          : nothing}

        <div class="agent-channels-launcher">
          ${rows.map(
            (row) => html`
              <button
                type="button"
                class="agent-channel-launcher"
                @click=${(event: Event) => {
                  const root = (event.currentTarget as HTMLElement).closest(".agent-channels-browser");
                  const dialog = root?.querySelector<HTMLDialogElement>(
                    `[data-channel-dialog="${row.id}"]`,
                  );
                  dialog?.showModal();
                }}
              >
                <span class="ov-status-dot ov-status-dot--${row.status}"></span>
                <span class="agent-channel-launcher__body">
                  <span class="agent-channel-launcher__name">${row.label}</span>
                  <span class="agent-channel-launcher__sub">
                    ${row.count > 1 ? `${row.count} accounts` : row.accountLabel}
                  </span>
                </span>
                <span class="agent-channel-launcher__meta">
                  ${row.count > 0 ? `${row.count}` : "—"}
                </span>
              </button>
            `,
          )}
        </div>
      </section>

      ${rows.map(
        (row) => html`
          <dialog
            class="md-preview-dialog agent-channel-dialog"
            data-channel-dialog=${row.id}
            @click=${(e: Event) => {
              const dialog = e.currentTarget as HTMLDialogElement;
              if (e.target === dialog) {
                dialog.close();
              }
            }}
          >
            <div class="md-preview-dialog__panel agent-channel-dialog__panel">
              <div class="md-preview-dialog__header">
                <div class="agent-channel-dialog__title-wrap">
                  <div class="agent-channel-dialog__eyebrow">Channel setup</div>
                  <div class="agent-channel-dialog__title-row">
                    <div class="md-preview-dialog__title">${row.label}</div>
                    <span class="ov-status-pill agent-channel-dialog__status ov-status-pill--${row.status === "ok"
                      ? "ok"
                      : row.status === "warn"
                        ? "warn"
                        : row.status === "danger"
                          ? "danger"
                          : "off"}">
                      ${row.status === "ok"
                        ? "Connected"
                        : row.status === "warn"
                          ? "Needs attention"
                          : row.status === "danger"
                            ? "Connection issue"
                            : "Not connected"}
                    </span>
                  </div>
                  <div class="agent-channel-dialog__sub">
                    Connect this channel, check its status, and adjust its settings in one place.
                  </div>
                </div>
                <div class="md-preview-dialog__actions">
                  <button
                    class="btn btn--sm"
                    @click=${() => channelsProps.onRefresh(false)}
                  >
                    Refresh
                  </button>
                  <button
                    class="btn btn--sm"
                    @click=${(e: Event) => {
                      (e.currentTarget as HTMLElement).closest("dialog")?.close();
                    }}
                  >
                    ${icons.x} Close
                  </button>
                </div>
              </div>
              <div class="md-preview-dialog__body agent-channel-dialog__body">
                ${renderChannelDetail(row.id, channelsProps)}
              </div>
            </div>
          </dialog>
        `,
      )}
    </div>
  `;
}

export function renderAgentCron(params: {
  agentId: string;
  cronProps: CronProps;
  runs: CronRunLogEntry[];
}) {
  const jobs = params.cronProps.jobs.filter((job) => job.agentId === params.agentId);
  const jobIds = new Set(jobs.map((job) => job.id));
  const filteredRuns = params.runs.filter((entry) => jobIds.has(entry.jobId));
  const editingJob = params.cronProps.editingJobId
    ? jobs.find((job) => job.id === params.cronProps.editingJobId) ?? null
    : null;

  return html`
    <div class="agent-panels">
      ${renderCron({
        ...params.cronProps,
        forcedAgentId: params.agentId,
        jobs,
        jobsTotal: jobs.length,
        editingJobId: editingJob?.id ?? null,
        form: {
          ...params.cronProps.form,
          agentId: params.agentId,
          clearAgent: false,
        },
        runs: filteredRuns,
        runsTotal: filteredRuns.length,
        agentSuggestions: [params.agentId],
        onFormChange: (patch) =>
          params.cronProps.onFormChange({
            ...patch,
            agentId: params.agentId,
            clearAgent: false,
          }),
      })}
    </div>
  `;
}

function fileIcon() {
  return icons.fileText;
}

type WorkspaceFileGuide = {
  summary: string;
  detail: string;
};

const WORKSPACE_FILE_GUIDES: Record<string, WorkspaceFileGuide> = {
  "AGENTS.md": {
    summary: "Core rules, priorities, and standing instructions for this assistant.",
    detail:
      "This is the assistant's operating manual. It shapes how it should work, what to prioritize, and how to behave in every session.",
  },
  "SOUL.md": {
    summary: "Voice, personality, tone, and conversational style.",
    detail:
      "This file gives the assistant its personality. Use it to define how it should sound, how direct it should be, and what kind of presence it should have.",
  },
  "TOOLS.md": {
    summary: "Notes on how the assistant should use your tools and local setup.",
    detail:
      "This is guidance, not a permissions list. It helps the assistant understand your preferred tool workflows, conventions, and local habits.",
  },
  "IDENTITY.md": {
    summary: "Name, vibe, emoji, and the assistant's public identity.",
    detail:
      "Use this file to define who the assistant is at a glance: its name, style, and the identity details that appear across the workspace.",
  },
  "USER.md": {
    summary: "Who you are, how to address you, and what matters to you.",
    detail:
      "This is the assistant's cheat sheet about you. Put your preferred name, communication style, and any stable personal context here.",
  },
  "HEARTBEAT.md": {
    summary: "Small recurring checklist for background heartbeat runs.",
    detail:
      "This file guides lightweight background check-ins. Keep it short and focused on recurring follow-ups or scheduled checks.",
  },
  "AUTOMATIONS.md": {
    summary: "Recurring automations and whether each one is enabled.",
    detail:
      "This is where scheduled assistant programs live. Each automation can be described here, then turned on or off from the Automations panel.",
  },
  "BOOTSTRAP.md": {
    summary: "One-time first-run setup ritual for a brand-new assistant.",
    detail:
      "This file exists only for first-time setup. Once the assistant has completed its startup ritual, this file is usually no longer needed.",
  },
  "MEMORY.md": {
    summary: "Long-term memory: durable facts, preferences, and decisions.",
    detail:
      "This is the assistant's lasting memory. Use it for things that should still matter later, not just for today's temporary context.",
  },
};

function describeWorkspaceFile(name: string): WorkspaceFileGuide {
  return (
    WORKSPACE_FILE_GUIDES[name] ?? {
      summary: "Workspace file used by this assistant.",
      detail:
        "This file is part of the assistant workspace and can shape its behavior, context, or saved knowledge.",
    }
  );
}

function renderAutomationControls(params: {
  draft: string;
  locked: boolean;
  onDraftChange: (content: string) => void;
}) {
  const parsed = parseAutomationsMarkdown(params.draft);
  if (parsed.definitions.length === 0) {
    return html`
      <div class="callout info" style="margin: 0;">
        Add automation entries to start managing them here.
      </div>
    `;
  }
  const enabledSet = new Set(parsed.enabledKeys);
  return html`
    <div class="agent-automations">
      <div class="agent-automations__head">
        <div class="agent-automations__title">Automations</div>
        <div class="agent-automations__sub">
          Turn scheduled helpers on or off for this assistant.
        </div>
      </div>
      ${params.locked
        ? html`
            <div class="callout warn" style="margin: 0 0 12px 0;">
              Automations are locked until this account has credits again.
            </div>
          `
        : nothing}
      ${parsed.definitions.some((automation) => automation.source === "enabled-list")
        ? html`
            <div class="callout warn" style="margin: 0 0 12px 0;">
              Some automations are only listed as enabled but do not have their own
              <span class="mono">## Automation:</span> section yet.
            </div>
          `
        : nothing}
      <div class="agent-automations__list">
        ${parsed.definitions.map((automation) => {
          const enabled = enabledSet.has(automation.key);
          return html`
            <label class="agent-automation-card ${enabled ? "is-on" : ""}">
              <div class="agent-automation-card__body">
                <div class="agent-automation-card__title-row">
                  <div class="agent-automation-card__title">${automation.title}</div>
                  ${automation.source === "enabled-list"
                    ? html`
                        <span class="agent-automation-card__warning">Needs details</span>
                      `
                    : nothing}
                </div>
                <div class="agent-automation-card__meta">
                  ${automation.frequency ? html`<span>${automation.frequency}</span>` : nothing}
                  ${automation.category ? html`<span>${automation.category}</span>` : nothing}
                </div>
              </div>
              <div class="agent-automation-card__side">
                <span class="ov-status-pill ov-status-pill--${enabled ? "ok" : "warn"}">
                  ${enabled ? "Enabled" : "Disabled"}
                </span>
                <span class="agent-automation-switch">
                  <input
                    class="agent-automation-switch__input"
                    type="checkbox"
                    .checked=${enabled}
                    ?disabled=${params.locked}
                    aria-label=${`Toggle ${automation.title}`}
                    @change=${(e: Event) => {
                      if (params.locked) {
                        return;
                      }
                      const checked = (e.target as HTMLInputElement).checked;
                      params.onDraftChange(
                        setAutomationEnabledState(params.draft, automation.key, checked),
                      );
                    }}
                  />
                  <span class="agent-automation-switch__track">
                    <span class="agent-automation-switch__thumb"></span>
                  </span>
                </span>
              </div>
            </label>
          `;
        })}
      </div>
    </div>
  `;
}

export function renderAgentAutomations(params: {
  agentId: string;
  automationLocked: boolean;
  agentFilesList: AgentsFilesListResult | null;
  agentFilesLoading: boolean;
  agentFilesError: string | null;
  agentFileContents: Record<string, string>;
  agentFileDrafts: Record<string, string>;
  agentFileSaving: boolean;
  onLoadFiles: (agentId: string) => void;
  onSelectFile: (name: string) => void;
  onFileDraftChange: (name: string, content: string) => void;
  onFileReset: (name: string) => void;
  onFileSave: (name: string) => void;
  onSelectPanel: (panel: AgentsPanel) => void;
}) {
  const fileName = "AUTOMATIONS.md";
  const list = params.agentFilesList?.agentId === params.agentId ? params.agentFilesList : null;
  const fileEntry = list?.files.find((file) => file.name === fileName) ?? null;
  const baseContent = params.agentFileContents[fileName] ?? "";
  const hasLoadedContent = Object.hasOwn(params.agentFileContents, fileName);
  const draft = params.agentFileDrafts[fileName] ?? baseContent;
  const isDirty = draft !== baseContent;

  return html`
    <section class="ov-panel">
      <div class="ov-panel__head">
        <div class="ov-panel__heading">
          <h3 class="ov-panel__title">Automations</h3>
          <div class="ov-panel__sub">
            Manage recurring automations for this assistant. Saving also updates the scheduled
            checks behind the scenes.
          </div>
        </div>
        <div class="agent-files-main__actions">
          <button
            class="btn btn--sm"
            ?disabled=${params.agentFilesLoading}
            @click=${() => params.onLoadFiles(params.agentId)}
          >
            ${params.agentFilesLoading ? t("common.loading") : t("common.refresh")}
          </button>
          <button
            class="btn btn--sm"
            ?disabled=${params.automationLocked}
            @click=${() => {
              if (params.automationLocked) {
                return;
              }
              params.onSelectFile(fileName);
              params.onSelectPanel("files");
            }}
          >
            ${icons.fileText ?? ""} Open source
          </button>
          <button
            class="btn btn--sm"
            ?disabled=${params.automationLocked || !isDirty}
            @click=${() => params.onFileReset(fileName)}
          >
            Reset
          </button>
          <button
            class="btn btn--sm primary"
            ?disabled=${params.automationLocked || params.agentFileSaving || !isDirty}
            @click=${() => params.onFileSave(fileName)}
          >
            ${params.agentFileSaving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>

      ${params.agentFilesError
        ? html`<div class="callout danger" style="margin: 0;">${params.agentFilesError}</div>`
        : nothing}
      ${!list
        ? html`
            <div class="ov-panel__empty muted">
              Load assistant files to manage automations.
            </div>
          `
        : !fileEntry
          ? html`
              <div class="callout info" style="margin: 0;">
                Automation settings are not available yet for this assistant.
              </div>
            `
          : !hasLoadedContent && !params.agentFilesLoading
            ? html`
                <div class="ov-panel__empty muted">
                  Loading automation settings…
                </div>
              `
            : html`
                ${fileEntry.missing
                  ? html`
                      <div class="callout info" style="margin: 0;">
                        Automation settings have not been created yet. Saving here will create
                        them automatically.
                      </div>
                    `
                  : nothing}
                ${renderAutomationControls({
                  draft,
                  locked: params.automationLocked,
                  onDraftChange: (content) => params.onFileDraftChange(fileName, content),
                })}
              `}
    </section>
  `;
}

export function renderAgentFiles(params: {
  agentId: string;
  automationLocked: boolean;
  agentFilesList: AgentsFilesListResult | null;
  agentFilesLoading: boolean;
  agentFilesError: string | null;
  agentFileActive: string | null;
  agentFileContents: Record<string, string>;
  agentFileDrafts: Record<string, string>;
  agentFileSaving: boolean;
  onLoadFiles: (agentId: string) => void;
  onSelectFile: (name: string) => void;
  onFileDraftChange: (name: string, content: string) => void;
  onFileReset: (name: string) => void;
  onFileSave: (name: string) => void;
}) {
  const list = params.agentFilesList?.agentId === params.agentId ? params.agentFilesList : null;
  const files = list?.files ?? [];
  const active = params.agentFileActive ?? null;
  const activeEntry = active ? (files.find((file) => file.name === active) ?? null) : null;
  const baseContent = active ? (params.agentFileContents[active] ?? "") : "";
  const draft = active ? (params.agentFileDrafts[active] ?? baseContent) : "";
  const isDirty = active ? draft !== baseContent : false;
  const activeAutomationFile = active === "AUTOMATIONS.md" || active === "HEARTBEAT.md";
  const activeFileLocked = params.automationLocked && activeAutomationFile;

  return html`
    <section class="ov-panel">
      <div class="ov-panel__head">
        <div class="ov-panel__heading">
          <h3 class="ov-panel__title">Files</h3>
          <div class="ov-panel__sub">
            ${list
              ? "Instructions, notes, and automation files for this assistant."
              : "Instructions, notes, and automation files for this assistant."}
          </div>
        </div>
        <button
          class="btn btn--sm"
          ?disabled=${params.agentFilesLoading}
          @click=${() => params.onLoadFiles(params.agentId)}
        >
          ${params.agentFilesLoading ? t("common.loading") : t("common.refresh")}
        </button>
      </div>

      ${params.agentFilesError
        ? html`<div class="callout danger" style="margin: 0;">${params.agentFilesError}</div>`
        : nothing}
      ${!list
        ? html`
            <div class="ov-panel__empty muted">
              Load assistant files to edit instructions.
            </div>
          `
        : files.length === 0
          ? html`<div class="ov-panel__empty muted">No files found.</div>`
          : html`
              <div class="agent-files-split">
                <aside class="agent-files-sidebar">
                  <div class="agent-files-sidebar__title">Files</div>
                  <div class="agent-files-list">
                    ${files.map((file) => {
                      const isActive = active === file.name;
                      const sizeLabel = file.missing
                        ? "missing"
                        : file.size != null
                          ? formatBytes(file.size)
                          : "";
                      return html`
                        <button
                          type="button"
                          class="agent-files-row ${isActive ? "is-active" : ""} ${file.missing
                            ? "is-missing"
                            : ""}"
                          @click=${() => params.onSelectFile(file.name)}
                          title=${file.path}
                        >
                          <span class="agent-files-row__icon">${fileIcon()}</span>
                          <span class="agent-files-row__body">
                            <span class="agent-files-row__name">${file.name}</span>
                            <span class="agent-files-row__desc"
                              >${describeWorkspaceFile(file.name).summary}</span
                            >
                          </span>
                          <span class="agent-files-row__meta">${sizeLabel}</span>
                        </button>
                      `;
                    })}
                  </div>
                </aside>
                <div class="agent-files-main">
                  ${!activeEntry
                    ? html`<div class="ov-panel__empty muted">Select a file to edit.</div>`
                    : html`
                        <div class="agent-files-main__head">
                          <div class="agent-files-main__title-wrap">
                            <div class="agent-files-main__title">${activeEntry.name}</div>
                            <div class="agent-files-main__sub">
                              ${describeWorkspaceFile(activeEntry.name).detail}
                            </div>
                          </div>
                          <div class="agent-files-main__actions">
                            <button
                              class="btn btn--sm"
                              ?disabled=${activeFileLocked}
                              title="Preview rendered markdown"
                              @click=${(e: Event) => {
                                if (activeFileLocked) {
                                  return;
                                }
                                const btn = e.currentTarget as HTMLElement;
                                const dialog = btn.closest(".ov-panel")?.querySelector("dialog");
                                if (dialog) {
                                  (dialog as HTMLDialogElement).showModal();
                                }
                              }}
                            >
                              ${icons.eye ?? ""} Preview
                            </button>
                            <button
                              class="btn btn--sm"
                              ?disabled=${activeFileLocked || !isDirty}
                              @click=${() => params.onFileReset(activeEntry.name)}
                            >
                              Reset
                            </button>
                            <button
                              class="btn btn--sm primary"
                              ?disabled=${activeFileLocked || params.agentFileSaving || !isDirty}
                              @click=${() => params.onFileSave(activeEntry.name)}
                            >
                              ${params.agentFileSaving ? "Saving…" : "Save"}
                            </button>
                          </div>
                        </div>
                        ${activeFileLocked
                          ? html`
                              <div class="callout warn" style="margin: 0;">
                                Automation files are locked until this account has credits again.
                              </div>
                            `
                          : nothing}
                        ${activeEntry.missing
                          ? html`
                              <div class="callout info" style="margin: 0;">
                                This file is missing. Saving will create it in the agent
                                workspace.
                              </div>
                            `
                          : nothing}
                        <textarea
                          class="agent-files-textarea agent-file-textarea"
                          .value=${draft}
                          ?disabled=${activeFileLocked}
                          @input=${(e: Event) =>
                            params.onFileDraftChange(
                              activeEntry.name,
                              (e.target as HTMLTextAreaElement).value,
                            )}
                        ></textarea>
                        <dialog
                          class="md-preview-dialog"
                          @click=${(e: Event) => {
                            const dialog = e.currentTarget as HTMLDialogElement;
                            if (e.target === dialog) {
                              dialog.close();
                            }
                          }}
                          @close=${(e: Event) => {
                            const dialog = e.currentTarget as HTMLElement;
                            dialog
                              .querySelector(".md-preview-dialog__panel")
                              ?.classList.remove("fullscreen");
                          }}
                        >
                          <div class="md-preview-dialog__panel">
                            <div class="md-preview-dialog__header">
                              <div class="md-preview-dialog__title mono">${activeEntry.name}</div>
                              <div class="md-preview-dialog__actions">
                                <button
                                  class="btn btn--sm md-preview-expand-btn"
                                  title="Toggle fullscreen"
                                  @click=${(e: Event) => {
                                    const btn = e.currentTarget as HTMLElement;
                                    const panel = btn.closest(".md-preview-dialog__panel");
                                    if (!panel) {
                                      return;
                                    }
                                    const isFullscreen = panel.classList.toggle("fullscreen");
                                    btn.classList.toggle("is-fullscreen", isFullscreen);
                                  }}
                                >
                                  <span class="when-normal">${icons.maximize} Expand</span
                                  ><span class="when-fullscreen">${icons.minimize} Collapse</span>
                                </button>
                                <button
                                  class="btn btn--sm"
                                  title="Edit file"
                                  @click=${(e: Event) => {
                                    (e.currentTarget as HTMLElement).closest("dialog")?.close();
                                    const textarea = document.querySelector<HTMLElement>(
                                      ".agent-file-textarea",
                                    );
                                    textarea?.focus();
                                  }}
                                >
                                  ${icons.edit} Editor
                                </button>
                                <button
                                  class="btn btn--sm"
                                  @click=${(e: Event) => {
                                    (e.currentTarget as HTMLElement).closest("dialog")?.close();
                                  }}
                                >
                                  ${icons.x} Close
                                </button>
                              </div>
                            </div>
                            <div class="md-preview-dialog__body">
                              ${unsafeHTML(
                                applyPreviewTheme(
                                  marked.parse(draft, { gfm: true, breaks: true }) as string,
                                  { sanitize: (h: string) => DOMPurify.sanitize(h) },
                                ),
                              )}
                            </div>
                          </div>
                        </dialog>
                      `}
                </div>
              </div>
            `}
    </section>
  `;
}
