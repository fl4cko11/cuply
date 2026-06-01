const TASKS_HEADER = "tasks:";
const MANAGED_TASK_PREFIX = "automation-";
const ENABLED_SECTION_HEADER = "## Enabled Automations";
const AUTOMATION_HEADER_RE = /^##\s+Automation:\s+(.+?)\s*$/i;
const STATUS_LINE_RE = /^Status:\s*(enabled|disabled)\s*$/i;
const FREQUENCY_LINE_RE = /^Frequency:\s*(.+?)\s*$/i;

export type HeartbeatTaskEntry = {
  name: string;
  interval: string;
  prompt: string;
};

type AutomationDefinition = {
  key: string;
  title: string;
  status: "enabled" | "disabled" | "unknown";
  frequency?: string;
};

function slugifyAutomationKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function titleizeAutomationKey(value: string): string {
  return value
    .split("-")
    .filter(Boolean)
    .map((part) => `${part.slice(0, 1).toUpperCase()}${part.slice(1)}`)
    .join(" ");
}

function parseAutomationsMarkdown(content: string): AutomationDefinition[] {
  const lines = content.split(/\r?\n/u);
  const enabledKeys: string[] = [];
  const seenEnabledKeys = new Set<string>();
  const definitions: AutomationDefinition[] = [];
  let inEnabledSection = false;
  let current: AutomationDefinition | null = null;

  const flushCurrent = () => {
    if (!current) {
      return;
    }
    definitions.push(current);
    current = null;
  };

  for (const line of lines) {
    const automationMatch = line.match(AUTOMATION_HEADER_RE);
    if (automationMatch) {
      flushCurrent();
      inEnabledSection = false;
      const title = automationMatch[1]?.trim() ?? "";
      const key = slugifyAutomationKey(title);
      current = {
        key,
        title: title || titleizeAutomationKey(key),
        status: "unknown",
      };
      continue;
    }

    if (/^##\s+/u.test(line)) {
      flushCurrent();
      inEnabledSection = line.trim().toLowerCase() === ENABLED_SECTION_HEADER.toLowerCase();
      continue;
    }

    if (inEnabledSection) {
      const bulletMatch = line.match(/^\s*-\s+(.+?)\s*$/u);
      if (bulletMatch) {
        const key = slugifyAutomationKey(bulletMatch[1] ?? "");
        if (key && !seenEnabledKeys.has(key)) {
          enabledKeys.push(key);
          seenEnabledKeys.add(key);
        }
        continue;
      }
      if (line.trim() && !/^\s*---\s*$/u.test(line)) {
        inEnabledSection = false;
      }
    }

    if (!current) {
      continue;
    }

    const statusMatch = line.match(STATUS_LINE_RE);
    if (statusMatch) {
      current.status = statusMatch[1]?.toLowerCase() === "enabled" ? "enabled" : "disabled";
      continue;
    }

    const frequencyMatch = line.match(FREQUENCY_LINE_RE);
    if (frequencyMatch) {
      current.frequency = frequencyMatch[1]?.trim() ?? "";
    }
  }

  flushCurrent();

  for (const key of enabledKeys) {
    if (definitions.some((definition) => definition.key === key)) {
      continue;
    }
    definitions.push({
      key,
      title: titleizeAutomationKey(key),
      status: "enabled",
    });
  }

  return definitions;
}

export function disableAllAutomations(content: string): string {
  const lines = content.split(/\r?\n/u);
  const nextLines: string[] = [];
  let inEnabledSection = false;

  for (const line of lines) {
    if (/^##\s+/u.test(line)) {
      inEnabledSection = line.trim().toLowerCase() === ENABLED_SECTION_HEADER.toLowerCase();
      nextLines.push(line);
      continue;
    }

    if (inEnabledSection) {
      if (/^\s*-\s+.+?\s*$/u.test(line)) {
        continue;
      }
      if (line.trim() && !/^\s*---\s*$/u.test(line)) {
        inEnabledSection = false;
      }
    }

    if (STATUS_LINE_RE.test(line)) {
      nextLines.push("Status: disabled");
      continue;
    }

    nextLines.push(line);
  }

  return `${nextLines.join("\n").replace(/[ \t]+$/gmu, "").trimEnd()}\n`;
}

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
    if (!line.trim()) {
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
  return parseAutomationsMarkdown(automationsContent)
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
