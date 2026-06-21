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

const channelIcons: Record<string, TemplateResult> = {
  whatsapp: html`
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#25D366"
        d="M12.04 2C6.63 2 2.25 6.37 2.25 11.77c0 1.72.45 3.39 1.3 4.86L2 22l5.53-1.45a9.73 9.73 0 0 0 4.51 1.14h.01c5.4 0 9.78-4.38 9.78-9.78A9.79 9.79 0 0 0 12.04 2Z"
      />
      <path
        fill="#fff"
        d="M17.44 14.65c-.3-.15-1.8-.88-2.08-.98-.28-.1-.49-.15-.69.15-.2.3-.79.98-.96 1.18-.18.2-.35.22-.65.07-.3-.15-1.28-.47-2.43-1.5-.9-.8-1.51-1.8-1.69-2.1-.18-.3-.02-.46.13-.61.13-.13.3-.35.45-.53.15-.17.2-.3.3-.5.1-.2.05-.38-.02-.53-.08-.15-.69-1.67-.95-2.28-.25-.6-.5-.51-.69-.52h-.58c-.2 0-.53.08-.8.38-.28.3-1.06 1.03-1.06 2.5 0 1.48 1.09 2.9 1.24 3.1.15.2 2.13 3.24 5.15 4.55.72.31 1.28.5 1.71.63.72.23 1.37.2 1.89.12.58-.09 1.8-.73 2.05-1.43.25-.7.25-1.3.17-1.43-.07-.12-.27-.2-.57-.35Z"
      />
    </svg>
  `,
  telegram: html`
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#27A7E7"></circle>
      <path
        fill="#fff"
        d="M17.72 6.77 5.94 11.3c-.8.32-.8.77-.15.97l3.02.94.7 2.24c.09.28.05.39.35.39.23 0 .33-.1.46-.23.08-.08.55-.53 1.07-1.04l2.23 1.65c.4.22.69.11.8-.37l2.01-9.47c.16-.6-.24-.88-.71-.61Z"
      />
    </svg>
  `,
  discord: html`
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="12" fill="#5865F2"></rect>
      <path
        fill="#fff"
        d="M17.53 8.84a12 12 0 0 0-2.98-.92l-.14.28a10.8 10.8 0 0 1 2.61 1.02 9.97 9.97 0 0 0-3.09-.97 10.6 10.6 0 0 0-3.87 0 9.97 9.97 0 0 0-3.1.97 10.8 10.8 0 0 1 2.62-1.02l-.14-.28a12 12 0 0 0-2.99.92c-1.9 2.87-2.41 5.66-2.15 8.41 1.43 1.05 2.81 1.69 4.17 2.11l.9-1.46a7.72 7.72 0 0 1-1.42-.69l.35-.26c2.74 1.28 5.72 1.28 8.43 0l.35.26c-.45.26-.93.49-1.43.69l.91 1.46c1.36-.42 2.74-1.06 4.17-2.11.3-3.18-.5-5.95-2.14-8.41Zm-7.1 6.74c-.82 0-1.49-.75-1.49-1.68 0-.92.66-1.67 1.49-1.67.83 0 1.5.75 1.49 1.67 0 .93-.66 1.68-1.49 1.68Zm5.14 0c-.82 0-1.49-.75-1.49-1.68 0-.92.66-1.67 1.49-1.67.83 0 1.5.75 1.49 1.67 0 .93-.66 1.68-1.49 1.68Z"
      />
    </svg>
  `,
  slack: html`
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="12" fill="#fff"></rect>
      <path fill="#E01E5A" d="M10.23 4a2.23 2.23 0 1 0 0 4.46h2.23V6.23A2.23 2.23 0 0 0 10.23 4Z"></path>
      <path fill="#36C5F0" d="M20 10.23A2.23 2.23 0 0 0 15.54 10v2.23h2.23A2.23 2.23 0 0 0 20 10.23Z"></path>
      <path fill="#2EB67D" d="M13.77 20a2.23 2.23 0 1 0 0-4.46h-2.23v2.23A2.23 2.23 0 0 0 13.77 20Z"></path>
      <path fill="#ECB22E" d="M4 13.77A2.23 2.23 0 0 0 8.46 14v-2.23H6.23A2.23 2.23 0 0 0 4 13.77Z"></path>
      <path fill="#E01E5A" d="M6.23 14a2.23 2.23 0 1 0 4.46 0V8.46H8.46v5.54H6.23Z"></path>
      <path fill="#36C5F0" d="M10 6.23A2.23 2.23 0 1 0 10 10h5.54V7.77H10V6.23Z"></path>
      <path fill="#2EB67D" d="M17.77 10a2.23 2.23 0 1 0-4.46 0v5.54h2.23V10h2.23Z"></path>
      <path fill="#ECB22E" d="M14 17.77A2.23 2.23 0 1 0 14 13.3H8.46v2.23H14v2.24Z"></path>
    </svg>
  `,
  googlechat: icons.messageSquare,
  signal: icons.smartphone,
  imessage: icons.messageSquare,
  nostr: icons.spark,
};

