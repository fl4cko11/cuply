import { html, nothing, type TemplateResult } from "lit";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import DOMPurify from "dompurify";
import { marked } from "marked";
import type { ChatProps } from "./chat.ts";
import {
  CHAT_ATTACHMENT_ACCEPT,
  isSupportedChatAttachmentMimeType,
} from "../chat/attachment-support.ts";
import { extractTextCached, extractThinkingCached } from "../chat/message-extract.ts";
import {
  buildToolCardSidebarContent,
  extractToolCards,
} from "../chat/tool-cards.ts";
import { normalizeMessage, normalizeRoleForGrouping } from "../chat/message-normalizer.ts";
import {
  SLASH_COMMANDS,
  CATEGORY_LABELS,
  getSlashCommandCompletions,
  getHiddenCommandCount,
  type SlashCommandDef,
  type SlashCommandCategory,
} from "../chat/slash-commands.ts";
import { icons } from "../icons.ts";
import type { ChatAttachment } from "../ui-types.ts";

marked.use({ async: false, breaks: true, gfm: true });

// ── Module-level UI state (no re-render needed for these) ─────────────────

let _logPanelOpen = false;
let _searchQuery = "";
let _chatSettingsOpen = false;
let _terminalOpen = false;
let _terminalDraft = "";
const _collapsedActivityEntryIds = new Set<string>();

// Ephemeral slash-menu state — mirrors the original chat view.
const slashState = {
  open: false,
  items: [] as SlashCommandDef[],
  index: 0,
  mode: "command" as "command" | "args",
  command: null as SlashCommandDef | null,
  argItems: [] as string[],
  expanded: false,
};

let _editingQueueId: string | null = null;
let _editingQueueDraft = "";

function resetSlashState() {
  slashState.mode = "command";
  slashState.command = null;
  slashState.argItems = [];
  slashState.items = [];
  slashState.expanded = false;
}

function updateSlashMenu(value: string, requestUpdate: () => void): void {
  const argMatch = value.match(/^\/(\S+)\s(.*)$/);
  if (argMatch) {
    const cmdName = argMatch[1].toLowerCase();
    const argFilter = argMatch[2].toLowerCase();
    const cmd = SLASH_COMMANDS.find((c) => c.name === cmdName);
    if (cmd?.argOptions?.length) {
      const filtered = argFilter
        ? cmd.argOptions.filter((opt) => opt.toLowerCase().startsWith(argFilter))
        : cmd.argOptions;
      if (filtered.length > 0) {
        slashState.mode = "args";
        slashState.command = cmd;
        slashState.argItems = filtered;
        slashState.open = true;
        slashState.index = 0;
        slashState.items = [];
        requestUpdate();
        return;
      }
    }
    slashState.open = false;
    resetSlashState();
    requestUpdate();
    return;
  }

  const match = value.match(/^\/(\S*)$/);
  if (match) {
    const items = getSlashCommandCompletions(match[1], { showAll: slashState.expanded });
    slashState.items = items;
    slashState.open = items.length > 0;
    slashState.index = 0;
    slashState.mode = "command";
    slashState.command = null;
    slashState.argItems = [];
  } else {
    slashState.open = false;
    resetSlashState();
  }
  requestUpdate();
}

function selectSlashCommand(
  cmd: SlashCommandDef,
  props: ChatProps,
  requestUpdate: () => void,
): void {
  if (cmd.argOptions?.length) {
    props.onDraftChange(`/${cmd.name} `);
    slashState.mode = "args";
    slashState.command = cmd;
    slashState.argItems = cmd.argOptions;
    slashState.open = true;
    slashState.index = 0;
    slashState.items = [];
    requestUpdate();
    return;
  }
  slashState.open = false;
  resetSlashState();
  if (cmd.executeLocal && !cmd.args) {
    props.onDraftChange(`/${cmd.name}`);
    requestUpdate();
    props.onSend();
  } else {
    props.onDraftChange(`/${cmd.name} `);
    requestUpdate();
  }
}

function tabCompleteSlashCommand(
  cmd: SlashCommandDef,
  props: ChatProps,
  requestUpdate: () => void,
): void {
  if (cmd.argOptions?.length) {
    props.onDraftChange(`/${cmd.name} `);
    slashState.mode = "args";
    slashState.command = cmd;
    slashState.argItems = cmd.argOptions;
    slashState.open = true;
    slashState.index = 0;
    slashState.items = [];
    requestUpdate();
    return;
  }
  slashState.open = false;
  resetSlashState();
  props.onDraftChange(cmd.args ? `/${cmd.name} ` : `/${cmd.name}`);
  requestUpdate();
}

function selectSlashArg(
  arg: string,
  props: ChatProps,
  requestUpdate: () => void,
  execute: boolean,
): void {
  const cmdName = slashState.command?.name ?? "";
  slashState.open = false;
  resetSlashState();
  props.onDraftChange(`/${cmdName} ${arg}`);
  requestUpdate();
  if (execute) props.onSend();
}

