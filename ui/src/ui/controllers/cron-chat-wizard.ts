import {
  maybeGetAutomationPreset,
  parseCalendarAssistantSourcesFromPrompt,
  parseMessageSummarySourcesFromPrompt,
} from "../../../../src/shared/automation-presets.js";
import type { AppViewState } from "../app-view-state.ts";
import {
  addCronJob,
  hasCronFormErrors,
  validateCronForm,
} from "./cron.ts";
import {
  prepareCalendarAssistantDependencies,
  prepareMessageSummaryDependencies,
} from "./automation-setup.ts";

function pushLocalChatMessage(
  state: AppViewState,
  role: "assistant" | "user" | "system",
  content: string,
) {
  state.chatMessages = [
    ...state.chatMessages,
    {
      role,
      content,
      timestamp: Date.now(),
    },
  ];
}

function normalizeWizardInput(value: string) {
  return value.trim();
}

function isSkipAnswer(value: string) {
  const normalized = value.trim().toLowerCase();
  return normalized === "skip" || normalized === "default";
}

function buildWizardQuestion(state: AppViewState) {
  const wizard = state.cronChatWizard;
  if (!wizard) {
    return "";
  }
  const preset = wizard.presetKey === "custom" ? null : maybeGetAutomationPreset(wizard.presetKey);
  const defaultName = state.cronForm.name.trim() || preset?.title || "Cron Job";
  switch (wizard.step) {
    case "name":
      return `Step 1 of 5. Send the cron job name. Reply \`default\` to keep "${defaultName}".`;
    case "description":
      return "Step 2 of 5. Send a short description for what this automation does. Reply `skip` to leave it empty.";
    case "schedule":
      return [
        `Step 3 of ${preset?.key === "daily-news-summary" ? "6" : "5"}. Send the schedule in one of these formats:`,
        "`every 6 hours`",
        "`at 2026-06-14T09:00`",
        "`cron 0 9 * * 1-5`",
        "Reply `default` to keep the current preset schedule.",
      ].join("\n");
    case "sources":
      return [
        "Step 4 of 6. Send preferred news sources, one per line.",
        "You can send either direct URLs or just publication names.",
        "Examples:",
        "`Financial Times`",
        "`https://techcrunch.com`",
        "Reply `default` to keep the current source list.",
      ].join("\n");
    case "prompt":
      return preset
        ? `Step ${preset.key === "daily-news-summary" ? "5" : "4"} of ${preset.key === "daily-news-summary" ? "6" : "5"}. Send extra instructions for the preset prompt. Reply \`default\` to keep the preset as-is.`
        : "Step 4 of 5. Send the task prompt that the agent should execute on every run.";
    case "delivery":
      return [
        `Step ${preset?.key === "daily-news-summary" ? "6" : "5"} of ${preset?.key === "daily-news-summary" ? "6" : "5"}. Choose result delivery:`,
        "`chat` to post back into the last chat",
        "`silent` to run without posting anywhere",
        "`webhook https://example.com/hook` to send to a webhook",
      ].join("\n");
    case "confirm":
      return "Reply `confirm` to save this cron job, or `cancel` to stop.";
  }
}

function buildWizardSummary(state: AppViewState) {
  const form = state.cronForm;
  const sourceSummary =
    state.cronChatWizard?.presetKey === "daily-news-summary"
      ? state.automationDailyNewsSources.siteUrlsText
          .split(/\r?\n/)
          .map((value) => value.trim())
          .filter(Boolean)
          .join(", ") || "Default web-wide search"
      : null;
  const schedule =
    form.scheduleKind === "every"
      ? `every ${form.everyAmount.trim() || "1"} ${form.everyUnit}`
      : form.scheduleKind === "at"
        ? `at ${form.scheduleAt.trim() || "not set"}`
        : `cron ${form.cronExpr.trim() || "not set"}`;
  const delivery =
    form.deliveryMode === "announce"
      ? "chat"
      : form.deliveryMode === "webhook"
        ? `webhook ${form.deliveryTo.trim() || ""}`.trim()
        : "silent";
  return [
    "Cron job summary:",
    `Name: ${form.name.trim() || "Untitled"}`,
    `Description: ${form.description.trim() || "None"}`,
    `Schedule: ${schedule}`,
    ...(sourceSummary ? [`Sources: ${sourceSummary}`] : []),
    `Delivery: ${delivery}`,
    `Target agent: ${form.agentId.trim() || state.cronChatWizard?.agentId || "main"}`,
  ].join("\n");
}

