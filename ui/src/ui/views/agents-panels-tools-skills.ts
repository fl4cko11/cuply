import { html, nothing } from "lit";
import { normalizeToolName } from "../../../../src/agents/tool-policy-shared.js";
import { t } from "../../i18n/index.ts";
import { normalizeLowercaseStringOrEmpty } from "../string-coerce.ts";
import type {
  SkillStatusEntry,
  SkillStatusReport,
  ToolsCatalogResult,
  ToolsEffectiveResult,
} from "../types.ts";
import {
  type AgentToolEntry,
  type AgentToolSection,
  isAllowedByPolicy,
  matchesList,
  resolveAgentConfig,
  resolveToolProfile,
  resolveToolSections,
} from "./agents-utils.ts";
import { computeSkillMissing, computeSkillReasons } from "./skills-shared.ts";

function toolTypeLabel(section: AgentToolSection, tool: AgentToolEntry): {
  label: string;
  accent: boolean;
} {
  const source = tool.source ?? section.source;
  const pluginId = tool.pluginId ?? section.pluginId;
  if (source === "plugin" && pluginId) {
    return { label: pluginId, accent: true };
  }
  if (source === "plugin") {
    return { label: "skill", accent: true };
  }
  return { label: "built-in", accent: false };
}

export function renderAgentTools(params: {
  agentId: string;
  configForm: Record<string, unknown> | null;
  configLoading: boolean;
  configSaving: boolean;
  configDirty: boolean;
  toolsCatalogLoading: boolean;
  toolsCatalogError: string | null;
  toolsCatalogResult: ToolsCatalogResult | null;
  toolsEffectiveLoading: boolean;
  toolsEffectiveError: string | null;
  toolsEffectiveResult: ToolsEffectiveResult | null;
  runtimeSessionKey: string;
  runtimeSessionMatchesSelectedAgent: boolean;
  onProfileChange: (agentId: string, profile: string | null, clearAllow: boolean) => void;
  onOverridesChange: (agentId: string, alsoAllow: string[], deny: string[]) => void;
  onConfigReload: () => void;
  onConfigSave: () => void;
}) {
  const config = resolveAgentConfig(params.configForm, params.agentId);
  const agentTools = config.entry?.tools ?? {};
  const globalTools = config.globalTools ?? {};
  const profile = agentTools.profile ?? globalTools.profile ?? "full";
  const toolSections = resolveToolSections(params.toolsCatalogResult);
  const hasAgentAllow = Array.isArray(agentTools.allow) && agentTools.allow.length > 0;
  const hasGlobalAllow = Array.isArray(globalTools.allow) && globalTools.allow.length > 0;
  const editable =
    Boolean(params.configForm) &&
    !params.configLoading &&
    !params.configSaving &&
    !hasAgentAllow &&
    !(params.toolsCatalogLoading && !params.toolsCatalogResult && !params.toolsCatalogError);
  const alsoAllow = hasAgentAllow
    ? []
    : Array.isArray(agentTools.alsoAllow)
      ? agentTools.alsoAllow
      : [];
  const deny = hasAgentAllow ? [] : Array.isArray(agentTools.deny) ? agentTools.deny : [];
  const basePolicy = hasAgentAllow
    ? { allow: agentTools.allow ?? [], deny: agentTools.deny ?? [] }
    : (resolveToolProfile(profile) ?? undefined);
  const toolIds = toolSections.flatMap((section) => section.tools.map((tool) => tool.id));

  const resolveAllowed = (toolId: string) => {
    const baseAllowed = isAllowedByPolicy(toolId, basePolicy);
    const extraAllowed = matchesList(toolId, alsoAllow);
    const denied = matchesList(toolId, deny);
    const allowed = (baseAllowed || extraAllowed) && !denied;
    return {
      allowed,
      baseAllowed,
      denied,
    };
  };
  const enabledCount = toolIds.filter((toolId) => resolveAllowed(toolId).allowed).length;

  const updateAllow = (toolId: string, nextAllowed: boolean) => {
    const nextAllow = new Set(
      alsoAllow.map((entry) => normalizeToolName(entry)).filter((entry) => entry.length > 0),
    );
    const nextDeny = new Set(
      deny.map((entry) => normalizeToolName(entry)).filter((entry) => entry.length > 0),
    );
    const baseAllowed = isAllowedByPolicy(toolId, basePolicy);
    const normalized = normalizeToolName(toolId);
    if (nextAllowed) {
      nextDeny.delete(normalized);
      if (!baseAllowed) {
        nextAllow.add(normalized);
      }
    } else {
      nextAllow.delete(normalized);
      if (baseAllowed) {
        nextDeny.add(normalized);
      }
    }
    params.onOverridesChange(params.agentId, [...nextAllow], [...nextDeny]);
  };

  const updateDeny = (toolId: string, nextDenied: boolean) => {
    const nextAllow = new Set(
      alsoAllow.map((entry) => normalizeToolName(entry)).filter((entry) => entry.length > 0),
    );
    const nextDeny = new Set(
      deny.map((entry) => normalizeToolName(entry)).filter((entry) => entry.length > 0),
    );
    const normalized = normalizeToolName(toolId);
    if (nextDenied) {
      nextAllow.delete(normalized);
      nextDeny.add(normalized);
    } else {
      nextDeny.delete(normalized);
    }
    params.onOverridesChange(params.agentId, [...nextAllow], [...nextDeny]);
  };

  const allRows: Array<{ section: AgentToolSection; tool: AgentToolEntry }> = [];
  for (const section of toolSections) {
    for (const tool of section.tools) {
      allRows.push({ section, tool });
    }
  }

  return html`
    <section class="ov-panel">
      <div class="ov-panel__head">
        <div class="ov-panel__heading">
          <h3 class="ov-panel__title">Tools</h3>
          <div class="ov-panel__sub">
            Control which tools this agent can use.
            <span class="mono">${enabledCount}/${toolIds.length}</span> enabled · profile
            <span class="mono">${profile}</span>.
          </div>
        </div>
        <div class="agent-files-main__actions">
          <button
            class="btn btn--sm"
            ?disabled=${params.configLoading}
            @click=${params.onConfigReload}
          >
            ${t("common.reloadConfig")}
          </button>
          <button
            class="btn btn--sm primary"
            ?disabled=${params.configSaving || !params.configDirty}
            @click=${params.onConfigSave}
          >
            ${params.configSaving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>

      ${!params.configForm
        ? html`
            <div class="callout info" style="margin: 0;">
              Load the gateway config to adjust tool access.
            </div>
          `
        : nothing}
      ${hasAgentAllow
        ? html`
            <div class="callout info" style="margin: 0;">
              This agent uses an explicit allowlist in config — toggles are read-only here. Edit
              allow/deny in the Config tab.
            </div>
          `
        : nothing}
      ${hasGlobalAllow
        ? html`
            <div class="callout info" style="margin: 0;">
              Global <span class="mono">tools.allow</span> is set. Agent overrides cannot enable
              tools that are globally blocked.
            </div>
          `
        : nothing}
      ${params.toolsCatalogError
        ? html`
            <div class="callout info" style="margin: 0;">
              Could not load runtime tool catalog. Showing built-in fallback list instead.
            </div>
          `
        : nothing}
      ${params.toolsCatalogLoading && !params.toolsCatalogResult && !params.toolsCatalogError
        ? html`<div class="ov-panel__empty muted">Loading runtime tool catalog…</div>`
        : nothing}

      <div class="agent-tools-table agent-tools-table--single">
        <div class="agent-tools-table__head">
          <span>Tool</span>
          <span>Type</span>
          <span style="text-align: center;">Enabled</span>
        </div>
        ${allRows.length === 0
          ? html`<div class="ov-panel__empty muted">No tools to display.</div>`
          : allRows.map(({ section, tool }) => {
              const { allowed } = resolveAllowed(tool.id);
              const typeInfo = toolTypeLabel(section, tool);
              return html`
                <div class="agent-tools-table__row">
                  <div class="agent-tools-table__name">
                    <span class="agent-tools-table__name-text">${tool.label}</span>
                    <span class="agent-tools-table__name-sub">${tool.description}</span>
                  </div>
                  <span
                    class="agent-tools-table__type ${typeInfo.accent
                      ? "agent-tools-table__type--accent"
                      : ""}"
                    >${typeInfo.label}</span
                  >
                  <label class="cfg-toggle" style="justify-self: center;">
                    <input
                      type="checkbox"
                      .checked=${allowed}
                      ?disabled=${!editable}
                      @change=${(e: Event) =>
                        updateAllow(tool.id, (e.target as HTMLInputElement).checked)}
                    />
                    <span class="cfg-toggle__track"></span>
                  </label>
                </div>
              `;
            })}
      </div>

      ${renderEffectiveToolsSection({
        runtimeSessionKey: params.runtimeSessionKey,
        runtimeSessionMatchesSelectedAgent: params.runtimeSessionMatchesSelectedAgent,
        toolsEffectiveLoading: params.toolsEffectiveLoading,
        toolsEffectiveError: params.toolsEffectiveError,
        toolsEffectiveResult: params.toolsEffectiveResult,
      })}
    </section>
  `;
}

