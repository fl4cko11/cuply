import { html } from "lit";
import { ref } from "lit/directives/ref.js";
import {
  AGENT_WORKSPACE_PRESETS,
  type AgentWorkspacePresetId,
} from "../../../../src/shared/agent-presets.js";
import type { AgentCreatePresetChoice } from "../ui-types.ts";

export type AgentCreateDialogProps = {
  open: boolean;
  busy: boolean;
  error: string | null;
  name: string;
  preset: AgentCreatePresetChoice;
  onClose: () => void;
  onNameChange: (next: string) => void;
  onPresetChange: (next: AgentCreatePresetChoice) => void;
  onCreate: () => void;
};

function ensureModalOpen(el?: Element) {
  if (!(el instanceof HTMLDialogElement) || el.open) {
    return;
  }
  el.showModal();
}

function renderPresetCard(params: {
  id: AgentWorkspacePresetId;
  title: string;
  description: string;
  badge: string;
  tags: string[];
  selected: boolean;
  onSelect: (id: AgentWorkspacePresetId) => void;
}) {
  return html`
    <button
      type="button"
      class="agent-create-preset-card ${params.selected ? "agent-create-preset-card--active" : ""}"
      @click=${() => params.onSelect(params.id)}
    >
      <div class="agent-create-preset-card__top">
        <span class="agent-create-preset-card__badge">${params.badge}</span>
        <span class="agent-create-preset-card__check">${params.selected ? "Selected" : ""}</span>
      </div>
      <div class="agent-create-preset-card__title">${params.title}</div>
      <div class="agent-create-preset-card__desc">${params.description}</div>
      <div class="agent-create-preset-card__tags">
        ${params.tags.map((tag) => html`<span class="agent-create-preset-card__tag">${tag}</span>`)}
      </div>
    </button>
  `;
}

export function renderAgentCreateDialog(props: AgentCreateDialogProps) {
  if (!props.open) {
    return html``;
  }

  const canCreate = props.name.trim().length > 0 && !props.busy;

  return html`
    <dialog
      class="md-preview-dialog"
      ${ref(ensureModalOpen)}
      @click=${(event: Event) => {
        const dialog = event.currentTarget as HTMLDialogElement;
        if (event.target === dialog && !props.busy) {
          dialog.close();
        }
      }}
      @close=${props.onClose}
    >
      <div class="md-preview-dialog__panel agent-create-dialog">
        <div class="md-preview-dialog__header">
          <div>
            <div class="md-preview-dialog__title">Create agent</div>
            <div class="agent-create-dialog__sub">
              Pick a ready preset or start from scratch, then name the new agent.
            </div>
          </div>
          <button
            type="button"
            class="btn btn--sm"
            ?disabled=${props.busy}
            @click=${(event: Event) => {
              (event.currentTarget as HTMLElement).closest("dialog")?.close();
            }}
          >
            Close
          </button>
        </div>
        <div class="md-preview-dialog__body agent-create-dialog__body">
          ${props.error ? html`<div class="callout danger">${props.error}</div>` : html``}

          <section class="agent-create-dialog__section">
            <div class="cron-form-section__title">Preset</div>
            <div class="agent-create-preset-grid">
              <button
                type="button"
                class="agent-create-preset-card ${props.preset === "blank"
                  ? "agent-create-preset-card--active"
                  : ""}"
                @click=${() => props.onPresetChange("blank")}
              >
                <div class="agent-create-preset-card__top">
                  <span class="agent-create-preset-card__badge">Blank</span>
                  <span class="agent-create-preset-card__check"
                    >${props.preset === "blank" ? "Selected" : ""}</span
                  >
                </div>
                <div class="agent-create-preset-card__title">Start from scratch</div>
                <div class="agent-create-preset-card__desc">
                  Create a clean agent workspace with the standard OpenClaw bootstrap files and no
                  extra specialization.
                </div>
                <div class="agent-create-preset-card__tags">
                  <span class="agent-create-preset-card__tag">Manual setup</span>
                  <span class="agent-create-preset-card__tag">Default</span>
                </div>
              </button>
              ${AGENT_WORKSPACE_PRESETS.map((preset) =>
                renderPresetCard({
                  ...preset,
                  selected: props.preset === preset.id,
                  onSelect: props.onPresetChange,
                }),
              )}
            </div>
          </section>

          <section class="agent-create-dialog__section">
            <label class="field">
              <span class="field__label">Agent name</span>
              <input
                type="text"
                class="input"
                .value=${props.name}
                placeholder="e.g. Content Copilot"
                ?disabled=${props.busy}
                @input=${(event: Event) =>
                  props.onNameChange((event.target as HTMLInputElement).value)}
                @keydown=${(event: KeyboardEvent) => {
                  if (event.key === "Enter" && canCreate) {
                    props.onCreate();
                  }
                }}
              />
            </label>
          </section>
        </div>
        <div class="md-preview-dialog__header agent-create-dialog__footer">
          <div class="agent-create-dialog__footer-copy">
            The selected preset is written straight into the new agent workspace.
          </div>
          <div class="md-preview-dialog__actions">
            <button
              type="button"
              class="btn btn--sm"
              ?disabled=${props.busy}
              @click=${(event: Event) => {
                (event.currentTarget as HTMLElement).closest("dialog")?.close();
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              class="btn btn--sm primary"
              ?disabled=${!canCreate}
              @click=${props.onCreate}
            >
              ${props.busy ? "Creating..." : "Create agent"}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  `;
}
