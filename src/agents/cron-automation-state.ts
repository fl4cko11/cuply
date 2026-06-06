import fs from "node:fs/promises";
import path from "node:path";
import { loadCronStore, resolveCronStorePath, saveCronStore } from "../cron/store.js";
import { resolveAutomationPresetKeyFromCronJob } from "../shared/automation-presets.js";

const AUTOMATION_BILLING_STATE_DIRNAME = ".openclaw";
const AUTOMATION_BILLING_STATE_FILENAME = "automation-cron-billing-state.json";

type AutomationCronBillingState = {
  enabledJobIds: string[];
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

async function readAutomationBillingState(
  workspaceDir: string,
): Promise<AutomationCronBillingState | null> {
  try {
    const raw = await fs.readFile(resolveAutomationBillingStatePath(workspaceDir), "utf-8");
    const parsed = JSON.parse(raw) as Partial<AutomationCronBillingState> | null;
    if (
      parsed &&
      Array.isArray(parsed.enabledJobIds) &&
      parsed.enabledJobIds.every((value) => typeof value === "string") &&
      typeof parsed.savedAt === "string" &&
      parsed.reason === "credits-exhausted"
    ) {
      return {
        enabledJobIds: parsed.enabledJobIds,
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
  state: AutomationCronBillingState,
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

function isManagedAutomationJob(job: {
  id: string;
  agentId?: string;
  enabled: boolean;
  name: string;
  description?: string;
}) {
  return resolveAutomationPresetKeyFromCronJob(job) !== null;
}

export async function disableAutomationCronJobsForExhaustedCredits(params: {
  workspaceDir: string;
  agentId: string;
  cronStorePath?: string;
}): Promise<boolean> {
  const storePath = resolveCronStorePath(params.cronStorePath);
  const store = await loadCronStore(storePath);
  const matchingJobs = store.jobs.filter(
    (job) => job.agentId === params.agentId && isManagedAutomationJob(job),
  );
  const enabledJobIds = matchingJobs.filter((job) => job.enabled).map((job) => job.id);
  if (enabledJobIds.length === 0) {
    return false;
  }

  const existingState = await readAutomationBillingState(params.workspaceDir);
  if (!existingState) {
    await writeAutomationBillingState(params.workspaceDir, {
      enabledJobIds,
      savedAt: new Date().toISOString(),
      reason: "credits-exhausted",
    });
  }

  let changed = false;
  for (const job of store.jobs) {
    if (job.agentId !== params.agentId || !enabledJobIds.includes(job.id)) {
      continue;
    }
    if (!job.enabled) {
      continue;
    }
    job.enabled = false;
    job.updatedAtMs = Date.now();
    changed = true;
  }
  if (!changed) {
    return false;
  }
  await saveCronStore(storePath, store);
  return true;
}

export async function restoreAutomationCronJobsAfterBillingRecovery(params: {
  workspaceDir: string;
  agentId: string;
  cronStorePath?: string;
}): Promise<boolean> {
  const state = await readAutomationBillingState(params.workspaceDir);
  if (!state || state.enabledJobIds.length === 0) {
    return false;
  }

  const storePath = resolveCronStorePath(params.cronStorePath);
  const store = await loadCronStore(storePath);
  const enabledSet = new Set(state.enabledJobIds);
  let changed = false;
  for (const job of store.jobs) {
    if (job.agentId !== params.agentId || !enabledSet.has(job.id) || !isManagedAutomationJob(job)) {
      continue;
    }
    if (job.enabled) {
      continue;
    }
    job.enabled = true;
    job.updatedAtMs = Date.now();
    changed = true;
  }
  if (changed) {
    await saveCronStore(storePath, store);
  }
  await deleteAutomationBillingState(params.workspaceDir);
  return changed;
}