function parseScheduleAnswer(
  state: AppViewState,
  answer: string,
): { ok: true } | { ok: false; error: string } {
  const trimmed = answer.trim();
  if (!trimmed) {
    return { ok: false, error: "Schedule cannot be empty." };
  }
  if (isSkipAnswer(trimmed)) {
    return { ok: true };
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("every ")) {
    const match = trimmed.match(/^every\s+(\d+)\s+(minute|minutes|hour|hours|day|days)$/i);
    if (!match) {
      return { ok: false, error: "Use `every 6 hours`, `every 30 minutes`, or `every 2 days`." };
    }
    const unitRaw = match[2].toLowerCase();
    state.cronForm = {
      ...state.cronForm,
      scheduleKind: "every",
      everyAmount: match[1],
      everyUnit: unitRaw.startsWith("minute")
        ? "minutes"
        : unitRaw.startsWith("hour")
          ? "hours"
          : "days",
    };
    return { ok: true };
  }
  if (lower.startsWith("at ")) {
    state.cronForm = {
      ...state.cronForm,
      scheduleKind: "at",
      scheduleAt: trimmed.slice(3).trim(),
    };
    return { ok: true };
  }
  if (lower.startsWith("cron ")) {
    state.cronForm = {
      ...state.cronForm,
      scheduleKind: "cron",
      cronExpr: trimmed.slice(5).trim(),
    };
    return { ok: true };
  }
  return {
    ok: false,
    error: "Unknown schedule format. Use `every ...`, `at ...`, or `cron ...`.",
  };
}

function parseDeliveryAnswer(
  state: AppViewState,
  answer: string,
): { ok: true } | { ok: false; error: string } {
  const trimmed = answer.trim();
  const normalized = trimmed.toLowerCase();
  if (normalized === "chat" || normalized === "announce" || normalized === "default") {
    state.cronForm = {
      ...state.cronForm,
      deliveryMode: "announce",
      deliveryChannel: "last",
      deliveryTo: "",
    };
    return { ok: true };
  }
  if (normalized === "silent" || normalized === "none") {
    state.cronForm = {
      ...state.cronForm,
      deliveryMode: "none",
      deliveryTo: "",
    };
    return { ok: true };
  }
  if (normalized.startsWith("webhook ")) {
    state.cronForm = {
      ...state.cronForm,
      deliveryMode: "webhook",
      deliveryTo: trimmed.slice(8).trim(),
    };
    return { ok: true };
  }
  return {
    ok: false,
    error: "Use `chat`, `silent`, or `webhook https://...`.",
  };
}

function findFirstInvalidWizardStep(state: AppViewState) {
  const errors = validateCronForm(state.cronForm);
  state.cronFieldErrors = errors;
  if (!hasCronFormErrors(errors)) {
    return null;
  }
  if (errors.name) {
    return "name";
  }
  if (errors.scheduleAt || errors.everyAmount || errors.cronExpr || errors.staggerAmount) {
    return "schedule";
  }
  if (errors.payloadText) {
    return "prompt";
  }
  if (errors.deliveryTo) {
    return "delivery";
  }
  return "confirm";
}

export function startCronChatWizard(state: AppViewState) {
  if (!state.cronChatWizard) {
    return;
  }
  pushLocalChatMessage(
    state,
    "assistant",
    [
      state.cronEditingJobId ? "Editing cron job in chat." : "Creating cron job in chat.",
      "I will walk through the same setup in short steps and register the job after confirmation.",
      "Reply `cancel` at any step to stop.",
    ].join("\n"),
  );
  pushLocalChatMessage(state, "assistant", buildWizardQuestion(state));
}

export function stopCronChatWizard(state: AppViewState, message?: string) {
  state.cronChatWizard = null;
  if (message) {
    pushLocalChatMessage(state, "assistant", message);
  }
}

export async function submitCronJobWithAutomationSetup(state: AppViewState) {
  const presetKey = state.cronChatWizard?.presetKey ?? "custom";
  if (presetKey === "message-summary") {
    const messageSummarySources = parseMessageSummarySourcesFromPrompt(state.cronForm.payloadText);
    const ready = await prepareMessageSummaryDependencies(state, {
      includeGmail: messageSummarySources?.includeGmail ?? false,
      gmailAccount: state.automationMessageSummary.gmailAccount,
      gmailNodeId: state.automationMessageSummary.gmailNodeId,
    });
    if (!ready) {
      return false;
    }
  }
  if (presetKey === "calendar-assistant") {
    const includeGoogleCalendar =
      parseCalendarAssistantSourcesFromPrompt(state.cronForm.payloadText)?.includeGoogleCalendar ??
      false;
    const ready = await prepareCalendarAssistantDependencies(state, {
      includeGoogleCalendar,
      googleClientId: state.automationCalendarAssistant.googleClientId,
      googleClientSecret: state.automationCalendarAssistant.googleClientSecret,
      googleRefreshToken: state.automationCalendarAssistant.googleRefreshToken,
      googleCalendarId: state.automationCalendarAssistant.googleCalendarId,
    });
    if (!ready) {
      return false;
    }
  }
  const saved = await addCronJob(state);
  if (saved) {
    state.cronError = null;
    state.automationSetupMessage = null;
  }
  return saved && !hasCronFormErrors(state.cronFieldErrors);
}

