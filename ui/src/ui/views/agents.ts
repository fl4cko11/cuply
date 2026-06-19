import { html, nothing } from "lit";
import { t } from "../../i18n/index.ts";
import { icons } from "../icons.ts";
import type {
  AgentIdentityResult,
  AgentsFilesListResult,
  AgentsListResult,
  ChannelsStatusSnapshot,
  GatewayAgentRow,
  ModelCatalogEntry,
  SkillStatusReport,
  ToolsCatalogResult,
  ToolsEffectiveResult,
} from "../types.ts";
import {
  renderAgentFiles,
  renderAgentMemoryGraph,
  renderAgentChannels,
} from "./agents-panels-status-files.ts";
export type { AgentsPanel } from "./agents.types.ts";
import { renderAgentTools, renderAgentSkills } from "./agents-panels-tools-skills.ts";
import type { ChannelsProps } from "./channels.types.ts";
import { isUserVisibleSkill } from "./skills-shared.ts";
import {
  agentAvatarHue,
  normalizeAgentLabel,
  resolveAgentEmoji,
  resolveModelLabel,
} from "./agents-utils.ts";
import type { AgentsPanel } from "./agents.types.ts";

export type ConfigState = {
  form: Record<string, unknown> | null;
  loading: boolean;
  saving: boolean;
  dirty: boolean;
};

export type ChannelsState = {
  snapshot: ChannelsStatusSnapshot | null;
  loading: boolean;
  error: string | null;
  lastSuccess: number | null;
  ui: ChannelsProps;
};

export type AgentFilesState = {
  list: AgentsFilesListResult | null;
  loading: boolean;
  error: string | null;
  active: string | null;
  contents: Record<string, string>;
  drafts: Record<string, string>;
  saving: boolean;
};

export type AgentSkillsState = {
  report: SkillStatusReport | null;
  loading: boolean;
  error: string | null;
  agentId: string | null;
  filter: string;
  clawhubQuery: string;
  clawhubResults: import("../controllers/skills.ts").ClawHubSearchResult[] | null;
  clawhubSearchLoading: boolean;
  clawhubSearchError: string | null;
  clawhubDetail: import("../controllers/skills.ts").ClawHubSkillDetail | null;
  clawhubDetailSlug: string | null;
  clawhubDetailLoading: boolean;
  clawhubDetailError: string | null;
  clawhubInstallSlug: string | null;
  clawhubInstallMessage: { kind: "success" | "error"; text: string } | null;
};

export type ToolsCatalogState = {
  loading: boolean;
  error: string | null;
  result: ToolsCatalogResult | null;
};

export type ToolsEffectiveState = {
  loading: boolean;
  error: string | null;
  result: ToolsEffectiveResult | null;
};

export type AgentsProps = {
  basePath: string;
  loading: boolean;
  error: string | null;
  automationLocked: boolean;
  agentsList: AgentsListResult | null;
  selectedAgentId: string | null;
  activePanel: AgentsPanel;
  config: ConfigState;
  channels: ChannelsState;
  agentFiles: AgentFilesState;
  agentIdentityLoading: boolean;
  agentIdentityError: string | null;
  agentIdentityById: Record<string, AgentIdentityResult>;
  agentSkills: AgentSkillsState;
  toolsCatalog: ToolsCatalogState;
  toolsEffective: ToolsEffectiveState;
  defaultSwitchingAgentId: string | null;
  runtimeSessionKey: string;
  runtimeSessionMatchesSelectedAgent: boolean;
  modelCatalog: ModelCatalogEntry[];
  onRefresh: () => void;
  onSelectAgent: (agentId: string) => void;
  onSelectPanel: (panel: AgentsPanel) => void;
  onLoadFiles: (agentId: string) => void;
  onSelectFile: (name: string) => void;
  onFileDraftChange: (name: string, content: string) => void;
  onFileReset: (name: string) => void;
  onFileSave: (name: string) => void;
  onMemoryFactAdd: (fact: string) => void;
  onToolsProfileChange: (agentId: string, profile: string | null, clearAllow: boolean) => void;
  onToolsOverridesChange: (agentId: string, alsoAllow: string[], deny: string[]) => void;
  onConfigReload: () => void;
  onConfigSave: () => void;
  onModelChange: (agentId: string, modelId: string | null) => void;
  onModelFallbacksChange: (agentId: string, fallbacks: string[]) => void;
  onChannelsRefresh: () => void;
  onSkillsFilterChange: (next: string) => void;
  onSkillsRefresh: () => void;
  onAgentSkillToggle: (agentId: string, skillName: string, enabled: boolean) => void;
  onAgentSkillsClear: (agentId: string) => void;
  onAgentSkillsDisableAll: (agentId: string) => void;
  onClawHubQueryChange: (query: string) => void;
  onClawHubDetailOpen: (slug: string) => void;
  onClawHubDetailClose: () => void;
  onClawHubInstall: (slug: string) => void;
  onSetDefault: (agentId: string) => void;
  onRequestUpdate: () => void;
  onDeleteAgent?: (agentId: string) => void;
  onClearAgentSelection?: () => void;
  onCreateAgent?: () => void;
};

