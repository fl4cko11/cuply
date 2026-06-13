import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation } from "d3-force";
import { html, nothing } from "lit";
import { t } from "../../i18n/index.ts";
import { icons } from "../icons.ts";
import type { AgentsFilesListResult } from "../types.ts";
import {
  renderChannelDetail,
  resolveChannelLabel,
  resolveChannelOrder,
} from "./channels.ts";
import type { ChannelsProps } from "./channels.types.ts";
import { formatBytes } from "./agents-utils.ts";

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
const GRAPH_WIDTH = 1240;
const GRAPH_HEIGHT = 760;

let graphDialogMode: "closed" | "file" | "memory" = "closed";
let graphDialogFileName: string | null = null;
let graphDialogDraft = "";

type WorkspaceFileGuide = {
  label: string;
  summary: string;
  detail: string;
};

const WORKSPACE_FILE_GUIDES: Record<string, WorkspaceFileGuide> = {
  "AGENTS.md": {
    label: "Rules",
    summary: "Core rules, priorities, and standing instructions for this assistant.",
    detail:
      "This is the assistant's operating manual. It shapes how it should work, what to prioritize, and how to behave in every session.",
  },
  "SOUL.md": {
    label: "Voice",
    summary: "Voice, personality, tone, and conversational style.",
    detail:
      "This file gives the assistant its personality. Use it to define how it should sound, how direct it should be, and what kind of presence it should have.",
  },
  "TOOLS.md": {
    label: "Tools",
    summary: "Notes on how the assistant should use your tools and local setup.",
    detail:
      "This is guidance, not a permissions list. It helps the assistant understand your preferred tool workflows, conventions, and local habits.",
  },
  "IDENTITY.md": {
    label: "Identity",
    summary: "Name, vibe, emoji, and the assistant's public identity.",
    detail:
      "Use this file to define who the assistant is at a glance: its name, style, and the identity details that appear across the workspace.",
  },
  "USER.md": {
    label: "User",
    summary: "Who you are, how to address you, and what matters to you.",
    detail:
      "This is the assistant's cheat sheet about you. Put your preferred name, communication style, and any stable personal context here.",
  },
  "HEARTBEAT.md": {
    label: "Rhythm",
    summary: "Small recurring checklist for background heartbeat runs.",
    detail:
      "This file guides lightweight background check-ins. Keep it short and focused on recurring follow-ups or scheduled checks.",
  },
  "BOOTSTRAP.md": {
    label: "Bootstrap",
    summary: "One-time first-run setup ritual for a brand-new assistant.",
    detail:
      "This file exists only for first-time setup. Once the assistant has completed its startup ritual, this file is usually no longer needed.",
  },
  "MEMORY.md": {
    label: "Memory",
    summary: "Long-term memory: durable facts, preferences, and decisions.",
    detail:
      "This is the assistant's lasting memory. Use it for things that should still matter later, not just for today's temporary context.",
  },
};

