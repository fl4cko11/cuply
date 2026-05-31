export type AutomationDefinition = {
  key: string;
  title: string;
  status: "enabled" | "disabled" | "unknown";
  frequency?: string;
  category?: string;
  source: "section" | "enabled-list";
};

export type AutomationsMarkdownModel = {
  enabledKeys: string[];
  definitions: AutomationDefinition[];
};

const ENABLED_SECTION_HEADER = "## Enabled Automations";
const AUTOMATION_HEADER_RE = /^##\s+Automation:\s+(.+?)\s*$/i;
const STATUS_LINE_RE = /^Status:\s*(enabled|disabled)\s*$/i;
const FREQUENCY_LINE_RE = /^Frequency:\s*(.+?)\s*$/i;
const CATEGORY_LINE_RE = /^Category:\s*(.+?)\s*$/i;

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

export function parseAutomationsMarkdown(content: string): AutomationsMarkdownModel {
  const lines = content.split(/\r?\n/u);
  const enabledKeys: string[] = [];
  const definitions: AutomationDefinition[] = [];
  const seenKeys = new Set<string>();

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
        source: "section",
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
        if (key && !seenKeys.has(key)) {
          enabledKeys.push(key);
          seenKeys.add(key);
        }
        continue;
      }
      if (line.trim() && !/^\s*$/u.test(line) && !/^\s*---\s*$/u.test(line)) {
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
      continue;
    }
    const categoryMatch = line.match(CATEGORY_LINE_RE);
    if (categoryMatch) {
      current.category = categoryMatch[1]?.trim() ?? "";
    }
  }

  flushCurrent();

  for (const key of enabledKeys) {
    if (definitions.some((entry) => entry.key === key)) {
      continue;
    }
    definitions.push({
      key,
      title: titleizeAutomationKey(key),
      status: "enabled",
      source: "enabled-list",
    });
  }

  return { enabledKeys, definitions };
}

function replaceEnabledAutomationsSection(content: string, enabledKeys: string[]): string {
  const lines = content.split(/\r?\n/u);
  const nextLines: string[] = [];
  const bulletLines = enabledKeys.map((key) => `- ${key}`);
  let replaced = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    nextLines.push(line);
    if (line.trim().toLowerCase() !== ENABLED_SECTION_HEADER.toLowerCase()) {
      continue;
    }
    replaced = true;
    while (i + 1 < lines.length) {
      const peek = lines[i + 1] ?? "";
      if (/^##\s+/u.test(peek) || /^\s*---\s*$/u.test(peek)) {
        break;
      }
      i += 1;
    }
    nextLines.push("");
    nextLines.push(...bulletLines);
  }

  if (replaced) {
    return nextLines.join("\n");
  }

  const prefix = content.trimEnd();
  const section = [ENABLED_SECTION_HEADER, "", ...bulletLines].join("\n");
  if (!prefix) {
    return section;
  }
  return `${prefix}\n\n${section}\n`;
}

function replaceAutomationStatuses(content: string, enabledSet: Set<string>): string {
  const lines = content.split(/\r?\n/u);
  let currentKey: string | null = null;

  return lines
    .map((line) => {
      const headerMatch = line.match(AUTOMATION_HEADER_RE);
      if (headerMatch) {
        currentKey = slugifyAutomationKey(headerMatch[1] ?? "");
        return line;
      }
      if (/^##\s+/u.test(line)) {
        currentKey = null;
        return line;
      }
      if (!currentKey) {
        return line;
      }
      if (!STATUS_LINE_RE.test(line)) {
        return line;
      }
      return `Status: ${enabledSet.has(currentKey) ? "enabled" : "disabled"}`;
    })
    .join("\n");
}

export function setAutomationEnabledState(
  content: string,
  automationKey: string,
  enabled: boolean,
): string {
  const parsed = parseAutomationsMarkdown(content);
  const nextEnabled = parsed.enabledKeys.filter((key) => key !== automationKey);
  if (enabled && !nextEnabled.includes(automationKey)) {
    nextEnabled.push(automationKey);
  }
  const enabledSet = new Set(nextEnabled);
  const withEnabledSection = replaceEnabledAutomationsSection(content, nextEnabled);
  return replaceAutomationStatuses(withEnabledSection, enabledSet);
}
