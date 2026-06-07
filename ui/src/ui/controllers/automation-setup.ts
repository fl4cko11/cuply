import { generateUUID } from "../uuid.ts";
import { loadNodes, type NodesState } from "./nodes.ts";
import { installFromClawHub, type SkillsState } from "./skills.ts";
import {
  loadConfig,
  saveConfig,
  updateConfigFormValue,
  type ConfigState,
} from "./config.ts";

export type AutomationSetupState = NodesState &
  ConfigState &
  SkillsState & {
    automationSetupBusyKey: string | null;
    automationSetupMessage: { kind: "success" | "error"; text: string } | null;
  };

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function extractSystemRunSummary(result: unknown): string | null {
  if (!result || typeof result !== "object") {
    return null;
  }
  const payload = (result as { payload?: unknown }).payload;
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const stdout = typeof (payload as { stdout?: unknown }).stdout === "string"
    ? (payload as { stdout?: string }).stdout?.trim()
    : "";
  const stderr = typeof (payload as { stderr?: unknown }).stderr === "string"
    ? (payload as { stderr?: string }).stderr?.trim()
    : "";
  const exitCode =
    typeof (payload as { exitCode?: unknown }).exitCode === "number"
      ? (payload as { exitCode?: number }).exitCode
      : null;
  return stdout || stderr || (exitCode !== null ? `Exit code ${exitCode}` : null);
}

function didSystemRunSucceed(result: unknown): boolean {
  if (!result || typeof result !== "object") {
    return true;
  }
  const payload = (result as { payload?: unknown }).payload;
  if (!payload || typeof payload !== "object") {
    return true;
  }
  if (typeof (payload as { success?: unknown }).success === "boolean") {
    return (payload as { success: boolean }).success;
  }
  if (typeof (payload as { exitCode?: unknown }).exitCode === "number") {
    return ((payload as { exitCode: number }).exitCode ?? 1) === 0;
  }
  return true;
}

export async function ensureAutomationSetupNodes(state: AutomationSetupState) {
  state.automationSetupMessage = null;
  if (state.nodes.length > 0 || state.nodesLoading) {
    return;
  }
  await loadNodes(state, { quiet: true });
}

export async function prepareMessageSummaryDependencies(
  state: AutomationSetupState,
  params: {
    includeGmail: boolean;
    gmailAccount: string;
    gmailNodeId: string;
  },
): Promise<boolean> {
  if (!params.includeGmail) {
    return true;
  }

  const account = params.gmailAccount.trim();
  const nodeId = params.gmailNodeId.trim();
  if (!account || !nodeId) {
    state.automationSetupMessage = {
      kind: "error",
      text: "Gmail setup is incomplete. Choose the Gmail account and execution host before creating the schedule.",
    };
    return false;
  }

  state.automationSetupBusyKey = "message-summary-create";
  state.automationSetupMessage = null;
  try {
    const result = await state.client?.request<{ payload?: unknown }>("node.invoke", {
      nodeId,
      command: "system.run",
      params: {
        command: ["openclaw", "webhooks", "gmail", "setup", "--account", account],
      },
      timeoutMs: 120000,
      idempotencyKey: generateUUID(),
    });
    const summary = extractSystemRunSummary(result);
    if (!didSystemRunSucceed(result)) {
      state.automationSetupMessage = {
        kind: "error",
        text: summary ? `Gmail setup failed. ${summary}` : "Gmail setup failed.",
      };
      return false;
    }
    state.automationSetupMessage = {
      kind: "success",
      text: summary
        ? `Gmail setup finished. ${summary}`
        : "Gmail setup finished. Creating the schedule now.",
    };
    return true;
  } catch (err) {
    state.automationSetupMessage = {
      kind: "error",
      text: getErrorMessage(err),
    };
    return false;
  } finally {
    state.automationSetupBusyKey = null;
  }
}

export async function prepareCalendarAssistantDependencies(
  state: AutomationSetupState,
  params: {
    includeGoogleCalendar: boolean;
    googleClientId: string;
    googleClientSecret: string;
    googleRefreshToken: string;
    googleCalendarId?: string;
  },
): Promise<boolean> {
  if (!params.includeGoogleCalendar) {
    return true;
  }

  const clientId = params.googleClientId.trim();
  const clientSecret = params.googleClientSecret.trim();
  const refreshToken = params.googleRefreshToken.trim();
  const calendarId = params.googleCalendarId?.trim() ?? "";

  if (!clientId || !clientSecret || !refreshToken) {
    state.automationSetupMessage = {
      kind: "error",
      text: "Google Calendar setup is incomplete. Add client ID, client secret, and refresh token before creating the schedule.",
    };
    return false;
  }

  state.automationSetupBusyKey = "calendar-assistant-create";
  state.automationSetupMessage = null;
  try {
    await installFromClawHub(state, "adrianmiller99/google-calendar");
    if (state.clawhubInstallMessage?.kind === "error") {
      state.automationSetupMessage = state.clawhubInstallMessage;
      return false;
    }

    if (!state.configSnapshot || !state.configForm) {
      await loadConfig(state);
    }
    updateConfigFormValue(state, ["skills", "entries", "google-calendar", "enabled"], true);
    updateConfigFormValue(
      state,
      ["skills", "entries", "google-calendar", "env", "GOOGLE_CLIENT_ID"],
      clientId,
    );
    updateConfigFormValue(
      state,
      ["skills", "entries", "google-calendar", "env", "GOOGLE_CLIENT_SECRET"],
      clientSecret,
    );
    updateConfigFormValue(
      state,
      ["skills", "entries", "google-calendar", "env", "GOOGLE_REFRESH_TOKEN"],
      refreshToken,
    );
    if (calendarId) {
      updateConfigFormValue(
        state,
        ["skills", "entries", "google-calendar", "env", "GOOGLE_CALENDAR_ID"],
        calendarId,
      );
    }
    await saveConfig(state);
    if (state.lastError) {
      state.automationSetupMessage = {
        kind: "error",
        text: state.lastError,
      };
      return false;
    }

    state.automationSetupMessage = {
      kind: "success",
      text: "Google Calendar skill installed and credentials saved. Creating the schedule now.",
    };
    return true;
  } catch (err) {
    state.automationSetupMessage = {
      kind: "error",
      text: getErrorMessage(err),
    };
    return false;
  } finally {
    state.automationSetupBusyKey = null;
  }
}