function mergeDraftAgents(
  liveAgents: GatewayAgentRow[],
  configForm: Record<string, unknown> | null,
): GatewayAgentRow[] {
  if (!configForm) return liveAgents;
  type DraftEntry = { id?: unknown; name?: unknown };
  const draftList = (configForm as { agents?: { list?: unknown[] } }).agents?.list;
  if (!Array.isArray(draftList)) return liveAgents;
  const knownIds = new Set(liveAgents.map((a) => a.id));
  const drafts: GatewayAgentRow[] = [];
  for (const raw of draftList) {
    if (!raw || typeof raw !== "object") continue;
    const entry = raw as DraftEntry;
    const id = typeof entry.id === "string" ? entry.id.trim() : "";
    if (!id || knownIds.has(id)) continue;
    knownIds.add(id);
    drafts.push({
      id,
      name: typeof entry.name === "string" ? entry.name : id,
    } as GatewayAgentRow);
  }
  return drafts.length > 0 ? [...liveAgents, ...drafts] : liveAgents;
}

export function renderAgents(props: AgentsProps) {
  const liveAgents = props.agentsList?.agents ?? [];
  const agents = mergeDraftAgents(liveAgents, props.config.form);
  const defaultId = props.agentsList?.defaultId ?? null;
  return renderAgentsList(props, agents, defaultId);
}

function resolveWorkspaceAgent(
  agents: GatewayAgentRow[],
  defaultId: string | null,
  selectedId: string | null,
) {
  if (defaultId) {
    const defaultAgent = agents.find((agent) => agent.id === defaultId) ?? null;
    if (defaultAgent) {
      return defaultAgent;
    }
  }
  if (selectedId) {
    const selectedAgent = agents.find((agent) => agent.id === selectedId) ?? null;
    if (selectedAgent) {
      return selectedAgent;
    }
  }
  return agents[0] ?? null;
}

export function renderAgentMemoryWorkspace(props: AgentsProps) {
  const liveAgents = props.agentsList?.agents ?? [];
  const agents = mergeDraftAgents(liveAgents, props.config.form);
  const defaultId = props.agentsList?.defaultId ?? null;
  const selectedAgent = resolveWorkspaceAgent(agents, defaultId, props.selectedAgentId ?? null);
  if (!selectedAgent) {
    return renderAgentWorkspaceEmpty(
      "No default agent yet",
      "Create an agent first, then set it as default to unlock the memory graph.",
    );
  }
  return html`
    <div class="agents-layout">
      ${renderWorkspaceHeader(
        "Memory",
        "Memory stores workspace rules, files, and durable facts for the default agent. Drag nodes to explore, open a node to edit it, or add memory branches for future chats.",
        selectedAgent,
        props.agentIdentityById[selectedAgent.id] ?? null,
        defaultId,
      )}
      <section class="agents-main">
        ${renderAgentMemoryGraph({
          agentId: selectedAgent.id,
          automationLocked: props.automationLocked,
          agentFilesList: props.agentFiles.list,
          agentFilesLoading: props.agentFiles.loading,
          agentFilesError: props.agentFiles.error,
          agentFileActive: props.agentFiles.active,
          agentFileContents: props.agentFiles.contents,
          agentFileDrafts: props.agentFiles.drafts,
          agentFileSaving: props.agentFiles.saving,
          onLoadFiles: props.onLoadFiles,
          onSelectFile: props.onSelectFile,
          onFileDraftChange: props.onFileDraftChange,
          onFileReset: props.onFileReset,
          onFileSave: props.onFileSave,
          onMemoryFactAdd: props.onMemoryFactAdd,
          onRequestUpdate: props.onRequestUpdate,
          basePath: props.basePath,
        })}
      </section>
    </div>
  `;
}

