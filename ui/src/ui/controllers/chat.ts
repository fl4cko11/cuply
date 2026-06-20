import { resetToolStream } from "../app-tool-stream.ts";
import { extractText, extractThinking } from "../chat/message-extract.ts";
import { formatConnectError } from "../connect-error.ts";
import { GatewayRequestError, type GatewayBrowserClient } from "../gateway.ts";
import { normalizeLowercaseStringOrEmpty } from "../string-coerce.ts";
import type { ChatAttachment } from "../ui-types.ts";
import { generateUUID } from "../uuid.ts";
import {
  formatMissingOperatorReadScopeMessage,
  isMissingOperatorReadScopeError,
} from "./scope-errors.ts";

const SILENT_REPLY_PATTERN = /^\s*NO_REPLY\s*$/;
const SYNTHETIC_TRANSCRIPT_REPAIR_RESULT =
  "[openclaw] missing tool result in session history; inserted synthetic error result for transcript repair.";
const STARTUP_CHAT_HISTORY_RETRY_TIMEOUT_MS = 60_000;
const STARTUP_CHAT_HISTORY_DEFAULT_RETRY_MS = 500;
const STARTUP_CHAT_HISTORY_MAX_RETRY_MS = 5_000;
const chatHistoryRequestVersions = new WeakMap<object, number>();

function beginChatHistoryRequest(state: ChatState): number {
  const key = state as object;
  const nextVersion = (chatHistoryRequestVersions.get(key) ?? 0) + 1;
  chatHistoryRequestVersions.set(key, nextVersion);
  return nextVersion;
}

function isLatestChatHistoryRequest(state: ChatState, version: number): boolean {
  return chatHistoryRequestVersions.get(state as object) === version;
}

function shouldApplyChatHistoryResult(
  state: ChatState,
  version: number,
  sessionKey: string,
): boolean {
  return isLatestChatHistoryRequest(state, version) && state.sessionKey === sessionKey;
}

function isSilentReplyStream(text: string): boolean {
  return SILENT_REPLY_PATTERN.test(text);
}
/** Client-side defense-in-depth: detect assistant messages whose text is purely NO_REPLY. */
function isAssistantSilentReply(message: unknown): boolean {
  if (!message || typeof message !== "object") {
    return false;
  }
  const entry = message as Record<string, unknown>;
  const role = normalizeLowercaseStringOrEmpty(entry.role);
  if (role !== "assistant") {
    return false;
  }
  // entry.text takes precedence — matches gateway extractAssistantTextForSilentCheck
  if (typeof entry.text === "string") {
    return isSilentReplyStream(entry.text);
  }
  const text = extractText(message);
  return typeof text === "string" && isSilentReplyStream(text);
}

function isSyntheticTranscriptRepairToolResult(message: unknown): boolean {
  if (!message || typeof message !== "object") {
    return false;
  }
  const entry = message as Record<string, unknown>;
  const role = normalizeLowercaseStringOrEmpty(entry.role);
  if (role !== "toolresult") {
    return false;
  }
  const text = extractText(message);
  return typeof text === "string" && text.trim() === SYNTHETIC_TRANSCRIPT_REPAIR_RESULT;
}

function shouldHideHistoryMessage(message: unknown): boolean {
  return isAssistantSilentReply(message) || isSyntheticTranscriptRepairToolResult(message);
}

function isRetryableStartupUnavailable(err: unknown, method: string): err is GatewayRequestError {
  if (!(err instanceof GatewayRequestError)) {
    return false;
  }
  if (err.gatewayCode !== "UNAVAILABLE" || !err.retryable) {
    return false;
  }
  const details = err.details;
  if (!details || typeof details !== "object") {
    return true;
  }
  const detailMethod = (details as { method?: unknown }).method;
  return typeof detailMethod !== "string" || detailMethod === method;
}

