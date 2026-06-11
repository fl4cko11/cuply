import { applyPreviewTheme } from "@create-markdown/preview";
import DOMPurify from "dompurify";
import { html, nothing } from "lit";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { marked } from "marked";
import { t } from "../../i18n/index.ts";
import { icons } from "../icons.ts";
import type { AgentsFilesListResult } from "../types.ts";
import {
  renderChannelDetail,
  resolveChannelLabel,
  resolveChannelOrder,
} from "./channels.ts";
import type { ChannelsProps } from "./channels.types.ts";
import { agentLogoUrl, formatBytes } from "./agents-utils.ts";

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
              Open a channel to follow a guided setup, check its status, and save connection
              settings without leaving this screen.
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
                    Follow the setup pipeline, save the required fields, then finish the connection
                    action for this channel.
                  </div>
                </div>
                <div class="md-preview-dialog__actions">
                  <button
                    type="button"
                    class="btn btn--sm"
                    @click=${() => channelsProps.onRefresh(false)}
                  >
                    Refresh
                  </button>
                  <button
                    type="button"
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

const MEMORY_FILE_NAME = "MEMORY.md";
const MEMORY_FACTS_HEADING = "## Memory Graph Facts";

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

function parseMemoryFacts(content: string): string[] {
  const headingIndex = content.indexOf(MEMORY_FACTS_HEADING);
  if (headingIndex < 0) {
    return [];
  }
  return content
    .slice(headingIndex + MEMORY_FACTS_HEADING.length)
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "))
    .map((line) => line.slice(2).trim())
    .filter(Boolean);
}

function graphEdgeStyle(left: string, top: string): string {
  const rootLeft = 50;
  const rootTop = 42;
  const leftValue = Number.parseFloat(left);
  const topValue = Number.parseFloat(top);
  const dx = rootLeft - leftValue;
  const dy = rootTop - topValue;
  const distance = Math.sqrt(dx * dx + dy * dy);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  return `top:${top}; left:${left}; --edge-length:${distance}%; --edge-angle:${angle}deg;`;
}