export function renderAgentExtensionsWorkspace(props: AgentsProps) {
  const liveAgents = props.agentsList?.agents ?? [];
  const agents = mergeDraftAgents(liveAgents, props.config.form);
  const defaultId = props.agentsList?.defaultId ?? null;
  const selectedAgent = resolveWorkspaceAgent(agents, defaultId, props.selectedAgentId ?? null);
  if (!selectedAgent) {
    return renderAgentWorkspaceEmpty(
      "No default agent yet",
      "Create an agent first, then set it as default to manage channels, tools, and skills.",
    );
  }
  const selectedSkillCount =
    props.agentSkills.agentId === selectedAgent.id
      ? (props.agentSkills.report?.skills?.filter(isUserVisibleSkill).length ?? null)
      : null;
  const channelEntryCount = props.channels.snapshot
    ? Object.keys(props.channels.snapshot.channelAccounts ?? {}).length
    : null;
  const tabCounts: Record<string, number | null> = {
    files: props.agentFiles.list?.files?.length ?? null,
    skills: selectedSkillCount,
    channels: channelEntryCount,
  };
  const activePanel: AgentsPanel =
    props.activePanel === "files" ? "channels" : props.activePanel;

  return html`
    <div class="agents-layout">
      ${renderWorkspaceHeader(
        "Extensions",
        "Channels, tools, and skills for the default agent.",
        selectedAgent,
        props.agentIdentityById[selectedAgent.id] ?? null,
        defaultId,
      )}
      <section class="agents-main">
        ${html`
              ${renderAgentTabs(
                activePanel,
                (panel) => props.onSelectPanel(panel),
                tabCounts,
                ["channels", "tools", "skills"],
              )}
              ${activePanel === "tools"
                ? renderAgentTools({
                    agentId: selectedAgent.id,
                    configForm: props.config.form,
                    configLoading: props.config.loading,
                    configSaving: props.config.saving,
                    configDirty: props.config.dirty,
                    toolsCatalogLoading: props.toolsCatalog.loading,
                    toolsCatalogError: props.toolsCatalog.error,
                    toolsCatalogResult: props.toolsCatalog.result,
                    toolsEffectiveLoading: props.toolsEffective.loading,
                    toolsEffectiveError: props.toolsEffective.error,
                    toolsEffectiveResult: props.toolsEffective.result,
                    runtimeSessionKey: props.runtimeSessionKey,
                    runtimeSessionMatchesSelectedAgent: props.runtimeSessionMatchesSelectedAgent,
                    onProfileChange: props.onToolsProfileChange,
                    onOverridesChange: props.onToolsOverridesChange,
                    onConfigReload: props.onConfigReload,
                    onConfigSave: props.onConfigSave,
                  })
                : nothing}
              ${activePanel === "skills"
                ? renderAgentSkills({
                    agentId: selectedAgent.id,
                    report: props.agentSkills.report,
                    loading: props.agentSkills.loading,
                    error: props.agentSkills.error,
                    activeAgentId: props.agentSkills.agentId,
                    configForm: props.config.form,
                    configLoading: props.config.loading,
                    configSaving: props.config.saving,
                    configDirty: props.config.dirty,
                    filter: props.agentSkills.filter,
                    onFilterChange: props.onSkillsFilterChange,
                    onRefresh: props.onSkillsRefresh,
                    clawhubQuery: props.agentSkills.clawhubQuery,
                    clawhubResults: props.agentSkills.clawhubResults,
                    clawhubSearchLoading: props.agentSkills.clawhubSearchLoading,
                    clawhubSearchError: props.agentSkills.clawhubSearchError,
                    clawhubDetail: props.agentSkills.clawhubDetail,
                    clawhubDetailSlug: props.agentSkills.clawhubDetailSlug,
                    clawhubDetailLoading: props.agentSkills.clawhubDetailLoading,
                    clawhubDetailError: props.agentSkills.clawhubDetailError,
                    clawhubInstallSlug: props.agentSkills.clawhubInstallSlug,
                    clawhubInstallMessage: props.agentSkills.clawhubInstallMessage,
                    onToggle: props.onAgentSkillToggle,
                    onClear: props.onAgentSkillsClear,
                    onDisableAll: props.onAgentSkillsDisableAll,
                    onConfigReload: props.onConfigReload,
                    onConfigSave: props.onConfigSave,
                    onClawHubQueryChange: props.onClawHubQueryChange,
                    onClawHubDetailOpen: props.onClawHubDetailOpen,
                    onClawHubDetailClose: props.onClawHubDetailClose,
                    onClawHubInstall: props.onClawHubInstall,
                  })
                : nothing}
              ${activePanel === "channels"
                ? renderAgentChannels({
                    channelsProps: props.channels.ui,
                  })
                : nothing}
            `}
      </section>
    </div>
  `;
}