export function renderAgentChannels(params: {
  channelsProps: ChannelsProps;
}) {
  const { channelsProps } = params;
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
              <div class="agent-channel-marketplace__item">
                <span class="agent-channel-marketplace__icon">${row.icon}</span>
                <span class="agent-channel-marketplace__body">
                  <span class="agent-channel-marketplace__name">${row.label}</span>
                  <span class="agent-channel-marketplace__sub">${row.summary}</span>
                  <span class="agent-channel-marketplace__meta">
                    <span class="ov-status-dot ov-status-dot--${row.status}"></span>
                    ${row.count > 1 ? `${row.count} accounts` : row.accountLabel}
                  </span>
                </span>
                <button
                  type="button"
                  class="agent-channel-marketplace__action"
                  aria-label=${row.count > 0 ? `Open ${row.label}` : `Connect ${row.label}`}
                  @click=${(event: Event) => {
                    const root = (event.currentTarget as HTMLElement).closest(".agent-channels-browser");
                    const dialog = root?.querySelector<HTMLDialogElement>(
                      `[data-channel-dialog="${row.id}"]`,
                    );
                    dialog?.showModal();
                  }}
                >
                  <span aria-hidden="true">+</span>
                </button>
              </div>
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
              <div class="md-preview-dialog__header agent-channel-dialog__header">
                <div class="agent-channel-dialog__hero">
                  <span class="agent-channel-dialog__icon">${row.icon}</span>
                  <div class="agent-channel-dialog__title-wrap">
                    <div class="agent-channel-dialog__eyebrow">Channel setup</div>
                    <div class="agent-channel-dialog__title-row">
                      <div class="md-preview-dialog__title agent-channel-dialog__title">
                        ${row.label}
                      </div>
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
                      ${row.summary} Configure it here, save the required fields, then finish the
                      connection action.
                    </div>
                    <div class="agent-channel-dialog__meta">
                      <span>${row.count > 0 ? `${row.count} account${row.count > 1 ? "s" : ""}` : "No accounts yet"}</span>
                      <span>${row.accountLabel}</span>
                    </div>
                  </div>
                </div>
                <div class="md-preview-dialog__actions agent-channel-dialog__actions">
                  <button
                    type="button"
                    class="btn btn--sm agent-channel-dialog__button"
                    @click=${() => channelsProps.onRefresh(false)}
                  >
                    Refresh
                  </button>
                  <button
                    type="button"
                    class="btn btn--sm agent-channel-dialog__button"
                    @click=${(e: Event) => {
                      (e.currentTarget as HTMLElement).closest("dialog")?.close();
                    }}
                  >
                    ${icons.x} Close
                  </button>
                </div>
              </div>
              <div class="md-preview-dialog__body agent-channel-dialog__body">
                <div class="agent-channel-dialog__content-shell">
                  ${renderChannelDetail(row.id, channelsProps)}
                </div>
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
const DEFAULT_MEMORY_PARENT_ID = "root:assistant";
const ADD_MEMORY_BRANCHES_PER_NODE = 2;

let graphDialogMode: "closed" | "file" | "memory" = "closed";
let graphDialogFileName: string | null = null;
let graphDialogDraft = "";
let graphDialogParentId: string | null = null;
let graphDialogParentLabel = "";
let graphDialogFactId: string | null = null;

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

export function replaceMemoryFactContent(content: string, factId: string, nextText: string): string {
  const headingIndex = content.indexOf(MEMORY_FACTS_HEADING);
  if (headingIndex < 0) {
    return content;
  }
  const before = content.slice(0, headingIndex + MEMORY_FACTS_HEADING.length);
  const lines = content.slice(headingIndex + MEMORY_FACTS_HEADING.length).split("\n");
  const normalizedNextText = nextText.trim();
  let factIndex = -1;
  const nextLines = lines.flatMap((line) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("- ")) {
      return [line];
    }
    factIndex += 1;
    if (`fact:${factIndex}` !== factId) {
      return [line];
    }
    if (!normalizedNextText) {
      return [];
    }
    const raw = trimmed.slice(2).trim();
    const match = raw.match(/^@parent\(([^)]+)\)\s+(.+)$/);
    const parentId = match?.[1]?.trim() || DEFAULT_MEMORY_PARENT_ID;
    const indent = line.slice(0, line.indexOf("- "));
    return [`${indent}- ${encodeMemoryFact(parentId, normalizedNextText)}`];
  });
  return `${before}${nextLines.join("\n")}`.replace(/\n{3,}/g, "\n\n");
}