export function renderAgentFiles(params: {
  agentId: string;
  basePath: string;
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
  onMemoryFactAdd: (fact: string) => void;
}) {
  const list = params.agentFilesList?.agentId === params.agentId ? params.agentFilesList : null;
  const files = list?.files ?? [];
  const visibleFiles = files.filter((file) => file.name !== MEMORY_FILE_NAME);
  const active = params.agentFileActive ?? null;
  const activeEntry =
    active && active !== MEMORY_FILE_NAME
      ? (visibleFiles.find((file) => file.name === active) ?? null)
      : null;
  const baseContent = active ? (params.agentFileContents[active] ?? "") : "";
  const draft = active ? (params.agentFileDrafts[active] ?? baseContent) : "";
  const isDirty = active ? draft !== baseContent : false;
  const activeFileLocked = params.automationLocked && active === "HEARTBEAT.md";
  const memoryContent =
    params.agentFileDrafts[MEMORY_FILE_NAME] ?? params.agentFileContents[MEMORY_FILE_NAME] ?? "";
  const memoryFacts = parseMemoryFacts(memoryContent);
  const graphFacts = memoryFacts.slice(0, 12);
  const graphFiles = visibleFiles.slice(0, 10);

  return html`
    <section class="ov-panel">
      <div class="ov-panel__head">
        <div class="ov-panel__heading">
          <h3 class="ov-panel__title">Files</h3>
          <div class="ov-panel__sub">
            Instructions, notes, and memory files for this assistant.
          </div>
        </div>
                <button
                  type="button"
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
        : visibleFiles.length === 0
          ? html`<div class="ov-panel__empty muted">No files found.</div>`
          : html`
              <div class="agent-files-stack">
                <section class="agent-files-graph">
                  <div class="agent-files-graph__head">
                    <div>
                      <div class="agent-files-graph__eyebrow">Workspace graph</div>
                      <h4 class="agent-files-graph__title">Obsidian-style memory map</h4>
                      <p class="agent-files-graph__sub">
                        Facts you add here are saved into the assistant memory and injected into
                        future chats.
                      </p>
                    </div>
                    <button type="button" class="btn btn--sm" @click=${() => params.onLoadFiles(params.agentId)}>
                      ${icons.refreshCw} Refresh
                    </button>
                  </div>
                  <div class="agent-files-graph__canvas" role="img" aria-label="Assistant memory graph">
                    <div class="agent-files-graph__field">
                      ${graphFiles.map((file, index) => {
                        const positions = [
                          "14% 20%",
                          "30% 12%",
                          "68% 15%",
                          "82% 29%",
                          "77% 58%",
                          "61% 74%",
                          "31% 78%",
                          "15% 62%",
                          "24% 40%",
                          "72% 41%",
                        ];
                        const [left, top] = positions[index % positions.length].split(" ");
                        const sizeLabel = file.missing
                          ? "missing"
                          : file.size != null
                            ? formatBytes(file.size)
                            : describeWorkspaceFile(file.name).summary;
                        return html`
                          <button
                            type="button"
                            class="agent-files-graph__floating agent-files-graph__floating--file ${active === file.name ? "is-active" : ""}"
                            style=${graphEdgeStyle(left, top)}
                            @click=${() => params.onSelectFile(file.name)}
                          >
                            <span class="agent-files-graph__floating-title">${file.name}</span>
                            <span class="agent-files-graph__floating-meta">${sizeLabel}</span>
                          </button>
                        `;
                      })}
                      ${graphFacts.map((fact, index) => {
                        const factPositions = [
                          ["50%", "10%", "0deg"],
                          ["79%", "21%", "58deg"],
                          ["86%", "52%", "92deg"],
                          ["67%", "80%", "140deg"],
                          ["35%", "85%", "200deg"],
                          ["13%", "72%", "234deg"],
                          ["9%", "41%", "272deg"],
                          ["18%", "17%", "318deg"],
                          ["62%", "28%", "34deg"],
                          ["42%", "64%", "178deg"],
                          ["57%", "90%", "164deg"],
                          ["28%", "54%", "220deg"],
                        ];
                        const [left, top, angle] = factPositions[index % factPositions.length];
                        return html`
                          <div
                            class="agent-files-graph__floating agent-files-graph__floating--fact"
                            style=${`${graphEdgeStyle(left, top)} --fact-angle:${angle};`}
                          >
                            <span class="agent-files-graph__floating-fact">${fact}</span>
                          </div>
                        `;
                      })}
                      <div class="agent-files-graph__root-wrap">
                        <div class="agent-files-graph__root-glow"></div>
                        <button type="button" class="agent-files-graph__root">
                          <img
                            class="agent-files-graph__root-logo"
                            src="${agentLogoUrl(params.basePath)}"
                            alt="Lumeris"
                          />
                        </button>
                      </div>
                    </div>
                    <div class="agent-files-graph__composer">
                      <div class="agent-files-graph__composer-label">Remember that:</div>
                      <textarea
                        class="agent-files-graph__composer-input"
                        placeholder="Опишите факт, который Lumeris должен помнить всегда."
                      ></textarea>
                      <button
                        type="button"
                        class="agent-files-graph__composer-submit"
                        @click=${(event: Event) => {
                          const root = (event.currentTarget as HTMLElement).closest(".agent-files-graph__composer");
                          const textarea =
                            root?.querySelector<HTMLTextAreaElement>(".agent-files-graph__composer-input") ?? null;
                          const value = textarea?.value.trim() ?? "";
                          if (!value) {
                            textarea?.focus();
                            return;
                          }
                          params.onMemoryFactAdd(value);
                          if (textarea) {
                            textarea.value = "";
                          }
                        }}
                      >
                        ${icons.arrowUp}
                      </button>
                    </div>
                  </div>
                </section>
                ${activeEntry
                  ? html`<div class="agent-files-main">
                        <div class="agent-files-main__head">
                          <div class="agent-files-main__title-wrap">
                            <div class="agent-files-main__title">${activeEntry.name}</div>
                            <div class="agent-files-main__sub">
                              ${describeWorkspaceFile(activeEntry.name).detail}
                            </div>
                          </div>
                          <div class="agent-files-main__actions">
                            <button
                              type="button"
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
                              type="button"
                              class="btn btn--sm"
                              ?disabled=${activeFileLocked || !isDirty}
                              @click=${() => params.onFileReset(activeEntry.name)}
                            >
                              Reset
                            </button>
                            <button
                              type="button"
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
                                  type="button"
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
                                  type="button"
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
                </div>`
                  : nothing}
              </div>
            `}
    </section>
  `;
}