function renderAgentTabs(
  active: AgentsPanel,
  onSelect: (panel: AgentsPanel) => void,
  counts: Record<string, number | null>,
  allowedTabs?: AgentsPanel[],
) {
  const tabs: Array<{ id: AgentsPanel; label: string }> = [
    { id: "files", label: "Files" },
    { id: "tools", label: "Tools" },
    { id: "skills", label: "Skills" },
    { id: "channels", label: "Channels" },
  ];
  const visibleTabs = allowedTabs ? tabs.filter((tab) => allowedTabs.includes(tab.id)) : tabs;
  return html`
    <div class="agent-tabs">
      ${visibleTabs.map(
        (tab) => html`
          <button
            class="agent-tab ${active === tab.id ? "active" : ""}"
            type="button"
            @click=${() => onSelect(tab.id)}
          >
            ${tab.label}${counts[tab.id] != null
              ? html`<span class="agent-tab-count">${counts[tab.id]}</span>`
              : nothing}
          </button>
        `,
      )}
    </div>
  `;
}

function agentInitial(agent: GatewayAgentRow): string {
  const name = normalizeAgentLabel(agent);
  const trimmed = name.trim();
  if (!trimmed) {
    return "?";
  }
  return trimmed.charAt(0).toUpperCase();
}

function renderAgentAvatar(
  agent: GatewayAgentRow,
  agentIdentity: AgentIdentityResult | null,
  size: "sm" | "md" | "lg" = "md",
) {
  const hue = agentAvatarHue(agent.id);
  const emoji = resolveAgentEmoji(agent, agentIdentity);
  const cls = `agent-avatar agent-avatar--${size}`;
  return html`
    <span
      class=${cls}
      style="--avatar-hue: ${hue};"
      role="img"
      aria-label=${normalizeAgentLabel(agent)}
    >
      <span class="agent-avatar__glyph">${emoji || agentInitial(agent)}</span>
    </span>
  `;
}

function deriveAgentStatus(
  agentId: string,
  identity: AgentIdentityResult | null,
  defaultId: string | null,
): { tone: "ok" | "warn" | "off"; label: string } {
  // Backend doesn't expose a richer per-agent runtime state yet.
  if (defaultId && agentId === defaultId) {
    return { tone: "ok", label: "Running" };
  }
  if (identity) {
    return { tone: "off", label: "Idle" };
  }
  return { tone: "off", label: "Idle" };
}

function shortDescription(
  agent: GatewayAgentRow,
  identity: AgentIdentityResult | null,
  configForm: Record<string, unknown> | null,
): string {
  type DescEntry = { id?: string; description?: string };
  type DescConfig = { agents?: { list?: DescEntry[] } };
  const cfg = (configForm ?? null) as DescConfig | null;
  const list = cfg?.agents?.list ?? [];
  const entry = list.find((row) => row?.id === agent.id);
  const fromConfig = entry?.description;
  if (typeof fromConfig === "string" && fromConfig.trim()) {
    return fromConfig.trim();
  }
  if (identity?.name && identity.name.trim()) {
    return identity.name.trim();
  }
  return normalizeAgentLabel(agent);
}