function renderEffectiveToolsSection(params: {
  runtimeSessionKey: string;
  runtimeSessionMatchesSelectedAgent: boolean;
  toolsEffectiveLoading: boolean;
  toolsEffectiveError: string | null;
  toolsEffectiveResult: ToolsEffectiveResult | null;
}) {
  const groupCount = params.toolsEffectiveResult?.groups?.length ?? 0;
  return html`
    <details class="ov-secondary">
      <summary class="ov-secondary__toggle">
        Available right now
        ${params.runtimeSessionKey
          ? html`<span class="mono" style="opacity: 0.65;">${params.runtimeSessionKey}</span>`
          : nothing}
      </summary>
      <div class="ov-secondary__body">
        ${!params.runtimeSessionMatchesSelectedAgent
          ? html`
              <div class="callout info" style="margin: 0;">
                Switch chat to this agent to view its live runtime tools.
              </div>
            `
          : params.toolsEffectiveLoading &&
              !params.toolsEffectiveResult &&
              !params.toolsEffectiveError
            ? html`<div class="ov-panel__empty muted">Loading available tools…</div>`
            : params.toolsEffectiveError
              ? html`
                  <div class="callout info" style="margin: 0;">
                    Could not load available tools for this session.
                  </div>
                `
              : groupCount === 0
                ? html`
                    <div class="ov-panel__empty muted">
                      No tools are available for this session right now.
                    </div>
                  `
                : html`
                    <div class="agent-tools-grid">
                      ${params.toolsEffectiveResult?.groups.map(
                        (group) => html`
                          <div class="agent-tools-section">
                            <div class="agent-tools-header">${group.label}</div>
                            <div class="agent-tools-list">
                              ${group.tools.map(
                                (tool) => html`
                                  <div class="agent-tool-row">
                                    <div>
                                      <div class="agent-tool-title">${tool.label}</div>
                                      <div class="agent-tool-sub">${tool.description}</div>
                                      <div
                                        style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px;"
                                      >
                                        <span class="agent-pill">
                                          ${tool.source === "plugin"
                                            ? tool.pluginId
                                              ? t("agentTools.connectedSource", {
                                                  id: tool.pluginId,
                                                })
                                              : t("agentTools.connected")
                                            : tool.source === "channel"
                                              ? tool.channelId
                                                ? t("agentTools.channelSource", {
                                                    id: tool.channelId,
                                                  })
                                                : t("agentTools.channel")
                                              : t("agentTools.builtIn")}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                `,
                              )}
                            </div>
                          </div>
                        `,
                      )}
                    </div>
                  `}
      </div>
    </details>
  `;
}

