import { html, nothing } from "lit";
import { t } from "../../i18n/index.ts";
import type {
  AgentIdentityResult,
  AgentsFilesListResult,
  AgentsListResult,
  ModelCatalogEntry,
} from "../types.ts";
import {
  buildModelOptions,
  normalizeModelValue,
  parseFallbackList,
  resolveAgentConfig,
  resolveModelFallbacks,
  resolveModelLabel,
  resolveModelPrimary,
} from "./agents-utils.ts";
import type { AgentsPanel } from "./agents.types.ts";

function instructionsFromFiles(
  agentFilesList: AgentsFilesListResult | null,
  agentId: string,
): { content: string; missing: boolean; hasList: boolean } {
  if (!agentFilesList || agentFilesList.agentId !== agentId) {
    return { content: "", missing: false, hasList: false };
  }
  const files = agentFilesList.files ?? [];
  const candidate =
    files.find((f) => /system\.md$/i.test(f.name)) ??
    files.find((f) => /^instructions\.md$/i.test(f.name)) ??
    null;
  if (!candidate) {
    return { content: "", missing: true, hasList: true };
  }
  if (candidate.missing) {
    return { content: "", missing: true, hasList: true };
  }
  return { content: candidate.content ?? "", missing: false, hasList: true };
}

export function renderAgentOverview(params: {
  agent: AgentsListResult["agents"][number];
  basePath: string;
  defaultId: string | null;
  configForm: Record<string, unknown> | null;
  agentFilesList: AgentsFilesListResult | null;
  agentIdentity: AgentIdentityResult | null;
  agentIdentityLoading: boolean;
  agentIdentityError: string | null;
  configLoading: boolean;
  configSaving: boolean;
  configDirty: boolean;
  modelCatalog: ModelCatalogEntry[];
  onConfigReload: () => void;
  onConfigSave: () => void;
  onModelChange: (agentId: string, modelId: string | null) => void;
  onModelFallbacksChange: (agentId: string, fallbacks: string[]) => void;
  onSelectPanel: (panel: AgentsPanel) => void;
}) {
  const {
    agent,
    configForm,
    agentFilesList,
    configLoading,
    configSaving,
    configDirty,
    onConfigReload,
    onConfigSave,
    onModelChange,
    onModelFallbacksChange,
    onSelectPanel,
  } = params;
  const config = resolveAgentConfig(configForm, agent.id);
  const agentModel = agent.model;
  const workspaceFromFiles =
    agentFilesList && agentFilesList.agentId === agent.id ? agentFilesList.workspace : null;
  const workspace =
    workspaceFromFiles ||
    config.entry?.workspace ||
    config.defaults?.workspace ||
    agent.workspace ||
    "default";
  const modelLabel = config.entry?.model
    ? resolveModelLabel(config.entry?.model)
    : config.defaults?.model
      ? resolveModelLabel(config.defaults?.model)
      : resolveModelLabel(agentModel);
  const defaultModel = resolveModelLabel(config.defaults?.model ?? agentModel);
  const entryPrimary = resolveModelPrimary(config.entry?.model);
  const defaultPrimary =
    resolveModelPrimary(config.defaults?.model) ||
    (defaultModel !== "-" ? normalizeModelValue(defaultModel) : null) ||
    (configForm ? null : resolveModelPrimary(agentModel));
  const effectivePrimary = entryPrimary ?? defaultPrimary ?? null;
  const modelFallbacks =
    resolveModelFallbacks(config.entry?.model) ??
    resolveModelFallbacks(config.defaults?.model) ??
    (configForm ? null : resolveModelFallbacks(agentModel));
  const fallbackChips = modelFallbacks ?? [];
  const isDefault = Boolean(params.defaultId && agent.id === params.defaultId);
  const disabled = !configForm || configLoading || configSaving;

  const soulRaw =
    typeof config.entry?.description === "string" ? config.entry.description.trim() : "";
  const soul = soulRaw || "—";
  const soulHasContent = Boolean(soulRaw);
  const instructions = instructionsFromFiles(agentFilesList, agent.id);

  const removeChip = (index: number) => {
    const next = fallbackChips.filter((_, i) => i !== index);
    onModelFallbacksChange(agent.id, next);
  };

  const handleChipKeydown = (e: KeyboardEvent) => {
    const input = e.target as HTMLInputElement;
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const parsed = parseFallbackList(input.value);
      if (parsed.length > 0) {
        onModelFallbacksChange(agent.id, [...fallbackChips, ...parsed]);
        input.value = "";
      }
    }
  };

  return html`
    <div class="agent-panels">
      <section class="ov-panel">
        <div class="ov-panel__head">
          <div class="ov-panel__heading">
            <h3 class="ov-panel__title">Soul &amp; instructions</h3>
            <div class="ov-panel__sub">How this agent thinks and behaves.</div>
          </div>
        </div>

        <div class="agent-soul-fields">
          <div class="agent-soul-field">
            <span class="agent-soul-field__label">Soul</span>
            <textarea
              class="agent-soul-field__textarea"
              readonly
              .value=${soul}
              rows="3"
            ></textarea>
            <span class="agent-soul-field__hint">
              ${soulHasContent
                ? "Edit via the gateway config (agents.list[].description)."
                : "No description set. Edit via the gateway config (agents.list[].description)."}
            </span>
          </div>

          <div class="agent-soul-field">
            <span class="agent-soul-field__label">Instructions</span>
            <textarea
              class="agent-soul-field__textarea"
              readonly
              .value=${instructions.content || (instructions.missing ? "—" : "")}
              rows="5"
              placeholder=${instructions.hasList
                ? instructions.missing
                  ? "SYSTEM.md not loaded. Open the Files tab to create it."
                  : ""
                : "Load workspace files to view SYSTEM.md."}
            ></textarea>
            <span class="agent-soul-field__hint">
              <button
                type="button"
                class="workspace-link"
                @click=${() => onSelectPanel("files")}
                title="Open SYSTEM.md in the Files tab"
              >
                Open in Files
              </button>
              · sourced from SYSTEM.md in the agent workspace.
            </span>
          </div>
        </div>

        ${configDirty
          ? html`
              <div class="callout warn" style="margin: 0;">You have unsaved config changes.</div>
            `
          : nothing}

        <div class="ov-panel__head" style="margin-top: 4px;">
          <div class="ov-panel__heading">
            <span class="agent-soul-field__label">Model selection</span>
          </div>
          <div class="agent-files-main__actions">
            <button
              type="button"
              class="btn btn--sm"
              ?disabled=${configLoading}
              @click=${onConfigReload}
            >
              ${t("common.reloadConfig")}
            </button>
            <button
              type="button"
              class="btn btn--sm primary"
              ?disabled=${configSaving || !configDirty}
              @click=${onConfigSave}
            >
              ${configSaving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>

        <div class="agent-model-fields">
          <label class="field">
            <span>Primary model${isDefault ? " (default)" : ""}</span>
            <select
              .value=${isDefault ? (effectivePrimary ?? "") : (entryPrimary ?? "")}
              ?disabled=${disabled}
              @change=${(e: Event) =>
                onModelChange(agent.id, (e.target as HTMLSelectElement).value || null)}
            >
              ${isDefault
                ? html` <option value="">Not set</option> `
                : html`
                    <option value="">
                      ${defaultPrimary ? `Inherit default (${defaultPrimary})` : "Inherit default"}
                    </option>
                  `}
              ${buildModelOptions(configForm, effectivePrimary ?? undefined, params.modelCatalog)}
            </select>
          </label>
          <div class="field">
            <span>Fallbacks</span>
            <div
              class="agent-chip-input"
              @click=${(e: Event) => {
                const container = e.currentTarget as HTMLElement;
                const input = container.querySelector("input");
                if (input) {
                  input.focus();
                }
              }}
            >
              ${fallbackChips.map(
                (chip, i) => html`
                  <span class="chip">
                    ${chip}
                    <button
                      type="button"
                      class="chip-remove"
                      ?disabled=${disabled}
                      @click=${() => removeChip(i)}
                    >
                      &times;
                    </button>
                  </span>
                `,
              )}
              <input
                ?disabled=${disabled}
                placeholder=${fallbackChips.length === 0 ? "provider/model" : ""}
                @keydown=${handleChipKeydown}
                @blur=${(e: Event) => {
                  const input = e.target as HTMLInputElement;
                  const parsed = parseFallbackList(input.value);
                  if (parsed.length > 0) {
                    onModelFallbacksChange(agent.id, [...fallbackChips, ...parsed]);
                    input.value = "";
                  }
                }}
              />
            </div>
          </div>
        </div>
      </section>

      <section class="ov-panel">
        <div class="ov-panel__head">
          <div class="ov-panel__heading">
            <h3 class="ov-panel__title">Configuration</h3>
            <div class="ov-panel__sub">Model and workspace settings.</div>
          </div>
        </div>

        <div class="agent-config-grid">
          <div class="agent-config-cell">
            <span class="agent-config-cell__label">Workspace</span>
            <button
              type="button"
              class="workspace-link mono"
              style="padding: 0;"
              @click=${() => onSelectPanel("files")}
              title="Open Files tab"
            >
              ${workspace}
            </button>
          </div>
          <div class="agent-config-cell">
            <span class="agent-config-cell__label">Primary model</span>
            <span class="agent-config-cell__value mono">${modelLabel}</span>
          </div>
          <div class="agent-config-cell">
            <span class="agent-config-cell__label">Default</span>
            <span class="agent-config-cell__value">${isDefault ? "Yes" : "No"}</span>
          </div>
          <div class="agent-config-cell">
            <span class="agent-config-cell__label">Last active</span>
            <span class="agent-config-cell__value">n/a</span>
          </div>
        </div>
      </section>
    </div>
  `;
}