function renderAgentsList(
  props: AgentsProps,
  agents: GatewayAgentRow[],
  defaultId: string | null,
) {
  return html`
    <div class="agents-layout">
      <section class="agents-list-toolbar">
        <h2 class="agents-list-toolbar__title">Your agents</h2>
        <div class="agents-list-toolbar__actions">
          <button
            class="btn btn--sm btn--ghost"
            ?disabled=${props.loading}
            @click=${() => props.onRefresh()}
          >
            ${props.loading ? t("common.loading") : t("common.refresh")}
          </button>
          <button
            class="btn btn--sm primary agents-list-toolbar__new"
            ?disabled=${!props.onCreateAgent}
            @click=${() => props.onCreateAgent?.()}
            title="Add a new agent to this workspace"
          >
            <span class="agents-list-toolbar__new-icon" aria-hidden="true"
              >${icons.plus}</span
            >
            <span>New agent</span>
          </button>
        </div>
      </section>
      ${props.error
        ? html`<div class="callout danger" style="margin-bottom: 12px;">${props.error}</div>`
        : nothing}
      ${agents.length === 0
        ? html`
            <section class="agents-empty card">
              <div class="agents-empty__eyebrow">Start here</div>
              <h3 class="agents-empty__title">Create your first agent</h3>
              <p class="agents-empty__sub">
                Choose a preset or start from scratch, then fine-tune channels, tools, and
                automations after the agent is created.
              </p>
              <div class="agents-empty__actions">
                <button
                  class="btn primary"
                  ?disabled=${!props.onCreateAgent}
                  @click=${() => props.onCreateAgent?.()}
                >
                  New agent
                </button>
              </div>
            </section>
          `
        : html`
            <section class="agents-list-grid">
              ${agents.map((agent) => {
                const identity = props.agentIdentityById[agent.id] ?? null;
                const isDefault = defaultId === agent.id;
                const isSwitchingDefault = props.defaultSwitchingAgentId === agent.id;
                const status = deriveAgentStatus(agent.id, identity, defaultId);
                const modelLabel = resolveModelLabel(agent.model) || "—";
                const channelsCount = props.channels.snapshot
                  ? Object.keys(props.channels.snapshot.channelAccounts ?? {}).length
                  : null;
                const lastActive = t("common.na");
                const desc = shortDescription(agent, identity, props.config.form);
                type AgentConfigEntry = { id?: string; tools?: { allow?: string[] } };
                type AgentsConfig = { agents?: { list?: AgentConfigEntry[] } };
                const cfg = (props.config.form ?? null) as AgentsConfig | null;
                const cfgEntry = cfg?.agents?.list?.find((row) => row?.id === agent.id);
                const cfgTools = Array.isArray(cfgEntry?.tools?.allow) ? cfgEntry.tools.allow : [];
                const toolChips = cfgTools.slice(0, 3);
                return html`
                  <article class="agent-card agent-card--static">
                    <div class="agent-card__head">
                      ${renderAgentAvatar(agent, identity, "md")}
                      <div class="agent-card__head-text">
                        <div class="agent-card__name-row">
                          <span class="agent-card__name">${normalizeAgentLabel(agent)}</span>
                          ${isDefault
                            ? html`<span class="agent-card__badge">DEFAULT</span>`
                            : nothing}
                        </div>
                        <div class="agent-card__status-row">
                          <span class="ov-status-dot ov-status-dot--${status.tone}"></span>
                          <span class="agent-card__status">${status.label}</span>
                          <span class="agent-card__sep">·</span>
                          <span class="agent-card__model mono">${modelLabel}</span>
                        </div>
                      </div>
                    </div>
                    <p class="agent-card__desc">${desc}</p>
                    ${toolChips.length > 0
                      ? html`
                          <div class="agent-card__tools">
                            ${toolChips.map(
                              (toolName: string) => html`
                                <span class="agent-card__chip agent-card__chip--accent mono"
                                  >${toolName}</span
                                >
                              `,
                            )}
                          </div>
                        `
                      : nothing}
                    <div class="agent-card__footer">
                      <span class="agent-card__meta">
                        channels
                        <span class="agent-card__meta-value"
                          >${channelsCount == null ? "—" : channelsCount}</span
                        >
                      </span>
                      <span class="agent-card__last">${lastActive}</span>
                    </div>
                    <div class="agents-list-card__actions">
                      <button
                        type="button"
                        class="btn btn--sm ${isDefault ? "btn--ghost" : "primary"}"
                        ?disabled=${isDefault || isSwitchingDefault}
                        @click=${() => props.onSetDefault(agent.id)}
                      >
                        ${isDefault
                          ? "Default agent"
                          : isSwitchingDefault
                            ? html`<span class="agent-inline-spinner" aria-hidden="true"></span
                                ><span>Setting…</span>`
                            : "Set as default"}
                      </button>
                    </div>
                  </article>
                `;
              })}
            </section>
          `}
    </div>
  `;
}