export function renderAgentSkills(params: {
  agentId: string;
  report: SkillStatusReport | null;
  loading: boolean;
  error: string | null;
  activeAgentId: string | null;
  configForm: Record<string, unknown> | null;
  configLoading: boolean;
  configSaving: boolean;
  configDirty: boolean;
  filter: string;
  onFilterChange: (next: string) => void;
  onRefresh: () => void;
  onToggle: (agentId: string, skillName: string, enabled: boolean) => void;
  onClear: (agentId: string) => void;
  onDisableAll: (agentId: string) => void;
  onConfigReload: () => void;
  onConfigSave: () => void;
}) {
  const editable = Boolean(params.configForm) && !params.configLoading && !params.configSaving;
  const config = resolveAgentConfig(params.configForm, params.agentId);
  const allowlist = Array.isArray(config.entry?.skills) ? config.entry?.skills : undefined;
  const allowSet = new Set((allowlist ?? []).map((name) => name.trim()).filter(Boolean));
  const usingAllowlist = allowlist !== undefined;
  const reportReady = Boolean(params.report && params.activeAgentId === params.agentId);
  const rawSkills = reportReady ? (params.report?.skills ?? []) : [];
  const filter = normalizeLowercaseStringOrEmpty(params.filter);
  const filtered = filter
    ? rawSkills.filter((skill) =>
        normalizeLowercaseStringOrEmpty(
          [skill.name, skill.description, skill.source].join(" "),
        ).includes(filter),
      )
    : rawSkills;
  const enabledCount = usingAllowlist
    ? rawSkills.filter((skill) => allowSet.has(skill.name)).length
    : rawSkills.length;
  const totalCount = rawSkills.length;

  return html`
    <section class="ov-panel">
      <div class="ov-panel__head">
        <div class="ov-panel__heading">
          <h3 class="ov-panel__title">Skills</h3>
          <div class="ov-panel__sub">
            Per-agent skill allowlist.
            ${totalCount > 0
              ? html`<span class="mono">${enabledCount}/${totalCount}</span> enabled.`
              : nothing}
          </div>
        </div>
        <div class="agent-files-main__actions">
          <button class="btn btn--sm" ?disabled=${params.loading} @click=${params.onRefresh}>
            ${params.loading ? t("common.loading") : t("common.refresh")}
          </button>
          <button
            class="btn btn--sm"
            ?disabled=${params.configLoading}
            @click=${params.onConfigReload}
          >
            ${t("common.reloadConfig")}
          </button>
          <button
            class="btn btn--sm primary"
            ?disabled=${params.configSaving || !params.configDirty}
            @click=${params.onConfigSave}
          >
            ${params.configSaving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>

      <div class="agent-skills-toolbar">
        <label class="agent-skills-toolbar__filter">
          <input
            .value=${params.filter}
            @input=${(e: Event) => params.onFilterChange((e.target as HTMLInputElement).value)}
            placeholder="Search skills…"
            autocomplete="off"
            name="agent-skills-filter"
            aria-label="Filter skills"
          />
        </label>
        <div class="agent-skills-toolbar__actions">
          <button
            class="btn btn--sm"
            ?disabled=${!editable}
            @click=${() => params.onDisableAll(params.agentId)}
            title="Disable all skills for this agent"
          >
            Disable all
          </button>
          <button
            class="btn btn--sm"
            ?disabled=${!editable || !usingAllowlist}
            @click=${() => params.onClear(params.agentId)}
            title="Remove per-agent allowlist (use all skills)"
          >
            Clear overrides
          </button>
        </div>
      </div>

      ${!params.configForm
        ? html`
            <div class="callout info" style="margin: 0;">
              Load the gateway config to set per-agent skills.
            </div>
          `
        : nothing}
      ${!reportReady && !params.loading
        ? html`
            <div class="callout info" style="margin: 0;">
              Load skills for this agent to view workspace-specific entries.
            </div>
          `
        : nothing}
      ${params.error
        ? html`<div class="callout danger" style="margin: 0;">${params.error}</div>`
        : nothing}

      ${reportReady
        ? filtered.length === 0
          ? html`<div class="ov-panel__empty muted">No skills found.</div>`
          : html`
              <div class="agent-skills-rows">
                ${filtered.map((skill) =>
                  renderAgentSkillRow(skill, {
                    agentId: params.agentId,
                    allowSet,
                    usingAllowlist,
                    editable,
                    onToggle: params.onToggle,
                  }),
                )}
              </div>
            `
        : nothing}
    </section>
  `;
}

