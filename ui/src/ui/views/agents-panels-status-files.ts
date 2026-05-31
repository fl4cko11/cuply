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
import { formatCronSchedule, formatNextRun } from "../presenter.ts";
import type {
  AgentsFilesListResult,
  ChannelAccountSnapshot,
  ChannelsStatusSnapshot,
  CronJob,
  CronStatus,
} from "../types.ts";
import { formatBytes, type AgentContext } from "./agents-utils.ts";
import type { AgentsPanel } from "./agents.types.ts";

type ChannelSummaryEntry = {
  id: string;
  label: string;
  accounts: ChannelAccountSnapshot[];
};

function resolveChannelLabel(snapshot: ChannelsStatusSnapshot, id: string) {
  const meta = snapshot.channelMeta?.find((entry) => entry.id === id);
  if (meta?.label) {
    return meta.label;
  }
  return snapshot.channelLabels?.[id] ?? id;
}

function resolveChannelEntries(snapshot: ChannelsStatusSnapshot | null): ChannelSummaryEntry[] {
  if (!snapshot) {
    return [];
  }
  const ids = new Set<string>();
  for (const id of snapshot.channelOrder ?? []) {
    ids.add(id);
  }
  for (const entry of snapshot.channelMeta ?? []) {
    ids.add(entry.id);
  }
  for (const id of Object.keys(snapshot.channelAccounts ?? {})) {
    ids.add(id);
  }
  const ordered: string[] = [];
  const seed = snapshot.channelOrder?.length ? snapshot.channelOrder : Array.from(ids);
  for (const id of seed) {
    if (!ids.has(id)) {
      continue;
    }
    ordered.push(id);
    ids.delete(id);
  }
  for (const id of ids) {
    ordered.push(id);
  }
  return ordered.map((id) => ({
    id,
    label: resolveChannelLabel(snapshot, id),
    accounts: snapshot.channelAccounts?.[id] ?? [],
  }));
}

type ChannelTone = "ok" | "warn" | "danger" | "off";

function summarizeChannelAccounts(accounts: ChannelAccountSnapshot[]) {
  let connected = 0;
  let configured = 0;
  let enabled = 0;
  for (const account of accounts) {
    const probeOk =
      account.probe && typeof account.probe === "object" && "ok" in account.probe
        ? Boolean((account.probe as { ok?: unknown }).ok)
        : false;
    const isConnected = account.connected === true || account.running === true || probeOk;
    if (isConnected) {
      connected += 1;
    }
    if (account.configured) {
      configured += 1;
    }
    if (account.enabled) {
      enabled += 1;
    }
  }
  return {
    total: accounts.length,
    connected,
    configured,
    enabled,
  };
}

function deriveChannelTone(summary: {
  total: number;
  connected: number;
  configured: number;
  enabled: number;
}): { tone: ChannelTone; label: string } {
  if (summary.total === 0 || summary.configured === 0) {
    return { tone: "off", label: "Not configured" };
  }
  if (summary.connected > 0) {
    return { tone: "ok", label: "Connected" };
  }
  if (summary.enabled > 0) {
    return { tone: "warn", label: "Degraded" };
  }
  return { tone: "danger", label: "Offline" };
}