function renderAgentDetailHeader(
  props: AgentsProps,
  agent: GatewayAgentRow,
  defaultId: string | null,
) {
  const identity = props.agentIdentityById[agent.id] ?? null;
  const isDefault = defaultId === agent.id;
  const isSwitchingDefault = props.defaultSwitchingAgentId === agent.id;
  const status = deriveAgentStatus(agent.id, identity, defaultId);
  const modelLabel = resolveModelLabel(agent.model) || "—";
  const desc = shortDescription(agent, identity, props.config.form);
  // Pull a short list of tools from the agent's config entry when present.
  type AgentConfigEntry = {
    id?: string;
    tools?: { allow?: string[] };
  };
  type AgentsConfig = { agents?: { list?: AgentConfigEntry[] } };
  const cfg = (props.config.form ?? null) as AgentsConfig | null;
  const cfgEntry = cfg?.agents?.list?.find((row) => row?.id === agent.id);
  const cfgTools = Array.isArray(cfgEntry?.tools?.allow) ? cfgEntry.tools.allow : [];
  const tools = cfgTools.slice(0, 6);
  const visibleModelLabel =
    modelLabel === "blockrun/auto" || modelLabel === "auto" ? null : modelLabel;

  return html`
    <section class="agents-detail-header">
      <div class="agents-detail-header__main">
        ${renderAgentAvatar(agent, identity, "lg")}
        <div class="agents-detail-header__copy">
          <div class="agents-detail-header__title-row">
            <h1 class="agents-detail-header__name">${normalizeAgentLabel(agent)}</h1>
            ${isDefault
              ? html`<span class="agent-card__badge">DEFAULT</span>`
              : nothing}
            <span class="agents-detail-header__status">
              <span class="ov-status-dot ov-status-dot--${status.tone}"></span>
              ${status.label}
            </span>
          </div>
          <p class="agents-detail-header__desc">${desc}</p>
          <div class="agents-detail-header__chips">
            ${visibleModelLabel
              ? html`<span class="agent-card__chip mono">${visibleModelLabel}</span>`
              : nothing}
            ${tools.map(
              (toolName: string) =>
                html`<span class="agent-card__chip agent-card__chip--accent mono"
                  >${toolName}</span
                >`,
            )}
          </div>
        </div>
      </div>
      <div class="agents-detail-header__actions">
        <button
          type="button"
          class="btn btn--sm btn--ghost"
          @click=${() => void navigator.clipboard.writeText(agent.id)}
          title="Copy agent ID to clipboard"
        >
          Copy ID
        </button>
        <button
          type="button"
          class="btn btn--sm btn--ghost"
          ?disabled=${isDefault || isSwitchingDefault}
          @click=${() => props.onSetDefault(agent.id)}
          title=${isDefault ? "Already the default agent" : "Set as the default agent"}
        >
          ${isDefault
            ? "Default"
            : isSwitchingDefault
              ? html`<span class="agent-inline-spinner" aria-hidden="true"></span><span>Setting…</span>`
              : "Set Default"}
        </button>
        <button
          type="button"
          class="btn btn--sm danger"
          ?disabled=${agent.id === "main" || !props.onDeleteAgent}
          @click=${() => props.onDeleteAgent?.(agent.id)}
          title=${agent.id === "main" ? 'The "main" agent cannot be deleted' : "Delete agent"}
        >
          Delete agent
        </button>
      </div>
    </section>
    ${props.error
      ? html`<div class="callout danger" style="margin-bottom: 12px;">${props.error}</div>`
      : nothing}
  `;
}

function renderWorkspaceHeader(
  title: string,
  subtitle: string,
  agent: GatewayAgentRow,
  identity: AgentIdentityResult | null,
  defaultId: string | null,
) {
  const isDefault = defaultId === agent.id;
  return html`
    <section class="agents-detail-header">
      <div class="agents-detail-header__main">
        ${renderAgentAvatar(agent, identity, "lg")}
        <div class="agents-detail-header__copy">
          <div class="agents-detail-header__title-row">
            <h1 class="agents-detail-header__name">${title}</h1>
            ${isDefault ? html`<span class="agent-card__badge">DEFAULT AGENT</span>` : nothing}
          </div>
          <p class="agents-detail-header__desc">${subtitle}</p>
          <div class="agents-detail-header__chips">
            <span class="agent-card__chip mono">${normalizeAgentLabel(agent)}</span>
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderAgentWorkspaceEmpty(title: string, subtitle: string) {
  return html`
    <div class="agents-layout">
      <section class="agents-empty card">
        <div class="agents-empty__eyebrow">Unavailable</div>
        <h3 class="agents-empty__title">${title}</h3>
        <p class="agents-empty__sub">${subtitle}</p>
      </section>
    </div>
  `;
}