function buildRelationGraph(
  files: Array<{ name: string; size?: number | null; missing?: boolean }>,
  memoryFacts: MemoryFactEntry[],
  rootLabel: string,
) {
  const categories: AgentFilesForceGraphCategory[] = [
    { name: "Workspace" },
    { name: "Files" },
    { name: "Memory" },
  ];
  const nodes: AgentFilesForceGraphNode[] = [
    {
      id: DEFAULT_MEMORY_PARENT_ID,
      name: rootLabel,
      category: 0,
      symbol: "circle",
      symbolSize: 74,
      kind: "root",
      value: "Workspace core",
      itemStyle: {
        color: "#f8f4e8",
        borderColor: "#0e6ba8",
        borderWidth: 3,
      },
      label: { color: "#343434" },
    },
  ];
  const links: AgentFilesForceGraphLink[] = [];
  const nodeIndex = new Map<string, AgentFilesForceGraphNode>();
  nodeIndex.set(DEFAULT_MEMORY_PARENT_ID, nodes[0]);
  const expandableNodeIds: string[] = [];
  const memoryChildrenByParent = new Map<string, number>();

  files.forEach((file) => {
    const fileNode: AgentFilesForceGraphNode = {
      id: `file:${file.name}`,
      name: describeWorkspaceFile(file.name).label,
      category: 1,
      symbol: "roundRect",
      symbolSize: 38,
      kind: "file",
      value: file.missing
        ? "missing"
        : file.size != null
          ? formatBytes(file.size)
          : describeWorkspaceFile(file.name).summary,
      fileName: file.name,
      itemStyle: {
        color: "#dcecff",
        borderColor: "#2f7fc0",
        borderWidth: 2,
      },
      label: { color: "#24384d" },
    };
    nodes.push(fileNode);
    nodeIndex.set(fileNode.id, fileNode);
    expandableNodeIds.push(fileNode.id);
    links.push({ source: DEFAULT_MEMORY_PARENT_ID, target: `file:${file.name}` });
  });

  memoryFacts.slice(0, 18).forEach((fact) => {
    const parentId = nodeIndex.has(fact.parentId) ? fact.parentId : DEFAULT_MEMORY_PARENT_ID;
    memoryChildrenByParent.set(parentId, (memoryChildrenByParent.get(parentId) ?? 0) + 1);
    const factNode: AgentFilesForceGraphNode = {
      id: fact.id,
      name: truncateGraphLabel(fact.text, 22),
      category: 2,
      symbol: "diamond",
      symbolSize: 24,
      kind: "fact",
      value: fact.text,
      fileName: MEMORY_FILE_NAME,
      parentId,
      itemStyle: {
        color: "#fff6dc",
        borderColor: "#c9a24d",
        borderWidth: 1.6,
      },
      label: { color: "#5d4a1f" },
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
        name: "+",
        category: 2,
        symbol: "rect",
        symbolSize: 20,
        kind: "add",
        value: "Create a memory branch from this node.",
        parentId,
        itemStyle: {
          color: "#fffaf0",
          borderColor: "#d4b37a",
          borderWidth: 1.2,
        },
        label: { color: "#8c6d31" },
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
  graphDialogFactId = null;
  requestUpdate();
}

function openGraphFactDialog(
  factId: string,
  factText: string,
  requestUpdate: () => void,
) {
  graphDialogMode = "file";
  graphDialogFileName = MEMORY_FILE_NAME;
  graphDialogDraft = factText;
  graphDialogFactId = factId;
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
  graphDialogFactId = null;
  requestUpdate();
}

function closeGraphDialog(requestUpdate: () => void) {
  graphDialogMode = "closed";
  graphDialogFileName = null;
  graphDialogDraft = "";
  graphDialogParentId = null;
  graphDialogParentLabel = "";
  graphDialogFactId = null;
  requestUpdate();
}

export function renderAgentFiles(params: {
  agentId: string;
  agentLabel?: string;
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
  const visibleFiles = files.filter(
    (file) => file.name !== MEMORY_FILE_NAME && file.name !== "BOOTSTRAP.md",
  );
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
    params.agentLabel?.trim() || "Assistant",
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
          : renderMemoryGraphContent({
              params,
              graph,
              memoryContent,
              dialogBase,
              dialogDraft,
              fileDialogOpen,
              selectedDialogFile,
            })}
    </section>
  `;
}

export function renderAgentMemoryGraph(params: {
  agentId: string;
  agentLabel?: string;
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
  basePath: string;
}) {
  const list = params.agentFilesList?.agentId === params.agentId ? params.agentFilesList : null;
  const files = list?.files ?? [];
  const visibleFiles = files.filter(
    (file) => file.name !== MEMORY_FILE_NAME && file.name !== "BOOTSTRAP.md",
  );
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
    params.agentLabel?.trim() || "Assistant",
  );
  const fileDialogOpen = graphDialogMode === "file" && Boolean(graphDialogFileName);
  const selectedDialogFile = fileDialogOpen ? graphDialogFileName : null;
  const dialogBase =
    selectedDialogFile != null ? params.agentFileContents[selectedDialogFile] ?? "" : "";
  const dialogDraft = fileDialogOpen ? graphDialogDraft : "";

  if (params.agentFilesError) {
    return html`<div class="callout danger" style="margin: 0;">${params.agentFilesError}</div>`;
  }
  if (!list) {
    return html`
      <div class="ov-panel">
        <div class="ov-panel__empty muted">Load assistant files to build the memory graph.</div>
      </div>
    `;
  }
  if (visibleFiles.length === 0) {
    return html`
      <div class="ov-panel">
        <div class="ov-panel__empty muted">No workspace files found yet.</div>
      </div>
    `;
  }
  return renderMemoryGraphContent({
    params,
    graph,
    memoryContent,
    dialogBase,
    dialogDraft,
    fileDialogOpen,
    selectedDialogFile,
  });
}

function renderMemoryGraphContent(params: {
  params: {
    agentId: string;
    agentLabel?: string;
    automationLocked: boolean;
    agentFileContents: Record<string, string>;
    agentFileDrafts: Record<string, string>;
    onSelectFile: (name: string) => void;
    onFileDraftChange: (name: string, content: string) => void;
    onFileSave: (name: string) => void;
    onMemoryFactAdd: (fact: string) => void;
    onRequestUpdate: () => void;
  };
  graph: {
    nodes: AgentFilesForceGraphNode[];
    links: AgentFilesForceGraphLink[];
    categories: AgentFilesForceGraphCategory[];
  };
  memoryContent: string;
  dialogBase: string;
  dialogDraft: string;
  fileDialogOpen: boolean;
  selectedDialogFile: string | null;
}) {
  const { graph, memoryContent, dialogBase, dialogDraft, fileDialogOpen, selectedDialogFile } = params;
  const selectedMemoryFact =
    graphDialogFactId != null
      ? parseMemoryFacts(memoryContent).find((entry) => entry.id === graphDialogFactId) ?? null
      : null;
  const effectiveDialogBase = selectedMemoryFact?.text ?? dialogBase;
  return html`
    <div class="agent-files-stack">
      <section class="agent-files-graph">
        <div class="agent-files-graph__head">
          <div>
            <div class="agent-files-graph__eyebrow">Workspace graph</div>
            <h4 class="agent-files-graph__title">
              What ${params.params.agentLabel?.trim() || "this assistant"} remembers
            </h4>
            <p class="agent-files-graph__sub">
              Drag nodes to explore the graph. Open any file to edit it, or click a + node to save
              durable context for future chats.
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
                  parentNode?.name ?? (params.params.agentLabel?.trim() || "Assistant"),
                  params.params.onRequestUpdate,
                );
                return;
              }
              if (node.kind === "fact") {
                const fact = parseMemoryFacts(memoryContent).find((entry) => entry.id === node.id);
                if (fact) {
                  openGraphFactDialog(node.id, fact.text, params.params.onRequestUpdate);
                }
                return;
              }
              if (node.kind !== "file" || !node.fileName) {
                return;
              }
              params.params.onSelectFile(node.fileName);
              const nextContent =
                params.params.agentFileDrafts[node.fileName] ??
                params.params.agentFileContents[node.fileName] ??
                "";
              openGraphFileDialog(node.fileName, nextContent, params.params.onRequestUpdate);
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
                  closeGraphDialog(params.params.onRequestUpdate);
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
                          @click=${() => closeGraphDialog(params.params.onRequestUpdate)}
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
                            params.params.onRequestUpdate();
                          }}
                          placeholder=${`Describe the fact ${params.params.agentLabel?.trim() || "this assistant"} should always remember.`}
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
                            params.params.onMemoryFactAdd(encodeMemoryFact(parentId, value));
                            closeGraphDialog(params.params.onRequestUpdate);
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
                              ${graphDialogFactId
                                ? "Edit only the memory note stored on this branch."
                                : describeWorkspaceFile(selectedDialogFile).detail}
                            </div>
                          </div>
                          <div class="md-preview-dialog__actions">
                            <button
                              type="button"
                              class="btn btn--sm"
                              @click=${() => {
                                graphDialogDraft = effectiveDialogBase;
                                params.params.onRequestUpdate();
                              }}
                            >
                              Reset
                            </button>
                            <button
                              type="button"
                              class="btn btn--sm primary"
                              @click=${() => {
                                if (graphDialogFactId) {
                                  const nextMemoryContent = replaceMemoryFactContent(
                                    params.memoryContent,
                                    graphDialogFactId,
                                    graphDialogDraft,
                                  );
                                  params.params.onFileDraftChange(MEMORY_FILE_NAME, nextMemoryContent);
                                  params.params.onFileSave(MEMORY_FILE_NAME);
                                } else {
                                  params.params.onFileDraftChange(selectedDialogFile, graphDialogDraft);
                                  params.params.onFileSave(selectedDialogFile);
                                }
                                closeGraphDialog(params.params.onRequestUpdate);
                              }}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              class="btn btn--sm"
                              @click=${() => closeGraphDialog(params.params.onRequestUpdate)}
                            >
                              ${icons.x} Close
                            </button>
                          </div>
                        </div>
                        <div class="md-preview-dialog__body agent-files-graph-dialog__body">
                          <textarea
                            class="agent-files-textarea agent-files-graph-dialog__textarea"
                            .value=${dialogDraft}
                            ?disabled=${params.params.automationLocked &&
                            selectedDialogFile === "HEARTBEAT.md"}
                            @input=${(e: Event) => {
                              graphDialogDraft = (e.target as HTMLTextAreaElement).value;
                              params.params.onRequestUpdate();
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
  `;
}
