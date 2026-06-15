import { html, nothing } from "lit";
import { ref } from "lit/directives/ref.js";
import type {
  ClawHubSearchResult,
  ClawHubSkillDetail,
} from "../controllers/skills.ts";
import { normalizeToolName } from "../../../../src/agents/tool-policy-shared.js";
import { t } from "../../i18n/index.ts";
import { clampText } from "../format.ts";
import { icons } from "../icons.ts";
import { resolveSafeExternalUrl } from "../open-external-url.ts";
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
import { computeSkillMissing, computeSkillReasons, isUserVisibleSkill } from "./skills-shared.ts";

function ensureDialogOpen(el?: Element) {
  if (!(el instanceof HTMLDialogElement) || el.open) {
    return;
  }
  el.showModal();
}

function toolTypeLabel(section: AgentToolSection, tool: AgentToolEntry): {
  label: string;
  accent: boolean;
} {
  const source = tool.source ?? section.source;
  const pluginId = tool.pluginId ?? section.pluginId;
  if (source === "plugin" && pluginId) {
    return { label: "Connected app", accent: true };
  }
  if (source === "plugin") {
    return { label: "Connected app", accent: true };
  }
  return { label: "Included", accent: false };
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
            Turn everyday abilities on or off for this assistant.
            <span class="mono">${enabledCount}/${toolIds.length}</span> available.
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
              Load assistant settings to manage tool access.
            </div>
          `
        : nothing}
      ${hasAgentAllow
        ? html`
            <div class="callout info" style="margin: 0;">
              Tool access is locked by advanced settings, so changes are read-only here.
            </div>
          `
        : nothing}
      ${hasGlobalAllow
        ? html`
            <div class="callout info" style="margin: 0;">
              Some tools are limited globally and cannot be turned on here.
            </div>
          `
        : nothing}
      ${params.toolsCatalogError
        ? html`
            <div class="callout info" style="margin: 0;">
              Live tool details are temporarily unavailable. Showing the saved list instead.
            </div>
          `
        : nothing}
      ${params.toolsCatalogLoading && !params.toolsCatalogResult && !params.toolsCatalogError
        ? html`<div class="ov-panel__empty muted">Loading tools…</div>`
        : nothing}

      <div class="agent-ability-grid">
        ${allRows.length === 0
          ? html`<div class="ov-panel__empty muted">No tools to display.</div>`
          : allRows.map(({ section, tool }) => {
              const { allowed } = resolveAllowed(tool.id);
              const typeInfo = toolTypeLabel(section, tool);
              return html`
                <div class="agent-ability-card ${allowed ? "is-on" : ""}">
                  <div class="agent-ability-card__head">
                    <div class="agent-ability-card__icon">${icons.wrench}</div>
                    <div class="agent-ability-card__title-wrap">
                      <span class="agent-ability-card__title">${tool.label}</span>
                      <span class="agent-ability-card__description">${tool.description}</span>
                    </div>
                    <label class="cfg-toggle">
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
                  <div class="agent-ability-card__footer">
                    <span
                      class="agent-tools-table__type ${typeInfo.accent
                        ? "agent-tools-table__type--accent"
                        : ""}"
                      >${typeInfo.label}</span
                    >
                    <span class="ov-status-pill ov-status-pill--${allowed ? "ok" : "off"}">
                      ${allowed ? "On" : "Off"}
                    </span>
                  </div>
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
      </summary>
      <div class="ov-secondary__body">
        ${!params.runtimeSessionMatchesSelectedAgent
          ? html`
              <div class="callout info" style="margin: 0;">
                Open this assistant in chat to see its live tool list.
              </div>
            `
          : params.toolsEffectiveLoading &&
              !params.toolsEffectiveResult &&
              !params.toolsEffectiveError
            ? html`<div class="ov-panel__empty muted">Loading live tool list…</div>`
            : params.toolsEffectiveError
              ? html`
                  <div class="callout info" style="margin: 0;">
                    Live tool details are unavailable right now.
                  </div>
                `
              : groupCount === 0
                ? html`
                    <div class="ov-panel__empty muted">
                      No tools are available right now.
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
  clawhubQuery: string;
  clawhubResults: ClawHubSearchResult[] | null;
  clawhubSearchLoading: boolean;
  clawhubSearchError: string | null;
  clawhubDetail: ClawHubSkillDetail | null;
  clawhubDetailSlug: string | null;
  clawhubDetailLoading: boolean;
  clawhubDetailError: string | null;
  clawhubInstallSlug: string | null;
  clawhubInstallMessage: { kind: "success" | "error"; text: string } | null;
  onFilterChange: (next: string) => void;
  onRefresh: () => void;
  onToggle: (agentId: string, skillName: string, enabled: boolean) => void;
  onClear: (agentId: string) => void;
  onDisableAll: (agentId: string) => void;
  onConfigReload: () => void;
  onConfigSave: () => void;
  onClawHubQueryChange: (query: string) => void;
  onClawHubDetailOpen: (slug: string) => void;
  onClawHubDetailClose: () => void;
  onClawHubInstall: (slug: string) => void;
}) {
  const editable = Boolean(params.configForm) && !params.configLoading && !params.configSaving;
  const config = resolveAgentConfig(params.configForm, params.agentId);
  const allowlist = Array.isArray(config.entry?.skills) ? config.entry?.skills : undefined;
  const allowSet = new Set((allowlist ?? []).map((name) => name.trim()).filter(Boolean));
  const usingAllowlist = allowlist !== undefined;
  const reportReady = Boolean(params.report && params.activeAgentId === params.agentId);
  const rawSkills = reportReady ? (params.report?.skills ?? []).filter(isUserVisibleSkill) : [];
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
            Skills are higher-level helper packs. They usually need some setup first, then give the
            assistant a focused new workflow.
            ${totalCount > 0
              ? html`<span class="mono">${enabledCount}/${totalCount}</span> on.`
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
            placeholder="Search helpers…"
            autocomplete="off"
            name="agent-skills-filter"
            aria-label="Filter helpers"
          />
        </label>
        <div class="agent-skills-toolbar__actions">
          <button
            class="btn btn--sm"
            ?disabled=${!editable}
            @click=${() => params.onDisableAll(params.agentId)}
            title="Turn off all helpers for this assistant"
          >
            Disable all
          </button>
          <button
            class="btn btn--sm"
            ?disabled=${!editable || !usingAllowlist}
            @click=${() => params.onClear(params.agentId)}
            title="Use the shared helper settings again"
          >
            Clear overrides
          </button>
        </div>
      </div>

      ${!params.configForm
        ? html`
            <div class="callout info" style="margin: 0;">
              Load assistant settings to manage skills.
            </div>
          `
        : nothing}
      ${!reportReady && !params.loading
        ? html`
            <div class="callout info" style="margin: 0;">
              Load skills for this assistant to view the current list.
            </div>
          `
        : nothing}
      ${params.error
        ? html`<div class="callout danger" style="margin: 0;">${params.error}</div>`
        : nothing}
      <section class="card" style="margin-top: 14px;">
        <div class="row" style="justify-content: space-between; gap: 12px; align-items: center;">
          <div>
            <div class="card-title">ClawHub</div>
            <div class="card-sub">Browse and install new helpers for this assistant.</div>
          </div>
          ${params.clawhubSearchLoading ? html`<span class="muted">Searching…</span>` : nothing}
        </div>
        <div style="display: flex; gap: 12px; flex-wrap: wrap; margin-top: 12px;">
          <label class="field" style="flex: 1; min-width: 220px;">
            <input
              .value=${params.clawhubQuery}
              @input=${(e: Event) =>
                params.onClawHubQueryChange((e.target as HTMLInputElement).value)}
              placeholder="Search ClawHub helpers…"
              autocomplete="off"
              name="agent-clawhub-search"
            />
          </label>
        </div>
        ${params.clawhubSearchError
          ? html`<div class="callout danger" style="margin-top: 8px;">
              ${params.clawhubSearchError}
            </div>`
          : nothing}
        ${params.clawhubInstallMessage
          ? html`<div
              class="callout ${params.clawhubInstallMessage.kind === "error" ? "danger" : "success"}"
              style="margin-top: 8px;"
            >
              ${params.clawhubInstallMessage.text}
            </div>`
          : nothing}
        ${renderAgentClawHubResults(params)}
      </section>

      ${reportReady
        ? filtered.length === 0
          ? html`<div class="ov-panel__empty muted">No skills found.</div>`
          : html`
              <div class="agent-ability-grid">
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
    ${params.clawhubDetailSlug ? renderAgentClawHubDetailDialog(params) : nothing}
  `;
}

function safeExternalHref(raw?: string): string | null {
  if (!raw) {
    return null;
  }
  return resolveSafeExternalUrl(raw, window.location.href);
}

function renderAgentClawHubResults(params: {
  clawhubResults: ClawHubSearchResult[] | null;
  clawhubInstallSlug: string | null;
  onClawHubDetailOpen: (slug: string) => void;
  onClawHubInstall: (slug: string) => void;
}) {
  const results = params.clawhubResults;
  if (!results) {
    return nothing;
  }
  if (results.length === 0) {
    return html`<div class="muted" style="margin-top: 8px;">No skills found on ClawHub.</div>`;
  }
  return html`
    <div class="list" style="margin-top: 8px;">
      ${results.map(
        (skill) => html`
          <div
            class="list-item list-item-clickable"
            @click=${() => params.onClawHubDetailOpen(skill.slug)}
          >
            <div class="list-main">
              <div class="list-title">${skill.displayName}</div>
              <div class="list-sub">${skill.summary ? clampText(skill.summary, 120) : skill.slug}</div>
            </div>
            <div class="list-meta" style="display: flex; align-items: center; gap: 8px;">
              ${skill.version
                ? html`<span class="muted" style="font-size: 12px;">v${skill.version}</span>`
                : nothing}
              <button
                class="btn btn--sm"
                ?disabled=${params.clawhubInstallSlug !== null}
                @click=${(e: Event) => {
                  e.stopPropagation();
                  params.onClawHubInstall(skill.slug);
                }}
              >
                ${params.clawhubInstallSlug === skill.slug ? "Installing…" : "Install"}
              </button>
            </div>
          </div>
        `,
      )}
    </div>
  `;
}

function renderAgentClawHubDetailDialog(params: {
  clawhubDetail: ClawHubSkillDetail | null;
  clawhubDetailSlug: string | null;
  clawhubDetailLoading: boolean;
  clawhubDetailError: string | null;
  clawhubInstallSlug: string | null;
  onClawHubDetailClose: () => void;
  onClawHubInstall: (slug: string) => void;
}) {
  const detail = params.clawhubDetail;

  return html`
    <dialog
      class="md-preview-dialog"
      ${ref(ensureDialogOpen)}
      @click=${(e: Event) => {
        const dialog = e.currentTarget as HTMLDialogElement;
        if (e.target === dialog) {
          dialog.close();
        }
      }}
      @close=${params.onClawHubDetailClose}
    >
      <div class="md-preview-dialog__panel">
        <div class="md-preview-dialog__header">
          <div class="md-preview-dialog__title">
            ${detail?.skill?.displayName ?? params.clawhubDetailSlug}
          </div>
          <button
            class="btn btn--sm"
            @click=${(e: Event) => {
              (e.currentTarget as HTMLElement).closest("dialog")?.close();
            }}
          >
            Close
          </button>
        </div>
        <div class="md-preview-dialog__body" style="display: grid; gap: 16px;">
          ${params.clawhubDetailLoading
            ? html`<div class="muted">${t("common.loading")}</div>`
            : params.clawhubDetailError
              ? html`<div class="callout danger">${params.clawhubDetailError}</div>`
              : detail?.skill
                ? html`
                    <div style="font-size: 14px; line-height: 1.5;">
                      ${detail.skill.summary ?? ""}
                    </div>
                    ${detail.owner?.displayName
                      ? html`<div class="muted" style="font-size: 13px;">
                          By
                          ${detail.owner.displayName}${detail.owner.handle
                            ? html` (@${detail.owner.handle})`
                            : nothing}
                        </div>`
                      : nothing}
                    ${detail.latestVersion
                      ? html`<div class="muted" style="font-size: 13px;">
                          Latest: v${detail.latestVersion.version}
                        </div>`
                      : nothing}
                    ${detail.latestVersion?.changelog
                      ? html`<div
                          style="font-size: 13px; border-top: 1px solid var(--border); padding-top: 12px; white-space: pre-wrap;"
                        >
                          ${detail.latestVersion.changelog}
                        </div>`
                      : nothing}
                    ${(detail.metadata?.os?.length ?? 0) > 0
                      ? html`<div class="muted" style="font-size: 12px;">
                          Platforms: ${detail.metadata?.os?.join(", ")}
                        </div>`
                      : nothing}
                    ${safeExternalHref(`https://clawhub.ai/skills/${detail.skill.slug}`)
                      ? html`
                          <div class="row" style="gap: 8px; flex-wrap: wrap;">
                            <button
                              class="btn btn--sm primary"
                              ?disabled=${params.clawhubInstallSlug !== null}
                              @click=${() => {
                                if (params.clawhubDetailSlug) {
                                  params.onClawHubInstall(params.clawhubDetailSlug);
                                }
                              }}
                            >
                              ${params.clawhubInstallSlug === params.clawhubDetailSlug
                                ? "Installing…"
                                : "Install"}
                            </button>
                            <a
                              class="btn btn--sm"
                              href=${safeExternalHref(`https://clawhub.ai/skills/${detail.skill.slug}`) ?? ""}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Open on ClawHub
                            </a>
                          </div>
                        `
                      : nothing}
                  `
                : html`<div class="muted">No details available.</div>`}
        </div>
      </div>
    </dialog>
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
  const fallbackDescription = "Packaged workflow helper for this assistant.";
  const sourceLabel = skill.source.replace(/[-_]+/g, " ");
  return html`
    <div class="agent-ability-card-wrap">
      <div
        class="agent-ability-card agent-ability-card--interactive ${enabled ? "is-on" : ""}"
        role="button"
        tabindex="0"
        @click=${(event: Event) => {
          const root = (event.currentTarget as HTMLElement).closest(".agent-ability-card-wrap");
          const dialog = root?.querySelector<HTMLDialogElement>("[data-skill-detail-dialog]");
          dialog?.showModal();
        }}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key !== "Enter" && event.key !== " ") {
            return;
          }
          event.preventDefault();
          const root = (event.currentTarget as HTMLElement).closest(".agent-ability-card-wrap");
          const dialog = root?.querySelector<HTMLDialogElement>("[data-skill-detail-dialog]");
          dialog?.showModal();
        }}
      >
        <div class="agent-ability-card__head">
          <div class="agent-ability-card__icon">
            ${skill.emoji ? html`<span>${skill.emoji}</span>` : icons.spark}
          </div>
          <div class="agent-ability-card__title-wrap">
            <div class="agent-ability-card__title">${skill.name}</div>
            <div class="agent-ability-card__description">
              ${skill.description || fallbackDescription}
            </div>
          </div>
          <label class="cfg-toggle" @click=${(e: Event) => e.stopPropagation()}>
            <input
              type="checkbox"
              .checked=${enabled}
              ?disabled=${!params.editable}
              @click=${(e: Event) => e.stopPropagation()}
              @change=${(e: Event) => {
                e.stopPropagation();
                params.onToggle(params.agentId, skill.name, (e.target as HTMLInputElement).checked);
              }}
            />
            <span class="cfg-toggle__track"></span>
          </label>
        </div>
        <div class="agent-ability-card__signals">
          <span class="chip">${sourceLabel}</span>
          <span class="chip ${skill.eligible ? "chip-ok" : "chip-warn"}">
            ${skill.eligible ? "Ready" : "Needs setup"}
          </span>
          <span class="ov-status-pill ov-status-pill--${enabled ? "ok" : "off"}">
            ${enabled ? "On" : "Off"}
          </span>
        </div>
        ${missing.length > 0
          ? html`<div class="agent-skills-row__warn">Setup needed: ${missing.join(", ")}</div>`
          : nothing}
        ${reasons.length > 0
          ? html`<div class="agent-skills-row__warn">${reasons.join(", ")}</div>`
          : nothing}
        ${skill.description
          ? nothing
          : html`
              <div class="agent-skills-row__desc">
                Turn this on when you want this assistant to use the workflow.
              </div>
            `}
      </div>
      <dialog
        class="md-preview-dialog"
        data-skill-detail-dialog
        ${ref(ensureDialogOpen)}
        @click=${(e: Event) => {
          const dialog = e.currentTarget as HTMLDialogElement;
          if (e.target === dialog) {
            dialog.close();
          }
        }}
      >
        <div class="md-preview-dialog__panel">
          <div class="md-preview-dialog__header">
            <div class="md-preview-dialog__title">${skill.name}</div>
            <button
              class="btn btn--sm"
              @click=${(e: Event) => {
                e.stopPropagation();
                (e.currentTarget as HTMLElement).closest("dialog")?.close();
              }}
            >
              Close
            </button>
          </div>
          <div class="md-preview-dialog__body" style="display: grid; gap: 14px;">
            <div style="font-size: 14px; line-height: 1.6;">
              ${skill.description || fallbackDescription}
            </div>
            <div class="agent-ability-card__signals">
              <span class="chip">${sourceLabel}</span>
              <span class="chip ${skill.eligible ? "chip-ok" : "chip-warn"}">
                ${skill.eligible ? "Ready" : "Needs setup"}
              </span>
              <span class="ov-status-pill ov-status-pill--${enabled ? "ok" : "off"}">
                ${enabled ? "On" : "Off"}
              </span>
            </div>
            ${missing.length > 0
              ? html`<div class="callout warn" style="margin: 0;">
                  Setup needed: ${missing.join(", ")}
                </div>`
              : nothing}
            ${reasons.length > 0
              ? html`<div class="callout info" style="margin: 0;">${reasons.join(", ")}</div>`
              : nothing}
          </div>
        </div>
      </dialog>
    </div>
  `;
}