export function renderAgentChannels(params: {
  context: AgentContext;
  configForm: Record<string, unknown> | null;
  snapshot: ChannelsStatusSnapshot | null;
  loading: boolean;
  error: string | null;
  lastSuccess: number | null;
  onRefresh: () => void;
  onSelectPanel: (panel: AgentsPanel) => void;
}) {
  const entries = resolveChannelEntries(params.snapshot);
  const lastSuccessLabel = params.lastSuccess
    ? formatRelativeTimestamp(params.lastSuccess)
    : "never";

  return html`
    <div class="agent-panels">
      <section class="ov-panel">
        <div class="ov-panel__head">
          <div class="ov-panel__heading">
            <h3 class="ov-panel__title">Channels</h3>
            <div class="ov-panel__sub">
              Messaging channels available to this agent. Last refresh: ${lastSuccessLabel}.
            </div>
          </div>
          <button class="btn btn--sm" ?disabled=${params.loading} @click=${params.onRefresh}>
            ${params.loading ? t("common.refreshing") : t("common.refresh")}
          </button>
        </div>

        ${params.error
          ? html`<div class="callout danger" style="margin: 0;">${params.error}</div>`
          : nothing}
        ${!params.snapshot
          ? html`
              <div class="ov-panel__empty muted">Load channels to see live status.</div>
            `
          : entries.length === 0
            ? html`<div class="ov-panel__empty muted">No channels configured.</div>`
            : html`
                <div class="agent-rows">
                  ${entries.map((entry) => {
                    const summary = summarizeChannelAccounts(entry.accounts);
                    const tone = deriveChannelTone(summary);
                    return html`
                      <div class="agent-channel-row">
                        <span class="ov-status-dot ov-status-dot--${tone.tone}"></span>
                        <div>
                          <span class="agent-channel-row__name">${entry.label}</span>
                          <span class="agent-channel-row__meta" style="margin-left: 8px;"
                            >${entry.id}</span
                          >
                        </div>
                        <span class="agent-channel-row__meta">
                          ${summary.total
                            ? `${summary.connected}/${summary.total}`
                            : "—"}
                        </span>
                        <span class="ov-status-pill ov-status-pill--${tone.tone === "off"
                          ? "warn"
                          : tone.tone}">
                          ${tone.label}
                        </span>
                      </div>
                    `;
                  })}
                </div>
              `}
      </section>
    </div>
  `;
}

function describeNextRun(nextRunAtMs?: number | null): string {
  if (typeof nextRunAtMs !== "number" || !Number.isFinite(nextRunAtMs)) {
    return "—";
  }
  const diff = nextRunAtMs - Date.now();
  if (diff <= 0) {
    return "due now";
  }
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) {
    return "in <1m";
  }
  if (minutes < 60) {
    return `in ${minutes}m`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `in ${hours}h`;
  }
  const days = Math.round(hours / 24);
  return `in ${days}d`;
}

export function renderAgentCron(params: {
  context: AgentContext;
  agentId: string;
  jobs: CronJob[];
  status: CronStatus | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onRunNow: (jobId: string) => void;
  onSelectPanel: (panel: AgentsPanel) => void;
}) {
  const jobs = params.jobs.filter((job) => job.agentId === params.agentId);
  const nextWakeLabel = formatNextRun(params.status?.nextWakeAtMs ?? null);

  return html`
    <div class="agent-panels">
      <section class="ov-panel">
        <div class="ov-panel__head">
          <div class="ov-panel__heading">
            <h3 class="ov-panel__title">Cron jobs</h3>
            <div class="ov-panel__sub">
              ${jobs.length} job${jobs.length === 1 ? "" : "s"} targeting this agent.
              ${params.status?.enabled === false
                ? " Scheduler disabled."
                : params.status
                  ? ` Next wake: ${nextWakeLabel}.`
                  : ""}
            </div>
          </div>
          <button class="btn btn--sm" ?disabled=${params.loading} @click=${params.onRefresh}>
            ${params.loading ? t("common.refreshing") : t("common.refresh")}
          </button>
        </div>

        ${params.error
          ? html`<div class="callout danger" style="margin: 0;">${params.error}</div>`
          : nothing}
        ${jobs.length === 0
          ? html`<div class="ov-panel__empty muted">No jobs assigned to this agent.</div>`
          : html`
              <div class="agent-rows">
                ${jobs.map((job) => {
                  const tone: ChannelTone = job.enabled ? "ok" : "off";
                  const next = describeNextRun(job.nextRunAtMs);
                  return html`
                    <div class="agent-cron-row">
                      <span class="ov-status-dot ov-status-dot--${tone}"></span>
                      <div>
                        <div class="agent-cron-row__name">${job.name}</div>
                        ${job.description
                          ? html`<div class="agent-cron-row__sub">${job.description}</div>`
                          : nothing}
                      </div>
                      <span class="agent-cron-row__cron">${formatCronSchedule(job)}</span>
                      <span class="agent-cron-row__next">${job.enabled ? next : "disabled"}</span>
                      <button
                        class="btn btn--sm"
                        ?disabled=${!job.enabled}
                        @click=${() => params.onRunNow(job.id)}
                      >
                        Run now
                      </button>
                    </div>
                  `;
                })}
              </div>
            `}
      </section>
    </div>
  `;
}

function fileIcon() {
  return icons.fileText;
}