function renderAgentSkillRow(
  skill: SkillStatusEntry,
  params: {
    agentId: string;
    allowSet: Set<string>;
    usingAllowlist: boolean;
    editable: boolean;
    onToggle: (agentId: string, skillName: string, enabled: boolean) => void;
  },
) {
  const enabled = params.usingAllowlist ? params.allowSet.has(skill.name) : true;
  const missing = computeSkillMissing(skill);
  const reasons = computeSkillReasons(skill);
  const tone = enabled ? "ok" : "off";
  return html`
    <div class="agent-skills-row ${enabled ? "is-on" : ""}">
      <label class="cfg-toggle">
        <input
          type="checkbox"
          .checked=${enabled}
          ?disabled=${!params.editable}
          @change=${(e: Event) =>
            params.onToggle(params.agentId, skill.name, (e.target as HTMLInputElement).checked)}
        />
        <span class="cfg-toggle__track"></span>
      </label>
      <div class="agent-skills-row__body">
        <div class="agent-skills-row__name">
          ${skill.emoji ? html`<span style="margin-right: 4px;">${skill.emoji}</span>` : nothing}${skill.name}
        </div>
        ${skill.description
          ? html`<div class="agent-skills-row__desc">${skill.description}</div>`
          : nothing}
        ${missing.length > 0
          ? html`<div class="agent-skills-row__warn">Missing: ${missing.join(", ")}</div>`
          : nothing}
        ${reasons.length > 0
          ? html`<div class="agent-skills-row__warn">Reason: ${reasons.join(", ")}</div>`
          : nothing}
      </div>
      <span class="ov-status-dot ov-status-dot--${tone}"></span>
      <span class="ov-status-pill ov-status-pill--${enabled ? "ok" : "warn"}">
        ${enabled ? "Enabled" : "Disabled"}
      </span>
    </div>
  `;
}