function resolveStartupRetryDelayMs(err: GatewayRequestError): number {
  const retryAfterMs =
    typeof err.retryAfterMs === "number" ? err.retryAfterMs : STARTUP_CHAT_HISTORY_DEFAULT_RETRY_MS;
  return Math.min(Math.max(retryAfterMs, 100), STARTUP_CHAT_HISTORY_MAX_RETRY_MS);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type ChatState = {
  client: GatewayBrowserClient | null;
  connected: boolean;
  sessionKey: string;
  chatLoading: boolean;
  chatMessages: unknown[];
  chatThinkingLevel: string | null;
  chatThinkingStream: string | null;
  chatReasoningEntries: Array<{ runId: string; text: string; ts: number }>;
  chatSending: boolean;
  chatMessage: string;
  chatAttachments: ChatAttachment[];
  chatRunId: string | null;
  chatStream: string | null;
  chatStreamStartedAt: number | null;
  lastError: string | null;
};

export type ChatEventPayload = {
  runId: string;
  sessionKey: string;
  state: "delta" | "final" | "aborted" | "error";
  message?: unknown;
  errorMessage?: string;
};

type OptimisticChatMessage = {
  role: "user";
  content: Array<Record<string, unknown>>;
  timestamp: number;
  clientOptimistic?: boolean;
  clientRunId?: string;
};

function upsertReasoningEntry(
  state: Pick<ChatState, "chatReasoningEntries">,
  entry: { runId: string; text: string; ts: number },
) {
  const existingIndex = state.chatReasoningEntries.findIndex((item) => item.runId === entry.runId);
  state.chatReasoningEntries =
    existingIndex >= 0
      ? state.chatReasoningEntries.map((item, index) => (index === existingIndex ? entry : item))
      : [...state.chatReasoningEntries, entry];
}

function deriveReasoningEntriesFromMessages(
  sessionKey: string,
  messages: unknown[],
): Array<{ runId: string; text: string; ts: number }> {
  return messages
    .map((message, index) => {
      const reasoning = extractThinking(message);
      if (!reasoning?.trim()) {
        return null;
      }
      const entry = message as { runId?: unknown; timestamp?: unknown };
      return {
        runId:
          typeof entry.runId === "string" && entry.runId.trim()
            ? entry.runId
            : `history:${sessionKey}:${index}`,
        text: reasoning.trim(),
        ts: typeof entry.timestamp === "number" ? entry.timestamp : Date.now(),
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
}

function collectActiveOptimisticMessages(state: ChatState): OptimisticChatMessage[] {
  const activeRunId = state.chatRunId?.trim();
  if (!activeRunId) {
    return [];
  }
  return state.chatMessages.filter((message): message is OptimisticChatMessage => {
    if (!message || typeof message !== "object") {
      return false;
    }
    const candidate = message as Record<string, unknown>;
    return (
      candidate.clientOptimistic === true &&
      candidate.clientRunId === activeRunId &&
      candidate.role === "user"
    );
  });
}

function shouldAdoptIncomingRunId(state: ChatState, payload: ChatEventPayload): boolean {
  if (!state.chatRunId || payload.runId === state.chatRunId || payload.sessionKey !== state.sessionKey) {
    return false;
  }
  const hasVisibleLiveOutput = Boolean(
    (state.chatStream && state.chatStream.trim().length > 0) ||
      (state.chatThinkingStream && state.chatThinkingStream.trim().length > 0),
  );
  if (hasVisibleLiveOutput) {
    return false;
  }
  return collectActiveOptimisticMessages(state).length > 0;
}

function maybeResetToolStream(state: ChatState) {
  const toolHost = state as ChatState & Partial<Parameters<typeof resetToolStream>[0]>;
  if (
    toolHost.toolStreamById instanceof Map &&
    Array.isArray(toolHost.toolStreamOrder) &&
    Array.isArray(toolHost.chatToolMessages) &&
    Array.isArray(toolHost.chatStreamSegments)
  ) {
    resetToolStream(toolHost as Parameters<typeof resetToolStream>[0]);
  }
}

export async function loadChatHistory(state: ChatState) {
  if (!state.client || !state.connected) {
    return;
  }
  const sessionKey = state.sessionKey;
  const requestVersion = beginChatHistoryRequest(state);
  const startedAt = Date.now();
  const hasActiveRun = Boolean(state.chatRunId?.trim());
  const activeThinkingStream = hasActiveRun ? state.chatThinkingStream : null;
  const activeTextStream = hasActiveRun ? state.chatStream : null;
  const activeStreamStartedAt = hasActiveRun ? state.chatStreamStartedAt : null;
  state.chatLoading = true;
  state.lastError = null;
  try {
    let res: { messages?: Array<unknown>; thinkingLevel?: string };
    for (;;) {
      try {
        res = await state.client.request<{ messages?: Array<unknown>; thinkingLevel?: string }>(
          "chat.history",
          {
            sessionKey,
            limit: 200,
          },
        );
        break;
      } catch (err) {
        if (!shouldApplyChatHistoryResult(state, requestVersion, sessionKey)) {
          return;
        }
        const withinStartupRetryWindow =
          Date.now() - startedAt < STARTUP_CHAT_HISTORY_RETRY_TIMEOUT_MS;
        if (withinStartupRetryWindow && isRetryableStartupUnavailable(err, "chat.history")) {
          await sleep(resolveStartupRetryDelayMs(err));
          if (!state.client || !state.connected) {
            return;
          }
          continue;
        }
        throw err;
      }
    }
    if (!shouldApplyChatHistoryResult(state, requestVersion, sessionKey)) {
      return;
    }
    const existingReasoningEntries = [...state.chatReasoningEntries];
    const optimisticMessages = collectActiveOptimisticMessages(state);
    const messages = Array.isArray(res.messages) ? res.messages : [];
    state.chatMessages = [
      ...messages.filter((message) => !shouldHideHistoryMessage(message)),
      ...optimisticMessages,
    ];
    state.chatThinkingLevel = res.thinkingLevel ?? null;
    state.chatThinkingStream = hasActiveRun ? activeThinkingStream : null;
    const historyReasoningEntries = deriveReasoningEntriesFromMessages(sessionKey, state.chatMessages);
    const historyRunIds = new Set(historyReasoningEntries.map((entry) => entry.runId));
    const preservedReasoningEntries = existingReasoningEntries.filter(
      (entry) => entry.runId.trim() && !historyRunIds.has(entry.runId),
    );
    state.chatReasoningEntries = [...historyReasoningEntries, ...preservedReasoningEntries];
    if (!hasActiveRun) {
      // Once the run is finished, history is the source of truth and any
      // leftover streaming artifacts would only duplicate rendered content.
      maybeResetToolStream(state);
      state.chatStream = null;
      state.chatStreamStartedAt = null;
    } else {
      state.chatStream = activeTextStream;
      state.chatStreamStartedAt = activeStreamStartedAt;
    }
  } catch (err) {
    if (!shouldApplyChatHistoryResult(state, requestVersion, sessionKey)) {
      return;
    }
    if (isMissingOperatorReadScopeError(err)) {
      state.chatMessages = [];
      state.chatThinkingLevel = null;
      state.lastError = formatMissingOperatorReadScopeMessage("existing chat history");
    } else {
      state.lastError = String(err);
    }
  } finally {
    if (isLatestChatHistoryRequest(state, requestVersion)) {
      state.chatLoading = false;
    }
  }
}

function dataUrlToBase64(dataUrl: string): { content: string; mimeType: string } | null {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) {
    return null;
  }
  return { mimeType: match[1], content: match[2] };
}

function isImageAttachment(attachment: ChatAttachment): boolean {
  return attachment.mimeType.startsWith("image/");
}

function decodeAttachmentTextContent(attachment: ChatAttachment): string | null {
  const parsed = dataUrlToBase64(attachment.dataUrl);
  if (!parsed || parsed.mimeType.startsWith("image/")) {
    return null;
  }
  if (
    !parsed.mimeType.startsWith("text/") &&
    parsed.mimeType !== "application/json" &&
    parsed.mimeType !== "application/xml"
  ) {
    return null;
  }
  try {
    const binary = atob(parsed.content);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  } catch {
    return null;
  }
}

function buildMessageWithFileContext(message: string, attachments?: ChatAttachment[]): string {
  if (!attachments || attachments.length === 0) {
    return message;
  }
  const fileBlocks = attachments
    .filter((attachment) => !isImageAttachment(attachment))
    .map((attachment) => {
      const label = attachment.fileName?.trim() || "attached-file";
      const decodedText = decodeAttachmentTextContent(attachment)?.trim();
      if (!decodedText) {
        return `[Attached file: ${label} (${attachment.mimeType || "unknown"})]`;
      }
      const shortened = decodedText.length > 12_000 ? `${decodedText.slice(0, 12_000)}\n…` : decodedText;
      return `Attached file: ${label}\n\`\`\`\n${shortened}\n\`\`\``;
    })
    .filter(Boolean);
  if (fileBlocks.length === 0) {
    return message;
  }
  const separator = message.trim() ? "\n\n" : "";
  return `${message}${separator}${fileBlocks.join("\n\n")}`;
}

function buildApiAttachments(attachments?: ChatAttachment[]) {
  const hasAttachments = attachments && attachments.length > 0;
  return hasAttachments
    ? attachments
        .map((att) => {
          const parsed = dataUrlToBase64(att.dataUrl);
          if (!parsed) {
            return null;
          }
          return {
            type: parsed.mimeType.startsWith("image/") ? "image" : "file",
            mimeType: parsed.mimeType,
            fileName: att.fileName,
            content: parsed.content,
          };
        })
        .filter((a): a is NonNullable<typeof a> => a !== null)
    : undefined;
}

async function requestChatSend(
  state: ChatState,
  params: { message: string; attachments?: ChatAttachment[]; runId: string },
) {
  await state.client!.request("chat.send", {
    sessionKey: state.sessionKey,
    message: params.message,
    deliver: false,
    idempotencyKey: params.runId,
    attachments: buildApiAttachments(params.attachments),
  });
}

type AssistantMessageNormalizationOptions = {
  roleRequirement: "required" | "optional";
  roleCaseSensitive?: boolean;
  requireContentArray?: boolean;
  allowTextField?: boolean;
};

function normalizeAssistantMessage(
  message: unknown,
  options: AssistantMessageNormalizationOptions,
): Record<string, unknown> | null {
  if (!message || typeof message !== "object") {
    return null;
  }
  const candidate = message as Record<string, unknown>;
  const roleValue = candidate.role;
  if (typeof roleValue === "string") {
    const role = options.roleCaseSensitive ? roleValue : normalizeLowercaseStringOrEmpty(roleValue);
    if (role !== "assistant") {
      return null;
    }
  } else if (options.roleRequirement === "required") {
    return null;
  }

  if (options.requireContentArray) {
    return Array.isArray(candidate.content) ? candidate : null;
  }
  if (!("content" in candidate) && !(options.allowTextField && "text" in candidate)) {
    return null;
  }
  return candidate;
}

function normalizeAbortedAssistantMessage(message: unknown): Record<string, unknown> | null {
  return normalizeAssistantMessage(message, {
    roleRequirement: "required",
    roleCaseSensitive: true,
    requireContentArray: true,
  });
}

function normalizeFinalAssistantMessage(message: unknown): Record<string, unknown> | null {
  return normalizeAssistantMessage(message, {
    roleRequirement: "optional",
    allowTextField: true,
  });
}

export async function sendChatMessage(
  state: ChatState,
  message: string,
  attachments?: ChatAttachment[],
): Promise<string | null> {
  if (!state.client || !state.connected) {
    return null;
  }
  const msg = message.trim();
  const hasAttachments = attachments && attachments.length > 0;
  if (!msg && !hasAttachments) {
    return null;
  }

  const now = Date.now();
  const runId = generateUUID();
  const imageAttachments = (attachments ?? []).filter(isImageAttachment);
  const messageWithFiles = buildMessageWithFileContext(msg, attachments);

  // Build user message content blocks
  const contentBlocks: Array<Record<string, unknown>> = [];
  if (msg) {
    contentBlocks.push({ type: "text", text: msg });
  }
  if (hasAttachments) {
    for (const att of attachments ?? []) {
      contentBlocks.push({
        type: "attachment",
        attachment: {
          url: att.dataUrl,
          kind: att.mimeType.startsWith("image/") ? "image" : "document",
          label: att.fileName?.trim() || "attached-file",
          mimeType: att.mimeType,
        },
      });
    }
  }

  state.chatMessages = [
    ...state.chatMessages,
    {
      role: "user",
      content: contentBlocks,
      timestamp: now,
      clientOptimistic: true,
      clientRunId: runId,
    },
  ];

  state.chatSending = true;
  state.lastError = null;
  state.chatRunId = runId;
  state.chatStream = "";
  state.chatStreamStartedAt = now;
  state.chatThinkingStream = null;
  if (state.chatThinkingLevel && state.chatThinkingLevel !== "off") {
    upsertReasoningEntry(state, {
      runId,
      text: "Thinking is enabled for this run. Waiting for visible reasoning from the model...",
      ts: now,
    });
  }

  try {
    await requestChatSend(state, {
      message: messageWithFiles,
      attachments: imageAttachments,
      runId,
    });
    return runId;
  } catch (err) {
    const error = formatConnectError(err);
    state.chatRunId = null;
    state.chatStream = null;
    state.chatStreamStartedAt = null;
    state.lastError = error;
    state.chatMessages = [
      ...state.chatMessages,
      {
        role: "assistant",
        content: [{ type: "text", text: "Error: " + error }],
        timestamp: Date.now(),
      },
    ];
    return null;
  } finally {
    state.chatSending = false;
  }
}

export async function sendDetachedChatMessage(
  state: ChatState,
  message: string,
  attachments?: ChatAttachment[],
): Promise<string | null> {
  if (!state.client || !state.connected) {
    return null;
  }
  const msg = message.trim();
  const hasAttachments = attachments && attachments.length > 0;
  if (!msg && !hasAttachments) {
    return null;
  }
  state.lastError = null;
  const runId = generateUUID();
  const imageAttachments = (attachments ?? []).filter(isImageAttachment);
  const messageWithFiles = buildMessageWithFileContext(msg, attachments);
  try {
    await requestChatSend(state, {
      message: messageWithFiles,
      attachments: imageAttachments,
      runId,
    });
    return runId;
  } catch (err) {
    state.lastError = formatConnectError(err);
    return null;
  }
}

export async function abortChatRun(state: ChatState): Promise<boolean> {
  if (!state.client || !state.connected) {
    return false;
  }
  const runId = state.chatRunId;
  try {
    await state.client.request(
      "chat.abort",
      runId ? { sessionKey: state.sessionKey, runId } : { sessionKey: state.sessionKey },
    );
    return true;
  } catch (err) {
    state.lastError = formatConnectError(err);
    return false;
  }
}

export function handleChatEvent(state: ChatState, payload?: ChatEventPayload) {
  if (!payload) {
    return null;
  }
  if (payload.sessionKey !== state.sessionKey) {
    return null;
  }

  if (payload.runId && shouldAdoptIncomingRunId(state, payload)) {
    const previousRunId = state.chatRunId;
    state.chatRunId = payload.runId;
    state.chatMessages = state.chatMessages.map((message) => {
      if (!message || typeof message !== "object") {
        return message;
      }
      const candidate = message as Record<string, unknown>;
      if (candidate.clientOptimistic === true && candidate.clientRunId === previousRunId) {
        return { ...candidate, clientRunId: payload.runId };
      }
      return message;
    });
  }

  // Final from another run (e.g. sub-agent announce): refresh history to show new message.
  // See https://github.com/openclaw/openclaw/issues/1909
  if (payload.runId && state.chatRunId && payload.runId !== state.chatRunId) {
    if (payload.state === "final") {
      const finalMessage = normalizeFinalAssistantMessage(payload.message);
      if (finalMessage && !isAssistantSilentReply(finalMessage)) {
        state.chatMessages = [...state.chatMessages, finalMessage];
        return null;
      }
      return "final";
    }
    return null;
  }

  if (payload.state === "delta") {
    const next = extractText(payload.message);
    const nextThinking = extractThinking(payload.message);
    if (typeof next === "string" && !isSilentReplyStream(next)) {
      state.chatStream = next;
    }
    if (typeof nextThinking === "string" && nextThinking.trim()) {
      const trimmed = nextThinking.trim();
      state.chatThinkingStream = trimmed;
      upsertReasoningEntry(state, {
        runId: payload.runId,
        text: trimmed,
        ts: Date.now(),
      });
    }
  } else if (payload.state === "final") {
    const finalMessage = normalizeFinalAssistantMessage(payload.message);
    const finalThinking = extractThinking(payload.message)?.trim();
    if (finalMessage && !isAssistantSilentReply(finalMessage)) {
      state.chatMessages = [...state.chatMessages, finalMessage];
    } else if (state.chatStream?.trim() && !isSilentReplyStream(state.chatStream)) {
      state.chatMessages = [
        ...state.chatMessages,
        {
          role: "assistant",
          content: [{ type: "text", text: state.chatStream }],
          timestamp: Date.now(),
        },
      ];
    }
    if (finalThinking) {
      upsertReasoningEntry(state, {
        runId: payload.runId,
        text: finalThinking,
        ts: Date.now(),
      });
    } else if (state.chatThinkingLevel && state.chatThinkingLevel !== "off") {
      upsertReasoningEntry(state, {
        runId: payload.runId,
        text: "This response finished without any visible reasoning blocks from the model.",
        ts: Date.now(),
      });
    }
    state.chatThinkingStream = null;
    state.chatStream = null;
    state.chatRunId = null;
    state.chatStreamStartedAt = null;
  } else if (payload.state === "aborted") {
    const normalizedMessage = normalizeAbortedAssistantMessage(payload.message);
    if (normalizedMessage && !isAssistantSilentReply(normalizedMessage)) {
      state.chatMessages = [...state.chatMessages, normalizedMessage];
    } else {
      const streamedText = state.chatStream ?? "";
      if (streamedText.trim() && !isSilentReplyStream(streamedText)) {
        state.chatMessages = [
          ...state.chatMessages,
          {
            role: "assistant",
            content: [{ type: "text", text: streamedText }],
            timestamp: Date.now(),
          },
        ];
      }
    }
    if (payload.runId && state.chatThinkingLevel && state.chatThinkingLevel !== "off") {
      upsertReasoningEntry(state, {
        runId: payload.runId,
        text: "The run was aborted before the model produced visible reasoning.",
        ts: Date.now(),
      });
    }
    state.chatThinkingStream = null;
    state.chatStream = null;
    state.chatRunId = null;
    state.chatStreamStartedAt = null;
  } else if (payload.state === "error") {
    if (payload.runId && state.chatThinkingLevel && state.chatThinkingLevel !== "off") {
      upsertReasoningEntry(state, {
        runId: payload.runId,
        text: `The run ended with an error before any visible reasoning was emitted.${payload.errorMessage ? ` Error: ${payload.errorMessage}` : ""}`,
        ts: Date.now(),
      });
    }
    state.chatThinkingStream = null;
    state.chatStream = null;
    state.chatRunId = null;
    state.chatStreamStartedAt = null;
    state.lastError = payload.errorMessage ?? "chat error";
  }
  return payload.state;
}