export async function handleCronChatWizardInput(state: AppViewState, rawMessage: string) {
  const wizard = state.cronChatWizard;
  if (!wizard?.active) {
    return false;
  }
  const message = normalizeWizardInput(rawMessage);
  if (!message) {
    return true;
  }

  if (message.toLowerCase() === "cancel" || message.toLowerCase() === "/cancel") {
    stopCronChatWizard(state, "Cron setup canceled.");
    state.chatMessage = "";
    return true;
  }

  pushLocalChatMessage(state, "user", message);

  switch (wizard.step) {
    case "name": {
      if (!isSkipAnswer(message)) {
        state.cronForm = { ...state.cronForm, name: message };
      }
      state.cronChatWizard = { ...wizard, step: "description" };
      pushLocalChatMessage(state, "assistant", buildWizardQuestion(state));
      state.chatMessage = "";
      return true;
    }
    case "description": {
      state.cronForm = {
        ...state.cronForm,
        description: isSkipAnswer(message) ? "" : message,
      };
      state.cronChatWizard = { ...wizard, step: "schedule" };
      pushLocalChatMessage(state, "assistant", buildWizardQuestion(state));
      state.chatMessage = "";
      return true;
    }
    case "schedule": {
      const parsed = parseScheduleAnswer(state, message);
      if (!parsed.ok) {
        pushLocalChatMessage(state, "assistant", parsed.error);
        pushLocalChatMessage(state, "assistant", buildWizardQuestion(state));
        state.chatMessage = "";
        return true;
      }
      state.cronChatWizard = {
        ...wizard,
        step: wizard.presetKey === "daily-news-summary" ? "sources" : "prompt",
      };
      pushLocalChatMessage(state, "assistant", buildWizardQuestion(state));
      state.chatMessage = "";
      return true;
    }
    case "sources": {
      if (!isSkipAnswer(message)) {
        state.automationDailyNewsSources = {
          ...state.automationDailyNewsSources,
          siteUrlsText: message
            .split(/\r?\n|,/)
            .map((value) => value.trim())
            .filter(Boolean)
            .join("\n"),
        };
      }
      state.cronChatWizard = { ...wizard, step: "prompt" };
      pushLocalChatMessage(state, "assistant", buildWizardQuestion(state));
      state.chatMessage = "";
      return true;
    }
    case "prompt": {
      if (!isSkipAnswer(message)) {
        const basePrompt = state.cronForm.payloadText.trim();
        state.cronForm = {
          ...state.cronForm,
          payloadText:
            wizard.presetKey === "custom" || !basePrompt
              ? message
              : `${basePrompt}\n\nAdditional instructions: ${message}`,
        };
      }
      state.cronChatWizard = { ...wizard, step: "delivery" };
      pushLocalChatMessage(state, "assistant", buildWizardQuestion(state));
      state.chatMessage = "";
      return true;
    }
    case "delivery": {
      const parsed = parseDeliveryAnswer(state, message);
      if (!parsed.ok) {
        pushLocalChatMessage(state, "assistant", parsed.error);
        pushLocalChatMessage(state, "assistant", buildWizardQuestion(state));
        state.chatMessage = "";
        return true;
      }
      state.cronChatWizard = { ...wizard, step: "confirm" };
      pushLocalChatMessage(state, "assistant", buildWizardSummary(state));
      pushLocalChatMessage(state, "assistant", buildWizardQuestion(state));
      state.chatMessage = "";
      return true;
    }
    case "confirm": {
      const normalized = message.toLowerCase();
      if (!["confirm", "yes", "create", "save", "update"].includes(normalized)) {
        pushLocalChatMessage(state, "assistant", "Reply `confirm` to save, or `cancel` to stop.");
        state.chatMessage = "";
        return true;
      }
      const invalidStep = findFirstInvalidWizardStep(state);
      if (invalidStep) {
        state.cronChatWizard = { ...wizard, step: invalidStep };
        pushLocalChatMessage(
          state,
          "assistant",
          "Some fields are still incomplete. I am moving back to the first missing step.",
        );
        pushLocalChatMessage(state, "assistant", buildWizardQuestion(state));
        state.chatMessage = "";
        return true;
      }
      const wasEditing = Boolean(state.cronEditingJobId);
      let ok = false;
      try {
        ok = await submitCronJobWithAutomationSetup(state);
      } catch (error) {
        state.cronError = String(error);
      }
      if (!ok) {
        pushLocalChatMessage(
          state,
          "assistant",
          state.automationSetupMessage?.text || state.cronError || "Cron job was not saved yet.",
        );
        state.chatMessage = "";
        return true;
      }
      stopCronChatWizard(
        state,
        wasEditing ? "Cron job updated." : "Cron job created and saved.",
      );
      state.chatMessage = "";
      return true;
    }
  }
}