function renderSlashMenu(
  requestUpdate: () => void,
  props: ChatProps,
): TemplateResult | typeof nothing {
  if (!slashState.open) return nothing;

  if (slashState.mode === "args" && slashState.command && slashState.argItems.length > 0) {
    return html`
      <div class="slash-menu" role="listbox" aria-label="Command arguments">
        <div class="slash-menu-group">
          <div class="slash-menu-group__label">
            /${slashState.command.name} ${slashState.command.description}
          </div>
          ${slashState.argItems.map(
            (arg, i) => html`
              <div
                class="slash-menu-item ${i === slashState.index ? "slash-menu-item--active" : ""}"
                role="option"
                aria-selected=${i === slashState.index}
                @click=${() => selectSlashArg(arg, props, requestUpdate, true)}
                @mouseenter=${() => {
                  slashState.index = i;
                  requestUpdate();
                }}
              >
                ${slashState.command?.icon
                  ? html`<span class="slash-menu-icon">${icons[slashState.command.icon]}</span>`
                  : nothing}
                <span class="slash-menu-name">${arg}</span>
                <span class="slash-menu-desc">/${slashState.command?.name} ${arg}</span>
              </div>
            `,
          )}
        </div>
        <div class="slash-menu-footer">
          <kbd>↑↓</kbd> navigate <kbd>Tab</kbd> fill <kbd>Enter</kbd> run <kbd>Esc</kbd> close
        </div>
      </div>
    `;
  }

  if (slashState.items.length === 0) return nothing;

  const grouped = new Map<
    SlashCommandCategory,
    Array<{ cmd: SlashCommandDef; globalIdx: number }>
  >();
  for (let i = 0; i < slashState.items.length; i++) {
    const cmd = slashState.items[i];
    const cat = cmd.category ?? "session";
    let list = grouped.get(cat);
    if (!list) {
      list = [];
      grouped.set(cat, list);
    }
    list.push({ cmd, globalIdx: i });
  }

  const sections: TemplateResult[] = [];
  for (const [cat, entries] of grouped) {
    sections.push(html`
      <div class="slash-menu-group">
        <div class="slash-menu-group__label">${CATEGORY_LABELS[cat]}</div>
        ${entries.map(
          ({ cmd, globalIdx }) => html`
            <div
              class="slash-menu-item ${globalIdx === slashState.index
                ? "slash-menu-item--active"
                : ""}"
              role="option"
              aria-selected=${globalIdx === slashState.index}
              @click=${() => selectSlashCommand(cmd, props, requestUpdate)}
              @mouseenter=${() => {
                slashState.index = globalIdx;
                requestUpdate();
              }}
            >
              ${cmd.icon ? html`<span class="slash-menu-icon">${icons[cmd.icon]}</span>` : nothing}
              <span class="slash-menu-name">/${cmd.name}</span>
              ${cmd.args ? html`<span class="slash-menu-args">${cmd.args}</span>` : nothing}
              <span class="slash-menu-desc">${cmd.description}</span>
              ${cmd.argOptions?.length
                ? html`<span class="slash-menu-badge">${cmd.argOptions.length} options</span>`
                : cmd.executeLocal && !cmd.args
                  ? html`<span class="slash-menu-badge">instant</span>`
                  : nothing}
            </div>
          `,
        )}
      </div>
    `);
  }

  const hiddenCount = slashState.expanded ? 0 : getHiddenCommandCount();
  return html`
    <div class="slash-menu" role="listbox" aria-label="Slash commands">
      ${sections}
      ${hiddenCount > 0
        ? html`<button
            class="slash-menu-show-more"
            @click=${(e: Event) => {
              e.preventDefault();
              e.stopPropagation();
              slashState.expanded = true;
              updateSlashMenu(props.draft, requestUpdate);
            }}
          >
            Show ${hiddenCount} more command${hiddenCount !== 1 ? "s" : ""}
          </button>`
        : nothing}
      <div class="slash-menu-footer">
        <kbd>↑↓</kbd> navigate <kbd>Tab</kbd> fill <kbd>Enter</kbd> select <kbd>Esc</kbd> close
      </div>
    </div>
  `;
}

// ── Helpers ───────────────────────────────────────────────────────────────

interface MsgGroup {
  role: string;
  messages: unknown[];
}

function isUserRole(role: string): boolean {
  return role.toLowerCase() === "user";
}

function isSystemRole(role: string): boolean {
  return role.toLowerCase() === "system";
}

function groupMatchesQuery(group: MsgGroup, query: string): boolean {
  if (!query) return true;
  for (const msg of group.messages) {
    const text = extractTextCached(msg) ?? "";
    if (text.toLowerCase().includes(query)) return true;
  }
  return false;
}

