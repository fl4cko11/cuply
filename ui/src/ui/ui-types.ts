import type { AutomationPresetKey } from "../../../src/shared/automation-presets.js";
import type { AgentWorkspacePresetId } from "../../../src/shared/agent-presets.js";

export type ChatAttachment = {
  id: string;
  dataUrl: string;
  mimeType: string;
  fileName?: string;
};

export type ChatQueueItem = {
  id: string;
  text: string;
  createdAt: number;
  attachments?: ChatAttachment[];
  sending?: boolean;
  refreshSessions?: boolean;
  localCommandArgs?: string;
  localCommandName?: string;
  pendingRunId?: string;
};

export const CRON_CHANNEL_LAST = "last";

export type AutomationDailyNewsSourcesFormState = {
  searchAcrossWeb: boolean;
  siteUrlsText: string;
};

export type AutomationCalendarAssistantFormState = {
  googleClientId: string;
  googleClientSecret: string;
  googleRefreshToken: string;
  googleCalendarId: string;
};

export type AutomationMessageSummaryFormState = {
  gmailAccount: string;
  gmailNodeId: string;
};

export type AgentCreatePresetChoice = AgentWorkspacePresetId | "blank";

export type AgentCreateFormState = {
  name: string;
  description: string;
  preset: AgentCreatePresetChoice;
};

export type CronChatWizardStep =
  | "name"
  | "description"
  | "schedule"
  | "sources"
  | "prompt"
  | "delivery"
  | "confirm";

export type CronChatWizardState = {
  active: boolean;
  step: CronChatWizardStep;
  presetKey: AutomationPresetKey | "custom";
  agentId: string;
};

export type CronFormState = {
  name: string;
  description: string;
  agentId: string;
  sessionKey: string;
  clearAgent: boolean;
  enabled: boolean;
  deleteAfterRun: boolean;
  scheduleKind: "at" | "every" | "cron";
  scheduleAt: string;
  everyAmount: string;
  everyUnit: "minutes" | "hours" | "days";
  cronExpr: string;
  cronTz: string;
  scheduleExact: boolean;
  staggerAmount: string;
  staggerUnit: "seconds" | "minutes";
  sessionTarget: "main" | "isolated" | "current" | `session:${string}`;
  wakeMode: "next-heartbeat" | "now";
  payloadKind: "systemEvent" | "agentTurn";
  payloadText: string;
  payloadModel: string;
  payloadThinking: string;
  payloadLightContext: boolean;
  deliveryMode: "none" | "announce" | "webhook";
  deliveryChannel: string;
  deliveryTo: string;
  deliveryAccountId: string;
  deliveryBestEffort: boolean;
  failureAlertMode: "inherit" | "disabled" | "custom";
  failureAlertAfter: string;
  failureAlertCooldownSeconds: string;
  failureAlertChannel: string;
  failureAlertTo: string;
  failureAlertDeliveryMode: "announce" | "webhook";
  failureAlertAccountId: string;
  timeoutSeconds: string;
};
