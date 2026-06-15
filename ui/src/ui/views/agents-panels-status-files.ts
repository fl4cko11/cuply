import { html, nothing, type TemplateResult } from "lit";
import { t } from "../../i18n/index.ts";
import { icons } from "../icons.ts";
import type { AgentsFilesListResult } from "../types.ts";
import "../components/agent-files-force-graph.ts";
import type {
  AgentFilesForceGraphCategory,
  AgentFilesForceGraphLink,
  AgentFilesForceGraphNode,
} from "../components/agent-files-force-graph.ts";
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
  const channelIcons: Record<string, TemplateResult> = {
    whatsapp: icons.smartphone,
    telegram: icons.send,
    discord: icons.messageSquare,
    slack: icons.link,
    googlechat: icons.messageSquare,
    signal: icons.smartphone,
    imessage: icons.messageSquare,
    nostr: icons.spark,
  };
  const summaries: Record<string, string> = {
    whatsapp: "Personal messaging, approvals, and recurring updates.",
    telegram: "Fast bot-based conversations and alerts.",
    discord: "Community and direct-message control for the assistant.",
    slack: "Work chat notifications, threads, and team workflows.",
    googlechat: "Google Workspace chat delivery and automation.",
    signal: "Private messaging with a secure delivery path.",
    imessage: "Apple messaging and personal inbox routing.",
    nostr: "Decentralized identity, messages, and profile publishing.",
  };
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
      summary: summaries[id] ?? "Connect this surface and manage its delivery settings here.",
      icon: channelIcons[id] ?? icons.link,
    };
  });

  return html`
    <div class="agent-panels agent-channels-browser">
      <section class="ov-panel">
        <div class="ov-panel__head">
          <div class="ov-panel__heading">
            <h3 class="ov-panel__title">Channels</h3>
            <div class="ov-panel__sub">
              Pick a channel, connect the account, and manage its setup without leaving this page.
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

        <div class="agent-channel-marketplace">
          ${rows.map(
            (row) => html`
              <button
                type="button"
                class="agent-channel-marketplace__item"
                @click=${(event: Event) => {
                  const root = (event.currentTarget as HTMLElement).closest(".agent-channels-browser");
                  const dialog = root?.querySelector<HTMLDialogElement>(
                    `[data-channel-dialog="${row.id}"]`,
                  );
                  dialog?.showModal();
                }}
              >
                <span class="agent-channel-marketplace__icon">${row.icon}</span>
                <span class="agent-channel-marketplace__body">
                  <span class="agent-channel-marketplace__name">${row.label}</span>
                  <span class="agent-channel-marketplace__sub">${row.summary}</span>
                  <span class="agent-channel-marketplace__meta">
                    <span class="ov-status-dot ov-status-dot--${row.status}"></span>
                    ${row.count > 1 ? `${row.count} accounts` : row.accountLabel}
                  </span>
                </span>
                <span class="agent-channel-marketplace__action" aria-hidden="true">
                  ${row.count > 0 ? icons.chevronRight : icons.plus}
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
const DEFAULT_MEMORY_PARENT_ID = "root:lumeris";
const ADD_MEMORY_BRANCHES_PER_NODE = 3;

let graphDialogMode: "closed" | "file" | "memory" = "closed";
let graphDialogFileName: string | null = null;
let graphDialogDraft = "";
let graphDialogParentId: string | null = null;
let graphDialogParentLabel = "";

type MemoryFactEntry = {
  id: string;
  parentId: string;
  text: string;
};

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

function parseMemoryFacts(content: string): MemoryFactEntry[] {
  const headingIndex = content.indexOf(MEMORY_FACTS_HEADING);
  if (headingIndex < 0) {
    return [];
  }
  return content
    .slice(headingIndex + MEMORY_FACTS_HEADING.length)
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "))
    .map((line, index) => {
      const raw = line.slice(2).trim();
      const match = raw.match(/^@parent\(([^)]+)\)\s+(.+)$/);
      return {
        id: `fact:${index}`,
        parentId: match?.[1]?.trim() || DEFAULT_MEMORY_PARENT_ID,
        text: match?.[2]?.trim() || raw,
      };
    })
    .filter((entry) => Boolean(entry.text));
}