function formatChatTimestamp(timestamp: number | null | undefined): string | null {
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) {
    return null;
  }
  return new Date(timestamp).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function generateAttachmentId(): string {
  return `att-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function handleSimpleFileSelect(e: Event, props: ChatProps) {
  const input = e.target as HTMLInputElement;
  if (!input.files || !props.onAttachmentsChange) {
    return;
  }
  const current = props.attachments ?? [];
  const additions: ChatAttachment[] = [];
  let pending = 0;
  for (const file of input.files) {
    if (!isSupportedChatAttachmentMimeType(file.type)) {
      continue;
    }
    pending += 1;
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      additions.push({
        id: generateAttachmentId(),
        dataUrl: reader.result as string,
        mimeType: file.type,
      });
      pending -= 1;
      if (pending === 0) {
        props.onAttachmentsChange?.([...current, ...additions]);
      }
    });
    reader.readAsDataURL(file);
  }
  input.value = "";
}

function renderSimpleAttachmentPreview(props: ChatProps): TemplateResult | typeof nothing {
  const attachments = props.attachments ?? [];
  if (attachments.length === 0) {
    return nothing;
  }
  return html`
    <div class="chat-attachments-preview chs-attachments-preview">
      ${attachments.map(
        (att) => html`
          <div class="chat-attachment-thumb">
            <img src=${att.dataUrl} alt="Attachment preview" />
            <button
              class="chat-attachment-remove"
              type="button"
              aria-label="Remove attachment"
              @click=${() => {
                const next = (props.attachments ?? []).filter((a) => a.id !== att.id);
                props.onAttachmentsChange?.(next);
              }}
            >
              &times;
            </button>
          </div>
        `,
      )}
    </div>
  `;
}

function groupMessages(messages: unknown[]): MsgGroup[] {
  const groups: MsgGroup[] = [];
  for (const msg of messages) {
    const n = normalizeMessage(msg);
    const role = normalizeRoleForGrouping(n.role);
    if (role === "tool" || role === "toolResult") continue;
    // system messages (slash-command results like /help) render as their own "system" group
    const groupRole = role === "system" ? "system" : role;
    const last = groups[groups.length - 1];
    if (last && last.role === groupRole) {
      last.messages.push(msg);
    } else {
      groups.push({ role: groupRole, messages: [msg] });
    }
  }
  return groups;
}

function renderMd(text: string): string {
  const raw = String(marked.parse(text));
  return DOMPurify.sanitize(raw, {
    ALLOWED_TAGS: [
      "p","br","strong","b","em","i","s","del","code","pre",
      "ul","ol","li","h1","h2","h3","h4","h5","h6",
      "a","blockquote","hr","table","thead","tbody","tr","th","td",
      "span","div",
    ],
    ALLOWED_ATTR: ["href","target","rel","class"],
  });
}

function highlightMatches(html: string, query: string): string {
  if (!query) return html;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Match either a full HTML tag (pass through) OR the query (wrap in <mark>).
  const pattern = new RegExp(`(<[^>]*>)|(${escaped})`, "gi");
  return html.replace(pattern, (_m, tag, match) =>
    tag ? tag : `<mark class="chs-mark">${match}</mark>`,
  );
}

function renderCronToggleIcon(hiddenCount: number): TemplateResult {
  return html`
    <span class="chs-settings-toggle-icon">
      <span aria-hidden="true">${icons.spark}</span>
      ${hiddenCount > 0
        ? html`<span class="chs-settings-toggle-badge">${hiddenCount}</span>`
        : nothing}
    </span>
  `;
}

function renderSearchField(requestUpdate: () => void): TemplateResult {
  return html`
    <div class="chs-search-wrap chs-search-wrap--topbar">
      <svg
        class="chs-search-icon"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <circle cx="11" cy="11" r="8"></circle>
        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
      </svg>
      <input
        class="chs-search"
        placeholder="Search…"
        type="search"
        autocomplete="off"
        .value=${_searchQuery}
        @input=${(e: Event) => {
          _searchQuery = (e.target as HTMLInputElement).value.toLowerCase();
          requestUpdate();
        }}
      />
    </div>
  `;
}

function avatarTpl(role: string, props: ChatProps): TemplateResult {
  if (isUserRole(role)) {
    return html`
      <div class="chs-av chs-av--user" aria-label="You">
        <span class="chs-av__ring"></span>
        <span class="chs-av__glyph">${icons.user}</span>
      </div>
    `;
  }
  if (props.assistantAvatarUrl) {
    return html`
      <div class="chs-av chs-av--bot chs-av--bot-image" aria-label=${props.assistantName ?? "Assistant"}>
        <span class="chs-av__ring"></span>
        <img class="chs-av__image" src=${props.assistantAvatarUrl} alt="" />
      </div>
    `;
  }
  return html`
    <div class="chs-av chs-av--bot" aria-label=${props.assistantName ?? "Assistant"}>
      <span class="chs-av__ring"></span>
      <span class="chs-av__glyph">${icons.spark}</span>
    </div>
  `;
}

function extractAttachmentSummary(msg: unknown): string {
  const n = normalizeMessage(msg);
  const labels: string[] = [];
  for (const item of n.content) {
    if (item.type === "attachment" && item.attachment) {
      const kind = item.attachment.kind;
      const labelPrefix =
        kind === "image"
          ? "Image"
          : kind === "audio"
            ? "Audio"
            : kind === "video"
              ? "Video"
              : "File";
      labels.push(`${labelPrefix}: ${item.attachment.label || kind}`);
    }
  }
  return labels.join("  ·  ");
}

type ActivityEntry = {
  id: string;
  kind: "reasoning" | "tool";
  title: string;
  body: string;
};

function syncCollapsedActivityEntries(entries: ActivityEntry[]): void {
  const validIds = new Set(entries.map((entry) => entry.id));
  for (const entryId of _collapsedActivityEntryIds) {
    if (!validIds.has(entryId)) {
      _collapsedActivityEntryIds.delete(entryId);
    }
  }
}

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function extractReasoningText(msg: unknown): string {
  return extractThinkingCached(msg)?.trim() ?? "";
}

function buildActivityEntries(props: ChatProps): ActivityEntry[] {
  const entries: ActivityEntry[] = (props.reasoningEntries ?? []).map((entry) => ({
    id: `persisted-reasoning:${entry.runId}:${entry.ts}`,
    kind: "reasoning",
    title: "Reasoning",
    body: entry.text,
  }));

  props.messages.forEach((msg, index) => {
    const normalized = normalizeMessage(msg);
    if (normalizeRoleForGrouping(normalized.role) !== "assistant") {
      return;
    }
    const reasoning = extractReasoningText(msg);
    if (!reasoning) {
      return;
    }
    entries.push({
      id: `reasoning:${normalized.timestamp ?? index}`,
      kind: "reasoning",
      title: "Reasoning",
      body: reasoning,
    });
  });

  props.toolMessages.forEach((msg, index) => {
    const cards = extractToolCards(msg, `tool-stream:${index}`);
    if (cards.length === 0) {
      const fallback = normalizeWhitespace(extractTextCached(msg) ?? "");
      if (!fallback) {
        return;
      }
      entries.push({
        id: `tool-fallback:${index}`,
        kind: "tool",
        title: `Tool ${index + 1}`,
        body: fallback,
      });
      return;
    }
    for (const card of cards) {
      const body = buildToolCardSidebarContent(card)
        .replace(/^##\s+.+$/m, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      entries.push({
        id: `${card.id}:${index}`,
        kind: "tool",
        title: card.name,
        body,
      });
    }
  });

  if (props.thinkingStream?.trim()) {
    entries.push({
      id: "reasoning:streaming",
      kind: "reasoning",
      title: "Live reasoning",
      body: props.thinkingStream.trim(),
    });
  }

  const seen = new Set<string>();
  return entries.filter((entry) => {
    const key = `${entry.kind}:${entry.body.trim()}`;
    if (!entry.body.trim() || seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

// ── Thinking toggle helper ─────────────────────────────────────────────────

function sendCmd(props: ChatProps, cmd: string) {
  const prev = props.draft;
  props.onDraftChange(cmd);
  // send on next microtask so Lit can propagate the draft change
  Promise.resolve().then(() => {
    props.onSend();
    // restore original draft after send clears it
    if (prev) {
      setTimeout(() => props.onDraftChange(prev), 50);
    }
  });
}

// ── Main render ───────────────────────────────────────────────────────────

export function renderChatSimpleTopbar(props: ChatProps): TemplateResult {
  const requestUpdate = props.onRequestUpdate ?? (() => {});
  const activityEntries = buildActivityEntries(props);
  syncCollapsedActivityEntries(activityEntries);
  const hasActivity = activityEntries.length > 0;

  return html`
    <div class="chs-topbar-tools">
      <div class="chs-topbar-island chs-topbar-island--center">${renderSearchField(requestUpdate)}</div>
      <div class="chs-topbar-island chs-topbar-island--actions">
        <button
          class="chs-icon-btn ${_logPanelOpen ? "chs-icon-btn--active" : ""}"
          title="Activity panel"
          @click=${() => {
            _logPanelOpen = !_logPanelOpen;
            requestUpdate();
          }}
        >
          <span class="chs-icon-btn__glyph" aria-hidden="true">${icons.barChart}</span>
          ${hasActivity ? html`<span class="chs-badge">${activityEntries.length}</span>` : nothing}
        </button>
      </div>
    </div>
  `;
}

export function renderChatSimple(props: ChatProps): TemplateResult {
  const allGroups = groupMessages(props.messages);
  const groups = _searchQuery
    ? allGroups.filter((g) => groupMatchesQuery(g, _searchQuery))
    : allGroups;
  const isEmpty = allGroups.length === 0 && !props.stream && !props.loading;
  const showBalanceTopUp =
    isEmpty && !props.canSend && !props.canAbort && Boolean(props.disabledReason);
  const noMatches = _searchQuery && groups.length === 0 && allGroups.length > 0;
  const activityEntries = buildActivityEntries(props);
  syncCollapsedActivityEntries(activityEntries);
  const hasStreamText = Boolean(props.stream && props.stream.trim().length > 0);
  const requestUpdate = props.onRequestUpdate ?? (() => {});
  const hideCronSessions = props.hideCronSessions ?? true;
  const hiddenCronSessionCount = props.hiddenCronSessionCount ?? 0;
  const settingsDisabled = !props.canSend && !props.canAbort;
  const queuedCount = props.queue.length;
  const canSubmitDraft = Boolean(props.draft.trim() || (props.attachments?.length ?? 0) > 0);

  return html`
    <div class="chs-root ${_logPanelOpen ? "chs-root--panel" : ""}" id="chs-root">

      <!-- ── Body ── -->
      <div class="chs-body">

        <!-- Feed -->
        <div class="chs-feed-wrap">
          <div class="chs-feed" id="chs-feed">

            ${showBalanceTopUp ? html`
              <div class="chs-empty">
                <div class="chs-empty-glyph">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" stroke-width="1.8"
                    stroke-linecap="round" stroke-linejoin="round">
                    <rect x="2.75" y="5.25" width="18.5" height="13.5" rx="3"/>
                    <path d="M2.75 10.5h18.5"/>
                    <path d="M7 15.5h3.5"/>
                  </svg>
                </div>
                <p class="chs-empty-title">Top up your balance to continue chatting</p>
                <p class="chs-empty-sub" style="max-width: 460px; text-align: center;">
                  Your workspace is connected, but messaging is currently paused until your balance is restored.
                </p>
                <a
                  class="chs-empty-cta"
                  href="https://www.lumeris.online/credits.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  style="
                    display:inline-flex;
                    align-items:center;
                    justify-content:center;
                    gap:8px;
                    margin-top:10px;
                    padding:12px 18px;
                    border-radius:14px;
                    background:linear-gradient(180deg, rgba(87,160,255,0.96), rgba(63,130,230,0.96));
                    color:#f8fbff;
                    text-decoration:none;
                    font-weight:600;
                    box-shadow:0 16px 36px rgba(37, 97, 183, 0.28);
                  "
                >
                  Manage billing on Lumeris
                </a>
                <p class="chs-empty-sub" style="margin-top: 14px; max-width: 520px; text-align: center;">
                  ${props.disabledReason}
                </p>
              </div>` : isEmpty ? html`
              <div class="chs-empty">
                <div class="chs-empty-glyph">
                  ${props.assistantAvatarUrl
                    ? html`<img src=${props.assistantAvatarUrl} alt="" />`
                    : icons.messageSquare}
                </div>
                <div class="chs-empty-copy">
                  <p class="chs-empty-title">${props.assistantName ?? "Assistant"}</p>
                  <p class="chs-empty-sub">How can I help you today?</p>
                </div>
              </div>` : nothing}

            ${noMatches ? html`
              <div class="chs-empty chs-empty--search">
                <p class="chs-empty-sub">No messages match "${_searchQuery}".</p>
              </div>` : nothing}

            ${groups.map(g => {
              if (isSystemRole(g.role)) {
                return html`
                  <div class="chs-group chs-group--system">
                    <div class="chs-bubbles">
                      ${g.messages.map(msg => {
                        const text = extractTextCached(msg) ?? "";
                        if (!text) return nothing;
                        return html`<div class="chs-bubble chs-bubble--system">
                          ${unsafeHTML(highlightMatches(renderMd(text), _searchQuery))}
                        </div>`;
                      })}
                    </div>
                  </div>`;
              }
              const isUser = isUserRole(g.role);
              return html`
                <div class="chs-group ${isUser ? "chs-group--user" : "chs-group--bot"}">
                  <div class="chs-av-wrap">${avatarTpl(g.role, props)}</div>
                  <div class="chs-bubbles">
                    ${g.messages.map(msg => {
                      const text = extractTextCached(msg) ?? "";
                      const attachments = extractAttachmentSummary(msg);
                      if (!text && !attachments) {
                        return isUser
                          ? html`<div class="chs-bubble chs-bubble--empty">—</div>`
                          : nothing;
                      }
                      return html`<div class="chs-bubble">
                        ${text ? unsafeHTML(highlightMatches(renderMd(text), _searchQuery)) : nothing}
                        ${attachments ? html`<div class="chs-attach">${attachments}</div>` : nothing}
                      </div>`;
                    })}
                    <div class="chs-group-meta">
                      ${formatChatTimestamp(
                        g.messages.length > 0
                          ? normalizeMessage(g.messages[g.messages.length - 1]).timestamp ?? null
                          : null,
                      )}
                    </div>
                  </div>
                </div>`;
            })}

            ${props.stream !== null ? html`
              <div class="chs-group chs-group--bot chs-group--live">
                <div class="chs-av-wrap">${avatarTpl("assistant", props)}</div>
                <div class="chs-bubbles">
                  ${hasStreamText
                    ? html`<div class="chs-bubble chs-bubble--stream">
                        <div class="chs-stream-label">Responding</div>
                        ${unsafeHTML(renderMd(props.stream ?? ""))}
                        <span class="chs-stream-cursor" aria-hidden="true"></span>
                      </div>`
                    : html`<div class="chs-bubble chs-bubble--typing">
                        <div class="chs-stream-label">Thinking</div>
                        <div class="chs-dots"><span></span><span></span><span></span></div>
                      </div>`}
                </div>
              </div>` : nothing}

            ${props.loading && !props.stream ? html`
              <div class="chs-group chs-group--bot">
                <div class="chs-av-wrap">${avatarTpl("assistant", props)}</div>
                <div class="chs-bubbles">
                  <div class="chs-dots"><span></span><span></span><span></span></div>
                </div>
              </div>` : nothing}

            ${queuedCount > 0
              ? html`
                  <div class="chs-queue-block" role="status" aria-live="polite">
                    <div class="chs-queue-block__head">
                      <span class="chs-queue-block__eyebrow">Queue</span>
                      <span class="chs-queue-block__count">${queuedCount}</span>
                    </div>
                    <div class="chs-queue-block__list">
                      ${props.queue.map((item, index) => {
                        const isEditing = _editingQueueId === item.id;
                        const summary =
                          item.text.trim() ||
                          (item.attachments?.length
                            ? `Attached file${item.attachments.length > 1 ? "s" : ""} (${item.attachments.length})`
                            : "Queued message");
                        return html`
                          <div class="chs-queue-card">
                            <div class="chs-queue-card__meta">
                              <span>Queued #${index + 1}</span>
                              <span>${formatChatTimestamp(item.createdAt) ?? ""}</span>
                            </div>
                            ${isEditing
                              ? html`
                                  <textarea
                                    class="chs-queue-card__editor"
                                    .value=${_editingQueueDraft}
                                    @input=${(e: Event) => {
                                      _editingQueueDraft = (e.target as HTMLTextAreaElement).value;
                                      requestUpdate();
                                    }}
                                  ></textarea>
                                  <div class="chs-queue-card__actions">
                                    <button
                                      type="button"
                                      class="btn btn--sm"
                                      @click=${() => {
                                        _editingQueueId = null;
                                        _editingQueueDraft = "";
                                        requestUpdate();
                                      }}
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      class="btn btn--sm primary"
                                      @click=${() => {
                                        props.onQueueUpdate?.(item.id, _editingQueueDraft);
                                        _editingQueueId = null;
                                        _editingQueueDraft = "";
                                        requestUpdate();
                                      }}
                                    >
                                      Save
                                    </button>
                                  </div>
                                `
                              : html`
                                  <div class="chs-queue-card__text">${summary}</div>
                                  ${item.attachments?.length
                                    ? html`
                                        <div class="chs-queue-card__attachments">
                                          ${item.attachments.length} file${item.attachments.length > 1
                                            ? "s"
                                            : ""}
                                        </div>
                                      `
                                    : nothing}
                                  <div class="chs-queue-card__actions">
                                    <button
                                      type="button"
                                      class="btn btn--sm btn--ghost"
                                      ?disabled=${!props.onQueueUpdate || Boolean(item.pendingRunId)}
                                      @click=${() => {
                                        _editingQueueId = item.id;
                                        _editingQueueDraft = item.text;
                                        requestUpdate();
                                      }}
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      class="btn btn--sm btn--ghost"
                                      @click=${() => props.onQueueRemove(item.id)}
                                    >
                                      Delete
                                    </button>
                                  </div>
                                `}
                          </div>
                        `;
                      })}
                    </div>
                  </div>
                `
              : nothing}

          </div>

          <!-- Input -->
          <div class="chs-input-area">
            ${_terminalOpen
              ? html`
                  <div class="chs-terminal-panel">
                    <div class="chs-terminal-panel__head">
                      <div>
                        <div class="chs-terminal-panel__eyebrow">Container terminal</div>
                        <div class="chs-terminal-panel__title">Run an OpenClaw command</div>
                      </div>
                      <button
                        type="button"
                        class="chs-terminal-panel__close"
                        @click=${() => {
                          _terminalOpen = false;
                          requestUpdate();
                        }}
                      >
                        ${icons.x}
                      </button>
                    </div>
                    <div class="chs-terminal-panel__body">
                      <textarea
                        class="chs-terminal-panel__input"
                        placeholder="openclaw channels status --probe"
                        .value=${_terminalDraft}
                        @input=${(e: Event) => {
                          _terminalDraft = (e.target as HTMLTextAreaElement).value;
                          requestUpdate();
                        }}
                      ></textarea>
                      <div class="chs-terminal-panel__hint">
                        Команда будет отправлена в чат как <span class="mono">/bash ...</span>.
                      </div>
                      <div class="chs-terminal-panel__actions">
                        <button
                          type="button"
                          class="btn btn--sm"
                          @click=${() => {
                            _terminalDraft = "";
                            _terminalOpen = false;
                            requestUpdate();
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          class="btn btn--sm primary"
                          ?disabled=${!props.canSend || !_terminalDraft.trim()}
                          @click=${() => {
                            sendCmd(props, `/bash ${_terminalDraft.trim()}`);
                            _terminalDraft = "";
                            _terminalOpen = false;
                            requestUpdate();
                          }}
                        >
                          Run command
                        </button>
                      </div>
                    </div>
                  </div>
                `
              : nothing}
            <div class="chs-input-box">
              ${renderSlashMenu(requestUpdate, props)}
              ${renderSimpleAttachmentPreview(props)}
              <input
                type="file"
                accept=${CHAT_ATTACHMENT_ACCEPT}
                multiple
                class="agent-chat__file-input"
                @change=${(e: Event) => handleSimpleFileSelect(e, props)}
              />
              <textarea
                class="chs-input"
                placeholder="Message…"
                .value=${props.draft}
                ?disabled=${!props.canSend && !props.canAbort}
                @input=${(e: Event) => {
                  const el = e.target as HTMLTextAreaElement;
                  props.onDraftChange(el.value);
                  el.style.height = "auto";
                  el.style.height = Math.min(el.scrollHeight, 200) + "px";
                  updateSlashMenu(el.value, requestUpdate);
                }}
                @blur=${() => {
                  // Delay close so click on menu item fires first.
                  setTimeout(() => {
                    if (slashState.open) {
                      slashState.open = false;
                      resetSlashState();
                      requestUpdate();
                    }
                  }, 150);
                }}
                @keydown=${(e: KeyboardEvent) => {
                  // Slash menu — arg mode
                  if (
                    slashState.open &&
                    slashState.mode === "args" &&
                    slashState.argItems.length > 0
                  ) {
                    const len = slashState.argItems.length;
                    switch (e.key) {
                      case "ArrowDown":
                        e.preventDefault();
                        slashState.index = (slashState.index + 1) % len;
                        requestUpdate();
                        return;
                      case "ArrowUp":
                        e.preventDefault();
                        slashState.index = (slashState.index - 1 + len) % len;
                        requestUpdate();
                        return;
                      case "Tab":
                        e.preventDefault();
                        selectSlashArg(
                          slashState.argItems[slashState.index],
                          props,
                          requestUpdate,
                          false,
                        );
                        return;
                      case "Enter":
                        e.preventDefault();
                        selectSlashArg(
                          slashState.argItems[slashState.index],
                          props,
                          requestUpdate,
                          true,
                        );
                        return;
                      case "Escape":
                        e.preventDefault();
                        slashState.open = false;
                        resetSlashState();
                        requestUpdate();
                        return;
                    }
                  }
                  // Slash menu — command mode
                  if (slashState.open && slashState.items.length > 0) {
                    const len = slashState.items.length;
                    switch (e.key) {
                      case "ArrowDown":
                        e.preventDefault();
                        slashState.index = (slashState.index + 1) % len;
                        requestUpdate();
                        return;
                      case "ArrowUp":
                        e.preventDefault();
                        slashState.index = (slashState.index - 1 + len) % len;
                        requestUpdate();
                        return;
                      case "Tab":
                        e.preventDefault();
                        tabCompleteSlashCommand(
                          slashState.items[slashState.index],
                          props,
                          requestUpdate,
                        );
                        return;
                      case "Enter":
                        e.preventDefault();
                        selectSlashCommand(
                          slashState.items[slashState.index],
                          props,
                          requestUpdate,
                        );
                        return;
                      case "Escape":
                        e.preventDefault();
                        slashState.open = false;
                        resetSlashState();
                        requestUpdate();
                        return;
                    }
                  }
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (props.canSend && canSubmitDraft) props.onSend();
                  }
                }}
              ></textarea>
              <div class="chs-input-btn-wrap">
                <button
                  type="button"
                  class="chs-attach-btn"
                  ?disabled=${!props.connected}
                  title="Attach file"
                  aria-label="Attach file"
                  @click=${() => {
                    document.querySelector<HTMLInputElement>(".agent-chat__file-input")?.click();
                  }}
                >
                  ${icons.paperclip}
                </button>
                <button
                  type="button"
                  class="chs-terminal-btn ${_terminalOpen ? "is-active" : ""}"
                  ?disabled=${settingsDisabled}
                  title="Open terminal command runner"
                  @click=${() => {
                    _terminalOpen = !_terminalOpen;
                    requestUpdate();
                  }}
                >
                  <span class="chs-terminal-btn__glyph">${icons.terminal}</span>
                  <span class="chs-terminal-btn__label">Terminal</span>
                </button>
                <div class="chs-chat-settings">
                  <button
                    class="chs-settings-btn"
                    ?disabled=${settingsDisabled}
                    title="Chat settings"
                    aria-label="Chat settings"
                    aria-expanded=${String(_chatSettingsOpen)}
                    @click=${() => {
                      _chatSettingsOpen = !_chatSettingsOpen;
                      requestUpdate();
                    }}
                  >
                    <span class="chs-settings-btn__glyph" aria-hidden="true">${icons.settings}</span>
                  </button>
                  ${_chatSettingsOpen
                    ? html`<div class="chs-settings-menu">
                        <div class="chs-settings-menu__head">
                          <div class="chs-settings-menu__eyebrow">Chat controls</div>
                          <div class="chs-settings-menu__title">Visible surfaces</div>
                        </div>
                        <button
                          class="chs-settings-toggle ${props.showThinking ? "is-active" : ""}"
                          ?disabled=${props.loading}
                          @click=${() => {
                            props.onToggleShowThinking?.();
                            requestUpdate();
                          }}
                        >
                          <span class="chs-settings-toggle__icon" aria-hidden="true"
                            >${icons.brain}</span
                          >
                          <span class="chs-settings-toggle__copy">
                            <span class="chs-settings-toggle__label">Reasoning</span>
                            <span class="chs-settings-toggle__meta">
                              ${props.showThinking ? "Visible" : "Hidden"}
                            </span>
                          </span>
                        </button>
                        <button
                          class="chs-settings-toggle ${props.showToolCalls ? "is-active" : ""}"
                          ?disabled=${props.loading}
                          @click=${() => {
                            props.onToggleShowToolCalls?.();
                            requestUpdate();
                          }}
                        >
                          <span class="chs-settings-toggle__icon" aria-hidden="true"
                            >${icons.wrench}</span
                          >
                          <span class="chs-settings-toggle__copy">
                            <span class="chs-settings-toggle__label">Tool activity</span>
                            <span class="chs-settings-toggle__meta">
                              ${props.showToolCalls ? "Visible" : "Hidden"}
                            </span>
                          </span>
                        </button>
                        <button
                          class="chs-settings-toggle ${hideCronSessions ? "is-active" : ""}"
                          @click=${() => {
                            props.onToggleHideCronSessions?.();
                            requestUpdate();
                          }}
                        >
                          <span class="chs-settings-toggle__icon">
                            ${renderCronToggleIcon(hiddenCronSessionCount)}
                          </span>
                          <span class="chs-settings-toggle__copy">
                            <span class="chs-settings-toggle__label">Automation sessions</span>
                            <span class="chs-settings-toggle__meta">
                              ${hideCronSessions
                                ? hiddenCronSessionCount > 0
                                  ? `Hidden ${hiddenCronSessionCount}`
                                  : "Hidden"
                                : "Shown"}
                            </span>
                          </span>
                        </button>
                      </div>`
                    : nothing}
                </div>
                ${props.canAbort
                  ? html`<button class="chs-send-btn chs-send-btn--stop"
                      @click=${() => props.onAbort?.()}>
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
                        <rect x="4" y="4" width="16" height="16" rx="3"/>
                      </svg>
                    </button>`
                  : html`<button class="chs-send-btn"
                      ?disabled=${!props.canSend || !canSubmitDraft}
                      @click=${() => props.onSend()}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
                        stroke="currentColor" stroke-width="2.2"
                        stroke-linecap="round" stroke-linejoin="round">
                        <line x1="12" y1="19" x2="12" y2="5"/>
                        <polyline points="5 12 12 5 19 12"/>
                      </svg>
                    </button>`}
              </div>
            </div>
            ${!props.connected
              ? html`<p class="chs-status">Connecting…</p>`
              : props.error
              ? html`<p class="chs-status chs-status--err">${props.error}</p>`
              : !props.canSend && !props.canAbort && props.disabledReason
              ? html`<p class="chs-status">${props.disabledReason}</p>`
              : nothing}
          </div>
        </div>

        <!-- Activity / tool log side panel -->
        <aside class="chs-panel" id="chs-panel">
          <div class="chs-panel-hd">
            <span>Activity</span>
            <button class="chs-icon-btn" title="Close panel" @click=${(e: MouseEvent) => {
              _logPanelOpen = false;
              requestUpdate();
            }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>
          <div class="chs-panel-bd">
            ${activityEntries.length === 0
              ? html`<p class="chs-panel-empty">No activity yet.<br/>Reasoning and tool calls will appear here.</p>`
              : activityEntries.map(
                  (entry) => {
                    const isCollapsed = _collapsedActivityEntryIds.has(entry.id);
                    return html`
                    <div class="chs-log chs-log--${entry.kind} ${isCollapsed ? "chs-log--collapsed" : ""}">
                      <button
                        class="chs-log-name chs-log-name--toggle ${isCollapsed ? "chs-log-name--collapsed" : ""}"
                        type="button"
                        aria-expanded=${String(!isCollapsed)}
                        @click=${() => {
                          if (isCollapsed) {
                            _collapsedActivityEntryIds.delete(entry.id);
                          } else {
                            _collapsedActivityEntryIds.add(entry.id);
                          }
                          requestUpdate();
                        }}
                      >
                        <span class="chs-log-kind">${entry.kind}</span>
                        <span>${entry.title}</span>
                        <span class="chs-log-toggle" aria-hidden="true">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                            stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            ${isCollapsed
                              ? html`<polyline points="9 18 15 12 9 6"/>`
                              : html`<polyline points="6 9 12 15 18 9"/>`}
                          </svg>
                        </span>
                      </button>
                      ${isCollapsed
                        ? nothing
                        : html`<div class="chs-log-body chs-log-body--rich">
                        ${unsafeHTML(renderMd(entry.body))}
                      </div>`}
                    </div>
                  `;
                  },
                )}
          </div>
        </aside>

      </div>
    </div>
  `;
}