function describeWorkspaceFile(name: string): WorkspaceFileGuide {
  return (
    WORKSPACE_FILE_GUIDES[name] ?? {
      label: "File",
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

type GraphNodeKind = "root" | "file" | "fact";

type GraphNode = {
  id: string;
  kind: GraphNodeKind;
  label: string;
  subtitle: string;
  icon: unknown;
  color: string;
  radius: number;
  fileName?: string;
  fact?: string;
  fx?: number;
  fy?: number;
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
};

type GraphLink = {
  source: string | GraphNode;
  target: string | GraphNode;
};

function iconForFile(name: string) {
  switch (name) {
    case "AGENTS.md":
      return icons.scrollText;
    case "SOUL.md":
      return icons.brain;
    case "TOOLS.md":
      return icons.wrench;
    case "IDENTITY.md":
      return icons.user;
    case "USER.md":
      return icons.messageSquare;
    case "HEARTBEAT.md":
      return icons.radio;
    case "BOOTSTRAP.md":
      return icons.zap;
    default:
      return icons.fileText;
  }
}

function buildGraphLayout(
  files: Array<{ name: string; size?: number | null; missing?: boolean }>,
  memoryFacts: string[],
) {
  const centerX = GRAPH_WIDTH / 2;
  const centerY = GRAPH_HEIGHT / 2 - 24;
  const nodes: GraphNode[] = [
    {
      id: "root:lumeris",
      kind: "root",
      label: "Lumeris",
      subtitle: "Workspace core",
      icon: icons.spark,
      color: "#8fb8df",
      radius: 56,
      fx: centerX,
      fy: centerY,
      x: centerX,
      y: centerY,
    },
  ];
  const links: GraphLink[] = [];

  files.forEach((file, index) => {
    const angle = (Math.PI * 2 * index) / Math.max(files.length, 1);
    const startRadius = 220 + (index % 3) * 24;
    const x = centerX + Math.cos(angle) * startRadius;
    const y = centerY + Math.sin(angle) * startRadius;
    nodes.push({
      id: `file:${file.name}`,
      kind: "file",
      label: describeWorkspaceFile(file.name).label,
      subtitle: file.missing
        ? "missing"
        : file.size != null
          ? formatBytes(file.size)
          : describeWorkspaceFile(file.name).summary,
      icon: iconForFile(file.name),
      color: "#78a8d7",
      radius: 28,
      fileName: file.name,
      x,
      y,
    });
    links.push({ source: "root:lumeris", target: `file:${file.name}` });
  });

  memoryFacts.slice(0, 10).forEach((fact, index) => {
    const angle = (Math.PI * 2 * index) / Math.max(memoryFacts.length, 1) + Math.PI / 8;
    const startRadius = 320 + (index % 2) * 26;
    const x = centerX + Math.cos(angle) * startRadius;
    const y = centerY + Math.sin(angle) * startRadius;
    nodes.push({
      id: `fact:${index}`,
      kind: "fact",
      label: fact,
      subtitle: "Memory fact",
      icon: icons.spark,
      color: "#c7d2de",
      radius: 12,
      fact,
      fileName: MEMORY_FILE_NAME,
      x,
      y,
    });
    links.push({ source: "root:lumeris", target: `fact:${index}` });
  });

  const simulation = forceSimulation(nodes)
    .force("charge", forceManyBody<GraphNode>().strength((node) => (node.kind === "root" ? -220 : -130)))
    .force("center", forceCenter(centerX, centerY))
    .force(
      "link",
      forceLink<GraphNode, GraphLink>(links)
        .id((node) => node.id)
        .distance((link) => {
          const target = typeof link.target === "string" ? null : link.target;
          return target?.kind === "fact" ? 250 : 210;
        })
        .strength((link) => {
          const target = typeof link.target === "string" ? null : link.target;
          return target?.kind === "fact" ? 0.26 : 0.42;
        }),
    )
    .force("collide", forceCollide<GraphNode>().radius((node) => node.radius + (node.kind === "fact" ? 48 : 74)))
    .stop();

  for (let i = 0; i < 220; i += 1) {
    simulation.tick();
  }

  return { nodes, links };
}

function getNodeCoords(node: GraphNode) {
  return {
    x: Math.max(88, Math.min(GRAPH_WIDTH - 88, node.x ?? GRAPH_WIDTH / 2)),
    y: Math.max(72, Math.min(GRAPH_HEIGHT - 72, node.y ?? GRAPH_HEIGHT / 2)),
  };
}

function truncateGraphLabel(value: string, max = 22): string {
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}

function openGraphFileDialog(
  fileName: string,
  content: string,
  requestUpdate: () => void,
) {
  graphDialogMode = "file";
  graphDialogFileName = fileName;
  graphDialogDraft = content;
  requestUpdate();
}

function openGraphMemoryDialog(requestUpdate: () => void) {
  graphDialogMode = "memory";
  graphDialogFileName = MEMORY_FILE_NAME;
  graphDialogDraft = "";
  requestUpdate();
}

function closeGraphDialog(requestUpdate: () => void) {
  graphDialogMode = "closed";
  graphDialogFileName = null;
  graphDialogDraft = "";
  requestUpdate();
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
  onRequestUpdate: () => void;
}) {
  const list = params.agentFilesList?.agentId === params.agentId ? params.agentFilesList : null;
  const files = list?.files ?? [];
  const visibleFiles = files.filter((file) => file.name !== MEMORY_FILE_NAME);
  const active = params.agentFileActive ?? null;
  const memoryContent =
    params.agentFileDrafts[MEMORY_FILE_NAME] ?? params.agentFileContents[MEMORY_FILE_NAME] ?? "";
  const memoryFacts = parseMemoryFacts(memoryContent);
  const graphFacts = memoryFacts.slice(0, 12);
  const graphFiles = visibleFiles.slice(0, 10);
  const graph = buildGraphLayout(
    graphFiles.map((file) => ({
      name: file.name,
      size: file.size,
      missing: file.missing,
    })),
    graphFacts,
  );
  const fileDialogOpen = graphDialogMode === "file" && Boolean(graphDialogFileName);
  const selectedDialogFile = fileDialogOpen ? graphDialogFileName : null;
  const dialogBase =
    selectedDialogFile != null ? params.agentFileContents[selectedDialogFile] ?? "" : "";
  const dialogDraft = fileDialogOpen ? graphDialogDraft : "";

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
                    <button
                      type="button"
                      class="btn btn--sm"
                      @click=${() => openGraphMemoryDialog(params.onRequestUpdate)}
                    >
                      ${icons.plus} Add node
                    </button>
                  </div>
                  <div class="agent-files-graph__canvas" role="img" aria-label="Assistant memory graph">
                    <svg class="agent-files-graph__svg" viewBox=${`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`}>
                      ${graph.links.map((link) => {
                        const source = link.source as GraphNode;
                        const target = link.target as GraphNode;
                        const a = getNodeCoords(source);
                        const b = getNodeCoords(target);
                        return html`
                          <line
                            class="agent-files-graph__edge agent-files-graph__edge--${target.kind}"
                            x1=${a.x}
                            y1=${a.y}
                            x2=${b.x}
                            y2=${b.y}
                          ></line>
                        `;
                      })}
                      ${graph.nodes.map((node) => {
                        const coords = getNodeCoords(node);
                        if (node.kind === "root") {
                          return html`
                            <g class="agent-files-graph__node agent-files-graph__node--root" transform=${`translate(${coords.x}, ${coords.y})`}>
                              <circle class="agent-files-graph__root-halo" r="74"></circle>
                              <circle class="agent-files-graph__root-core" r="46"></circle>
                              <g class="agent-files-graph__root-icon" transform="translate(-11 -11)">
                                ${node.icon}
                              </g>
                              <text class="agent-files-graph__root-label" x="0" y="78">Lumeris</text>
                            </g>
                          `;
                        }
                        if (node.kind === "fact") {
                          return html`
                            <g
                              class="agent-files-graph__node agent-files-graph__node--fact"
                              transform=${`translate(${coords.x}, ${coords.y})`}
                              @click=${() =>
                                openGraphFileDialog(
                                  MEMORY_FILE_NAME,
                                  memoryContent,
                                  params.onRequestUpdate,
                                )}
                            >
                              <circle class="agent-files-graph__fact-dot" r="6"></circle>
                              <rect class="agent-files-graph__fact-pill-shape" x="16" y="-22" width="190" height="44" rx="22"></rect>
                              <text class="agent-files-graph__fact-pill-text" x="30" y="5">
                                ${truncateGraphLabel(node.label, 24)}
                              </text>
                            </g>
                          `;
                        }
                        return html`
                          <g
                            class="agent-files-graph__node agent-files-graph__node--file ${active === node.fileName ? "is-active" : ""}"
                            transform=${`translate(${coords.x}, ${coords.y})`}
                            @click=${() => {
                              if (!node.fileName) {
                                return;
                              }
                              params.onSelectFile(node.fileName);
                              const nextContent =
                                params.agentFileDrafts[node.fileName] ??
                                params.agentFileContents[node.fileName] ??
                                "";
                              openGraphFileDialog(node.fileName, nextContent, params.onRequestUpdate);
                            }}
                          >
                            <rect class="agent-files-graph__file-card" x="-72" y="-44" width="144" height="88" rx="24"></rect>
                            <circle class="agent-files-graph__file-icon-disc" cx="0" cy="-12" r="16"></circle>
                            <g class="agent-files-graph__file-node-icon" transform="translate(-10 -22)">
                              ${node.icon}
                            </g>
                            <text class="agent-files-graph__file-node-label" x="0" y="24">
                              ${node.label}
                            </text>
                          </g>
                        `;
                      })}
                    </svg>
                  </div>
                </section>
                <dialog
                  class="md-preview-dialog agent-files-graph-dialog"
                  ?open=${graphDialogMode !== "closed"}
                  @click=${(e: Event) => {
                    const dialog = e.currentTarget as HTMLDialogElement;
                    if (e.target === dialog) {
                      closeGraphDialog(params.onRequestUpdate);
                      dialog.close();
                    }
                  }}
                >
                  ${graphDialogMode === "memory"
                    ? html`
                        <div class="md-preview-dialog__panel agent-files-graph-dialog__panel">
                          <div class="md-preview-dialog__header">
                            <div>
                              <div class="md-preview-dialog__title">Add memory node</div>
                              <div class="agent-files-graph__dialog-sub">
                                Save a fact into ${MEMORY_FILE_NAME} for every future chat.
                              </div>
                            </div>
                            <button
                              type="button"
                              class="btn btn--sm"
                              @click=${(e: Event) => {
                                (e.currentTarget as HTMLElement).closest("dialog")?.close();
                                closeGraphDialog(params.onRequestUpdate);
                              }}
                            >
                              ${icons.x} Close
                            </button>
                          </div>
                          <div class="md-preview-dialog__body agent-files-graph-dialog__body">
                            <textarea
                              class="agent-files-textarea agent-files-graph-dialog__textarea"
                              .value=${graphDialogDraft}
                              @input=${(e: Event) => {
                                graphDialogDraft = (e.target as HTMLTextAreaElement).value;
                                params.onRequestUpdate();
                              }}
                              placeholder="Опишите факт, который Lumeris должен помнить всегда."
                            ></textarea>
                            <button
                              type="button"
                              class="btn btn--sm primary"
                              @click=${(e: Event) => {
                                const value = graphDialogDraft.trim();
                                if (!value) {
                                  return;
                                }
                                params.onMemoryFactAdd(value);
                                (e.currentTarget as HTMLElement).closest("dialog")?.close();
                                closeGraphDialog(params.onRequestUpdate);
                              }}
                            >
                              Save node
                            </button>
                          </div>
                        </div>
                      `
                    : fileDialogOpen && selectedDialogFile
                      ? html`
                          <div class="md-preview-dialog__panel agent-files-graph-dialog__panel">
                            <div class="md-preview-dialog__header">
                              <div>
                                <div class="md-preview-dialog__title mono">${selectedDialogFile}</div>
                                <div class="agent-files-graph__dialog-sub">
                                  ${describeWorkspaceFile(selectedDialogFile).detail}
                                </div>
                              </div>
                              <div class="md-preview-dialog__actions">
                                <button
                                  type="button"
                                  class="btn btn--sm"
                                  @click=${(e: Event) => {
                                    graphDialogDraft = dialogBase;
                                    params.onRequestUpdate();
                                  }}
                                >
                                  Reset
                                </button>
                                <button
                                  type="button"
                                  class="btn btn--sm primary"
                                  @click=${(e: Event) => {
                                    params.onFileDraftChange(selectedDialogFile, graphDialogDraft);
                                    params.onFileSave(selectedDialogFile);
                                    (e.currentTarget as HTMLElement).closest("dialog")?.close();
                                    closeGraphDialog(params.onRequestUpdate);
                                  }}
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  class="btn btn--sm"
                                  @click=${(e: Event) => {
                                    (e.currentTarget as HTMLElement).closest("dialog")?.close();
                                    closeGraphDialog(params.onRequestUpdate);
                                  }}
                                >
                                  ${icons.x} Close
                                </button>
                              </div>
                            </div>
                            <div class="md-preview-dialog__body agent-files-graph-dialog__body">
                              <textarea
                                class="agent-files-textarea agent-files-graph-dialog__textarea"
                                .value=${dialogDraft}
                                ?disabled=${params.automationLocked && selectedDialogFile === "HEARTBEAT.md"}
                                @input=${(e: Event) => {
                                  graphDialogDraft = (e.target as HTMLTextAreaElement).value;
                                  params.onRequestUpdate();
                                }}
                              ></textarea>
                            </div>
                          </div>
                        `
                      : nothing}
                </dialog>
              </div>
            `}
    </section>
  `;
}