function encodeMemoryFact(parentId: string, text: string): string {
  return `@parent(${parentId}) ${text.trim().replace(/\s+/g, " ")}`;
}

function buildRelationGraph(
  files: Array<{ name: string; size?: number | null; missing?: boolean }>,
  memoryFacts: MemoryFactEntry[],
) {
  const categories: AgentFilesForceGraphCategory[] = [
    { name: "Workspace" },
    { name: "Files" },
    { name: "Memory" },
  ];
  const nodes: AgentFilesForceGraphNode[] = [
    {
      id: "root:lumeris",
      name: "Lumeris",
      category: 0,
      symbol: "circle",
      symbolSize: 92,
      kind: "root",
      value: "Workspace core",
      itemStyle: {
        color: "#f3ebdd",
        borderColor: "#8ebfe0",
        borderWidth: 3,
      },
      label: { color: "#f5eee2" },
    },
  ];
  const links: AgentFilesForceGraphLink[] = [];
  const nodeIndex = new Map<string, AgentFilesForceGraphNode>();
  nodeIndex.set("root:lumeris", nodes[0]);
  const expandableNodeIds: string[] = [];
  const memoryChildrenByParent = new Map<string, number>();

  files.forEach((file) => {
    const fileNode: AgentFilesForceGraphNode = {
      id: `file:${file.name}`,
      name: describeWorkspaceFile(file.name).label,
      category: 1,
      symbol: "roundRect",
      symbolSize: 44,
      kind: "file",
      value: file.missing
        ? "missing"
        : file.size != null
          ? formatBytes(file.size)
          : describeWorkspaceFile(file.name).summary,
      fileName: file.name,
      itemStyle: {
        color: "#223244",
        borderColor: "#84b5d6",
        borderWidth: 2,
      },
      label: { color: "#f5eee2" },
    };
    nodes.push(fileNode);
    nodeIndex.set(fileNode.id, fileNode);
    expandableNodeIds.push(fileNode.id);
    links.push({ source: "root:lumeris", target: `file:${file.name}` });
  });

  memoryFacts.slice(0, 18).forEach((fact) => {
    const parentId = nodeIndex.has(fact.parentId) ? fact.parentId : DEFAULT_MEMORY_PARENT_ID;
    memoryChildrenByParent.set(parentId, (memoryChildrenByParent.get(parentId) ?? 0) + 1);
    const factNode: AgentFilesForceGraphNode = {
      id: fact.id,
      name: truncateGraphLabel(fact.text, 22),
      category: 2,
      symbol: "diamond",
      symbolSize: 28,
      kind: "fact",
      value: fact.text,
      fileName: MEMORY_FILE_NAME,
      parentId,
      itemStyle: {
        color: "#3a2a21",
        borderColor: "#dbc6aa",
        borderWidth: 1.6,
      },
      label: { color: "rgba(244, 232, 214, 0.86)" },
    };
    nodes.push(factNode);
    nodeIndex.set(factNode.id, factNode);
    expandableNodeIds.push(factNode.id);
    links.push({ source: parentId, target: fact.id });
  });

  const placeholderParents = [...expandableNodeIds];
  placeholderParents.forEach((parentId) => {
    const remainingBranches = Math.max(
      0,
      ADD_MEMORY_BRANCHES_PER_NODE - (memoryChildrenByParent.get(parentId) ?? 0),
    );
    for (let branch = 1; branch <= remainingBranches; branch += 1) {
      const placeholderId = `add:${parentId}:${branch}`;
      nodes.push({
        id: placeholderId,
        name: "Add memory",
        category: 2,
        symbol: "roundRect",
        symbolSize: 24,
        kind: "add",
        value: "Create a memory branch from this node.",
        parentId,
        itemStyle: {
          color: "#241a14",
          borderColor: "#c8b08f",
          borderWidth: 1.2,
        },
        label: { color: "rgba(244, 232, 214, 0.7)" },
      });
      links.push({ source: parentId, target: placeholderId });
    }
  });

  return { nodes, links, categories };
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

function openGraphMemoryDialogForParent(
  parentId: string,
  parentLabel: string,
  requestUpdate: () => void,
) {
  graphDialogMode = "memory";
  graphDialogFileName = MEMORY_FILE_NAME;
  graphDialogDraft = "";
  graphDialogParentId = parentId;
  graphDialogParentLabel = parentLabel;
  requestUpdate();
}

function closeGraphDialog(requestUpdate: () => void) {
  graphDialogMode = "closed";
  graphDialogFileName = null;
  graphDialogDraft = "";
  graphDialogParentId = null;
  graphDialogParentLabel = "";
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
  const memoryContent =
    params.agentFileDrafts[MEMORY_FILE_NAME] ?? params.agentFileContents[MEMORY_FILE_NAME] ?? "";
  const memoryFacts = parseMemoryFacts(memoryContent);
  const graphFacts = memoryFacts.slice(0, 18);
  const graphFiles = visibleFiles.slice(0, 7);
  const graph = buildRelationGraph(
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
                      <h4 class="agent-files-graph__title">What Lumeris remembers</h4>
                      <p class="agent-files-graph__sub">
                        Open any file to edit it, or click an Add memory branch to save something
                        Lumeris should remember in future chats.
                      </p>
                    </div>
                  </div>
                  <div class="agent-files-graph__canvas" role="img" aria-label="Assistant memory graph">
                    <agent-files-force-graph
                      .nodes=${graph.nodes}
                      .links=${graph.links}
                      .categories=${graph.categories}
                      .onNodeActivate=${(node: AgentFilesForceGraphNode) => {
                        if (node.kind === "add") {
                          const parentNode = graph.nodes.find(
                            (candidate) => candidate.id === (node.parentId ?? DEFAULT_MEMORY_PARENT_ID),
                          );
                          openGraphMemoryDialogForParent(
                            node.parentId ?? DEFAULT_MEMORY_PARENT_ID,
                            parentNode?.name ?? "Lumeris",
                            params.onRequestUpdate,
                          );
                          return;
                        }
                        if (node.kind === "fact") {
                          openGraphFileDialog(
                            MEMORY_FILE_NAME,
                            memoryContent,
                            params.onRequestUpdate,
                          );
                          return;
                        }
                        if (node.kind !== "file" || !node.fileName) {
                          return;
                        }
                        params.onSelectFile(node.fileName);
                        const nextContent =
                          params.agentFileDrafts[node.fileName] ??
                          params.agentFileContents[node.fileName] ??
                          "";
                        openGraphFileDialog(node.fileName, nextContent, params.onRequestUpdate);
                      }}
                    ></agent-files-force-graph>
                  </div>
                </section>
                ${graphDialogMode !== "closed"
                  ? html`
                      <div
                        class="agent-files-graph-dialog"
                        @click=${(e: Event) => {
                          if (e.target === e.currentTarget) {
                            closeGraphDialog(params.onRequestUpdate);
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
                                      Save a fact under ${graphDialogParentLabel || "this node"} in ${MEMORY_FILE_NAME}.
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    class="btn btn--sm"
                                    @click=${() => closeGraphDialog(params.onRequestUpdate)}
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
                                    @click=${() => {
                                      const value = graphDialogDraft.trim();
                                      const parentId = graphDialogParentId ?? DEFAULT_MEMORY_PARENT_ID;
                                      if (!value) {
                                        return;
                                      }
                                      params.onMemoryFactAdd(encodeMemoryFact(parentId, value));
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
                                        @click=${() => {
                                          graphDialogDraft = dialogBase;
                                          params.onRequestUpdate();
                                        }}
                                      >
                                        Reset
                                      </button>
                                      <button
                                        type="button"
                                        class="btn btn--sm primary"
                                        @click=${() => {
                                          params.onFileDraftChange(selectedDialogFile, graphDialogDraft);
                                          params.onFileSave(selectedDialogFile);
                                          closeGraphDialog(params.onRequestUpdate);
                                        }}
                                      >
                                        Save
                                      </button>
                                      <button
                                        type="button"
                                        class="btn btn--sm"
                                        @click=${() => closeGraphDialog(params.onRequestUpdate)}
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
                      </div>
                    `
                  : nothing}
              </div>
            `}
    </section>
  `;
}
