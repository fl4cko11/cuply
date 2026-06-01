import fs from "node:fs/promises";
import path from "node:path";
import {
  DEFAULT_AUTOMATIONS_FILENAME,
  DEFAULT_HEARTBEAT_FILENAME,
} from "./workspace.js";
import { disableAllAutomations, syncHeartbeatTasksFromAutomations } from "./automations-heartbeat.js";

const AUTOMATION_BILLING_STATE_DIRNAME = ".openclaw";
const AUTOMATION_BILLING_STATE_FILENAME = "automation-billing-state.json";

type AutomationBillingState = {
  automationsContent: string;
  savedAt: string;
  reason: "credits-exhausted";
};

function resolveAutomationBillingStatePath(workspaceDir: string) {
  return path.join(
    workspaceDir,
    AUTOMATION_BILLING_STATE_DIRNAME,
    AUTOMATION_BILLING_STATE_FILENAME,
  );
}

async function readHeartbeatContent(workspaceDir: string): Promise<string> {
  try {
    return await fs.readFile(path.join(workspaceDir, DEFAULT_HEARTBEAT_FILENAME), "utf-8");
  } catch (err: unknown) {
    const code = (err as { code?: string } | null)?.code;
    if (code === "ENOENT") {
      return "";
    }
    throw err;
  }
}

async function readAutomationBillingState(
  workspaceDir: string,
): Promise<AutomationBillingState | null> {
  try {
    const raw = await fs.readFile(resolveAutomationBillingStatePath(workspaceDir), "utf-8");
    const parsed = JSON.parse(raw) as Partial<AutomationBillingState> | null;
    if (
      parsed &&
      typeof parsed.automationsContent === "string" &&
      typeof parsed.savedAt === "string" &&
      parsed.reason === "credits-exhausted"
    ) {
      return {
        automationsContent: parsed.automationsContent,
        savedAt: parsed.savedAt,
        reason: "credits-exhausted",
      };
    }
    return null;
  } catch (err: unknown) {
    const code = (err as { code?: string } | null)?.code;
    if (code === "ENOENT") {
      return null;
    }
    throw err;
  }
}

async function writeAutomationBillingState(
  workspaceDir: string,
  state: AutomationBillingState,
): Promise<void> {
  const statePath = resolveAutomationBillingStatePath(workspaceDir);
  await fs.mkdir(path.dirname(statePath), { recursive: true });
  await fs.writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf-8");
}

async function deleteAutomationBillingState(workspaceDir: string): Promise<void> {
  try {
    await fs.unlink(resolveAutomationBillingStatePath(workspaceDir));
  } catch (err: unknown) {
    const code = (err as { code?: string } | null)?.code;
    if (code !== "ENOENT") {
      throw err;
    }
  }
}

export async function disableAutomationsForExhaustedCredits(
  workspaceDir: string,
): Promise<boolean> {
  const automationsPath = path.join(workspaceDir, DEFAULT_AUTOMATIONS_FILENAME);
  let automationsContent: string;
  try {
    automationsContent = await fs.readFile(automationsPath, "utf-8");
  } catch (err: unknown) {
    const code = (err as { code?: string } | null)?.code;
    if (code === "ENOENT") {
      return false;
    }
    throw err;
  }

  const nextAutomationsContent = disableAllAutomations(automationsContent);
  if (nextAutomationsContent === automationsContent) {
    return false;
  }

  const existingState = await readAutomationBillingState(workspaceDir);
  if (!existingState) {
    await writeAutomationBillingState(workspaceDir, {
      automationsContent,
      savedAt: new Date().toISOString(),
      reason: "credits-exhausted",
    });
  }

  const heartbeatContent = await readHeartbeatContent(workspaceDir);
  const syncedHeartbeatContent = syncHeartbeatTasksFromAutomations(
    heartbeatContent,
    nextAutomationsContent,
  );
  await fs.writeFile(automationsPath, nextAutomationsContent, "utf-8");
  await fs.writeFile(
    path.join(workspaceDir, DEFAULT_HEARTBEAT_FILENAME),
    syncedHeartbeatContent,
    "utf-8",
  );
  return true;
}

export async function restoreAutomationsAfterBillingRecovery(
  workspaceDir: string,
): Promise<boolean> {
  const state = await readAutomationBillingState(workspaceDir);
  if (!state) {
    return false;
  }

  const heartbeatContent = await readHeartbeatContent(workspaceDir);
  const syncedHeartbeatContent = syncHeartbeatTasksFromAutomations(
    heartbeatContent,
    state.automationsContent,
  );
  await fs.writeFile(
    path.join(workspaceDir, DEFAULT_AUTOMATIONS_FILENAME),
    state.automationsContent,
    "utf-8",
  );
  await fs.writeFile(
    path.join(workspaceDir, DEFAULT_HEARTBEAT_FILENAME),
    syncedHeartbeatContent,
    "utf-8",
  );
  await deleteAutomationBillingState(workspaceDir);
  return true;
}