function renderAutomationControls(params: {
  draft: string;
  onDraftChange: (content: string) => void;
}) {
  const parsed = parseAutomationsMarkdown(params.draft);
  if (parsed.definitions.length === 0) {
    return html`
      <div class="callout info" style="margin: 0;">
        Add <span class="mono">## Automation: ...</span> sections to manage automation toggles
        from the UI.
      </div>
    `;
  }
  const enabledSet = new Set(parsed.enabledKeys);
  return html`
    <div class="agent-automations">
      <div class="agent-automations__head">
        <div class="agent-automations__title">Automation toggles</div>
        <div class="agent-automations__sub">
          Updates <span class="mono">Enabled Automations</span> and matching
          <span class="mono">Status:</span> lines in the markdown.
        </div>
      </div>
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
                        <span class="agent-automation-card__warning">Missing section</span>
                      `
                    : nothing}
                </div>
                <div class="agent-automation-card__meta">
                  <span class="mono">${automation.key}</span>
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
                    aria-label=${`Toggle ${automation.title}`}
                    @change=${(e: Event) => {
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
            Toggle automations from <span class="mono">AUTOMATIONS.md</span>. Runtime details stay
            in <span class="mono">TOOLS.md</span> and <span class="mono">HEARTBEAT.md</span>. Saving
            this panel also refreshes managed heartbeat tasks for enabled automations.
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
            @click=${() => {
              params.onSelectFile(fileName);
              params.onSelectPanel("files");
            }}
          >
            ${icons.fileText ?? ""} Open file
          </button>
          <button class="btn btn--sm" ?disabled=${!isDirty} @click=${() => params.onFileReset(fileName)}>
            Reset
          </button>
          <button
            class="btn btn--sm primary"
            ?disabled=${params.agentFileSaving || !isDirty}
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
              Load the agent workspace files to manage automations.
            </div>
          `
        : !fileEntry
          ? html`
              <div class="callout info" style="margin: 0;">
                <span class="mono">AUTOMATIONS.md</span> is not in the workspace file list yet.
              </div>
            `
          : !hasLoadedContent && !params.agentFilesLoading
            ? html`
                <div class="ov-panel__empty muted">
                  Loading automation definitions from
                  <span class="mono">AUTOMATIONS.md</span>…
                </div>
              `
            : html`
                ${fileEntry.missing
                  ? html`
                      <div class="callout info" style="margin: 0;">
                        This file is missing. Saving here will create
                        <span class="mono">AUTOMATIONS.md</span> in the agent workspace.
                      </div>
                    `
                  : nothing}
                <div class="muted mono" style="font-size: 11px;">${fileEntry.path}</div>
                ${renderAutomationControls({
                  draft,
                  onDraftChange: (content) => params.onFileDraftChange(fileName, content),
                })}
              `}
    </section>
  `;
}

export function renderAgentFiles(params: {
  agentId: string;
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

  return html`
    <section class="ov-panel">
      <div class="ov-panel__head">
        <div class="ov-panel__heading">
          <h3 class="ov-panel__title">Files</h3>
          <div class="ov-panel__sub">
            ${list
              ? html`Workspace
                  <span class="mono" style="color: var(--text);">${list.workspace}</span>`
              : "Bootstrap persona, identity, tool, and automation guidance."}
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
              Load the agent workspace files to edit core instructions.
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
                          <span class="agent-files-row__name">${file.name}</span>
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
                          <div class="agent-files-main__title">${activeEntry.name}</div>
                          <div class="agent-files-main__actions">
                            <button
                              class="btn btn--sm"
                              title="Preview rendered markdown"
                              @click=${(e: Event) => {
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
                              ?disabled=${!isDirty}
                              @click=${() => params.onFileReset(activeEntry.name)}
                            >
                              Reset
                            </button>
                            <button
                              class="btn btn--sm primary"
                              ?disabled=${params.agentFileSaving || !isDirty}
                              @click=${() => params.onFileSave(activeEntry.name)}
                            >
                              ${params.agentFileSaving ? "Saving…" : "Save"}
                            </button>
                          </div>
                        </div>
                        ${activeEntry.missing
                          ? html`
                              <div class="callout info" style="margin: 0;">
                                This file is missing. Saving will create it in the agent
                                workspace.
                              </div>
                            `
                          : nothing}
                        <div class="muted mono" style="font-size: 11px;">${activeEntry.path}</div>
                        <textarea
                          class="agent-files-textarea agent-file-textarea"
                          .value=${draft}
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
