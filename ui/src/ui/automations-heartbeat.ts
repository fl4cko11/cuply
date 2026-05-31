import {
  parseAutomationsMarkdown,
  type AutomationDefinition,
} from "./automations-markdown.ts";

export type HeartbeatTaskEntry = {
  name: string;
  interval: string;
  prompt: string;
};

const TASKS_HEADER = "tasks:";
const MANAGED_TASK_PREFIX = "automation-";

function isTopLevelLine(line: string): boolean {
  return line.trim().length > 0 && !/^[ \t]/u.test(line);
}

function findTasksBlockRange(lines: string[]): { start: number; end: number } | null {
  const start = lines.findIndex((line) => line.trim() === TASKS_HEADER);
  if (start < 0) {
    return null;
  }
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (line.trim().length === 0) {
      continue;
    }
    if (isTopLevelLine(line)) {
      end = index;
      break;
    }
  }
  return { start, end };
}

function parseTasksBlock(content: string): HeartbeatTaskEntry[] {
  const lines = content.split(/\r?\n/u);
  const range = findTasksBlockRange(lines);
  if (!range) {
    return [];
  }
  const blockLines = lines.slice(range.start + 1, range.end);
  const tasks: HeartbeatTaskEntry[] = [];
  let current: HeartbeatTaskEntry | null = null;

  const flushCurrent = () => {
    if (current?.name && current.interval && current.prompt) {
      tasks.push(current);
    }
    current = null;
  };

  for (const rawLine of blockLines) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    if (line.startsWith("- name:")) {
      flushCurrent();
      current = {
        name: line.replace("- name:", "").trim().replace(/^["']|["']$/g, ""),
        interval: "",
        prompt: "",
      };
      continue;
    }
    if (!current) {
      continue;
    }
    if (line.startsWith("interval:")) {
      current.interval = line.replace("interval:", "").trim().replace(/^["']|["']$/g, "");
      continue;
    }
    if (line.startsWith("prompt:")) {
      current.prompt = line.replace("prompt:", "").trim().replace(/^["']|["']$/g, "");
    }
  }

  flushCurrent();
  return tasks;
}

function serializeTask(task: HeartbeatTaskEntry): string[] {
  return [
    `  - name: ${task.name}`,
    `    interval: ${task.interval}`,
    `    prompt: ${JSON.stringify(task.prompt)}`,
  ];
}

function resolveManagedTaskInterval(definition: AutomationDefinition): string {
  const frequency = definition.frequency?.trim().toLowerCase() ?? "";
  if (frequency === "hourly") {
    return "1h";
  }
  if (frequency === "daily") {
    return "24h";
  }
  if (frequency === "weekly") {
    return "7d";
  }
  return "24h";
}

function buildManagedTaskPrompt(definition: AutomationDefinition): string {
  const title = definition.title;
  const key = definition.key;
  const frequency = definition.frequency?.trim().toLowerCase() ?? "scheduled";

  if (frequency === "hourly") {
    return [
      `Review the "${title}" automation in AUTOMATIONS.md.`,
      "If it is disabled, do nothing.",
      "If the user's preferred hours or timing for this automation are not known yet, ask once and save that preference to memory or workspace notes for future heartbeat runs.",
      "If timing preferences are known and the automation is currently due, run it.",
      "If it is not due right now, reply HEARTBEAT_OK without inventing work.",
      `Use key ${key} when referencing this automation.`,
    ].join(" ");
  }

  return [
    `Review the "${title}" automation in AUTOMATIONS.md.`,
    "If it is disabled, do nothing.",
    "If the user's preferred delivery time for this automation is not known yet, ask once what time they want it to run and save that preference to memory or workspace notes for future heartbeat runs.",
    "If a preferred time is already known, only run the automation when that local time is due today.",
    "Outside the preferred time window, reply HEARTBEAT_OK without running it.",
    `Use key ${key} when referencing this automation.`,
  ].join(" ");
}

function buildManagedAutomationTasks(automationsContent: string): HeartbeatTaskEntry[] {
  const parsed = parseAutomationsMarkdown(automationsContent);
  return parsed.definitions
    .filter((definition) => definition.status === "enabled")
    .map((definition) => ({
      name: `${MANAGED_TASK_PREFIX}${definition.key}`,
      interval: resolveManagedTaskInterval(definition),
      prompt: buildManagedTaskPrompt(definition),
    }));
}

function replaceTasksBlock(content: string, tasks: HeartbeatTaskEntry[]): string {
  const serializedBlock = [TASKS_HEADER, ...tasks.flatMap((task) => serializeTask(task))].join("\n");
  const lines = content.split(/\r?\n/u);
  const range = findTasksBlockRange(lines);

  if (!range) {
    const trimmed = content.trimEnd();
    if (!trimmed) {
      return `${serializedBlock}\n`;
    }
    return `${trimmed}\n\n${serializedBlock}\n`;
  }

  const before = lines.slice(0, range.start).join("\n").trimEnd();
  const after = lines.slice(range.end).join("\n").trimStart();
  if (before && after) {
    return `${before}\n\n${serializedBlock}\n\n${after}\n`;
  }
  if (before) {
    return `${before}\n\n${serializedBlock}\n`;
  }
  if (after) {
    return `${serializedBlock}\n\n${after}\n`;
  }
  return `${serializedBlock}\n`;
}

export function syncHeartbeatTasksFromAutomations(
  heartbeatContent: string,
  automationsContent: string,
): string {
  const existingTasks = parseTasksBlock(heartbeatContent);
  const manualTasks = existingTasks.filter((task) => !task.name.startsWith(MANAGED_TASK_PREFIX));
  const managedTasks = buildManagedAutomationTasks(automationsContent);
  return replaceTasksBlock(heartbeatContent, [...manualTasks, ...managedTasks]);
}
