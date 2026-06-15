import type { CronJob, CronJobCreate } from "../cron/types.js";

export type AutomationPresetKey =
  | "daily-news-summary"
  | "message-summary"
  | "calendar-assistant";

export type AutomationPreset = {
  key: AutomationPresetKey;
  title: string;
  category: string;
  badge: string;
  description: string;
  tags: string[];
  defaultCronExpr: string;
  defaultTimezone?: string;
  jobDescription: string;
  prompt: string;
};

export type DailyNewsSourcesConfig = {
  searchAcrossWeb: boolean;
  siteUrls: string[];
};

export type MessageSummarySourcesConfig = {
  gmailAccount?: string;
  includeGmail: boolean;
  channelIds: string[];
};

export type CalendarAssistantSourcesConfig = {
  includeGoogleCalendar: boolean;
};

const DAILY_NEWS_SOURCE_FALLBACK_SENTENCE =
  "Do not search broadly across the web. If no approved websites are configured yet, clearly say that the source list still needs to be set up.";
const DAILY_NEWS_SOURCE_NAME_RESOLUTION_SENTENCE =
  "If an approved source entry is only a publication name and not a URL, resolve it to the publication's official website before using it, and cite that resolved link in the briefing.";
const AUTOMATION_BLOCK_START = "<!-- OPENCLAW_AUTOMATION:";
const AUTOMATION_BLOCK_END = "<!-- /OPENCLAW_AUTOMATION -->";

export const AUTOMATION_PRESETS: AutomationPreset[] = [
  {
    key: "daily-news-summary",
    title: "Daily News Summary",
    category: "Research",
    badge: "Runs daily",
    description:
      "A personalized daily briefing from selected sources, topics, and industries summarized by your agent.",
    tags: ["research", "monitoring", "briefing", "sources"],
    defaultCronExpr: "0 8 * * *",
    jobDescription: "OpenClaw automation preset: daily-news-summary",
    prompt: [
      "Run the Daily News Summary automation.",
      "Produce a concise daily briefing that still works when some search tooling is unavailable.",
      "Begin the briefing immediately without asking follow-up questions first.",
      "Default to a general briefing unless the schedule itself already specifies a narrower scope.",
      "Prefer reliable recent sources, remove duplicates by topic, keep only the most relevant stories, and summarize each chosen story in one or two lines.",
      'Organize the result as "Top stories", "Key insights", "Opportunities", "Risks", and "Watch next".',
      "Keep it concise, use bullets instead of tables, avoid filler, and cite source names and links when practical.",
    ].join(" "),
  },
  {
    key: "message-summary",
    title: "Message Summary",
    category: "Communication",
    badge: "Connected",
    description:
      "Summarize what matters from Gmail, Telegram, and other channels without reading every thread.",
    tags: ["Gmail", "Telegram", "inbox", "chat"],
    defaultCronExpr: "0 18 * * *",
    jobDescription: "OpenClaw automation preset: message-summary",
    prompt: [
      "Run the Message Summary automation.",
      "Produce a compact digest of recent inbound communications without sending replies automatically.",
      "If no inbox or readable message source is available, say so clearly instead of fabricating a digest.",
      "Group related messages into threads, remove low-signal duplicates, and classify them into urgent, important, waiting on others, and low-priority.",
      "For urgent or important threads, extract who it is from, what changed, what action is needed, and any deadline or commitment.",
      'Organize the result as "Urgent messages", "Important follow-ups", "Waiting on others", and "Low-priority updates".',
      "Keep it concise, preserve names and dates accurately, prefer action-oriented summaries, and include an obvious next step when one exists.",
    ].join(" "),
  },
  {
    key: "calendar-assistant",
    title: "Calendar Assistant",
    category: "Planning",
    badge: "Ready",
    description:
      "Prep notes for every meeting, draft replies, and keep your calendar tidy automatically.",
    tags: ["calendar", "meetings", "agenda", "prep"],
    defaultCronExpr: "0 7 * * *",
    jobDescription: "OpenClaw automation preset: calendar-assistant",
    prompt: [
      "Run the Calendar Assistant automation.",
      "Review upcoming events and deadlines, detect conflicts, and prepare concise recommendations without making external changes.",
      "If no calendar or reminder source is accessible, state that clearly instead of inventing a report.",
      "Review the next 24 hours by default, extend to 48 hours when the day is crowded, and flag overlaps, back-to-back meetings, missing prep buffers, overloaded periods, and deadlines with no visible work block before them.",
      'Organize the result as "Upcoming priorities", "Potential conflicts", "Suggested actions", and "Reminder recommendations".',
      "Keep it concise, use bullets, include exact times when available, distinguish confirmed events from inferred risks, and never modify calendars without explicit approval.",
    ].join(" "),
  },
];

const PRESET_BY_KEY = new Map(AUTOMATION_PRESETS.map((preset) => [preset.key, preset] as const));
const PRESET_BY_NAME = new Map(
  AUTOMATION_PRESETS.map((preset) => [preset.title.trim().toLowerCase(), preset] as const),
);

export function getAutomationPreset(key: AutomationPresetKey): AutomationPreset {
  const preset = PRESET_BY_KEY.get(key);
  if (!preset) {
    throw new Error(`Unknown automation preset: ${key}`);
  }
  return preset;
}

export function maybeGetAutomationPreset(key: string | null | undefined): AutomationPreset | null {
  if (!key) {
    return null;
  }
  return PRESET_BY_KEY.get(key as AutomationPresetKey) ?? null;
}

export function resolveAutomationPresetKeyFromCronJob(
  job: Pick<CronJob, "name" | "description">,
): AutomationPresetKey | null {
  const normalizedName = job.name.trim().toLowerCase();
  const matchByName = PRESET_BY_NAME.get(normalizedName);
  if (matchByName) {
    return matchByName.key;
  }
  const normalizedDescription = job.description?.trim().toLowerCase() ?? "";
  for (const preset of AUTOMATION_PRESETS) {
    if (normalizedDescription === preset.jobDescription.toLowerCase()) {
      return preset.key;
    }
  }
  return null;
}

export function buildAutomationCronJobCreate(
  preset: AutomationPreset,
  params: {
    agentId: string;
    enabled?: boolean;
    cronExpr?: string;
    timezone?: string;
    dailyNewsSources?: DailyNewsSourcesConfig;
  },
): CronJobCreate {
  const prompt = buildAutomationPresetPrompt(preset, {
    dailyNewsSources: params.dailyNewsSources,
  });
  return {
    name: preset.title,
    description: preset.jobDescription,
    agentId: params.agentId,
    enabled: params.enabled ?? true,
    deleteAfterRun: false,
    schedule: {
      kind: "cron",
      expr: params.cronExpr?.trim() || preset.defaultCronExpr,
      tz: params.timezone?.trim() || preset.defaultTimezone,
    },
    sessionTarget: "isolated",
    wakeMode: "now",
    payload: {
      kind: "agentTurn",
      message: prompt,
      lightContext: false,
    },
    delivery: {
      mode: "announce",
      channel: "last",
      bestEffort: false,
    },
  };
}

export function buildAutomationPresetPrompt(
  preset: AutomationPreset,
  options?: { dailyNewsSources?: DailyNewsSourcesConfig },
): string {
  if (preset.key !== "daily-news-summary") {
    return preset.prompt;
  }
  return buildDailyNewsSummaryPrompt(preset.prompt, options?.dailyNewsSources);
}

export function buildDailyNewsSummaryPrompt(
  basePrompt: string,
  dailyNewsSources?: DailyNewsSourcesConfig,
): string {
  if (!dailyNewsSources) {
    return basePrompt;
  }
  const sourceUrls = normalizeDailyNewsSourceEntries(dailyNewsSources.siteUrls);
  const sourceInstructions: string[] = [];
  if (dailyNewsSources.searchAcrossWeb) {
    sourceInstructions.push(
      sourceUrls.length > 0
        ? "Search broadly across the web only as a fallback or cross-check, while prioritizing the approved sources listed below first."
        : "Search broadly across the web when gathering the briefing, while still preferring trustworthy sources.",
    );
  } else if (sourceUrls.length > 0) {
    sourceInstructions.push(
      "Do not search broadly across the web by default. Prioritize the approved sources listed below.",
    );
  } else {
    sourceInstructions.push(DAILY_NEWS_SOURCE_FALLBACK_SENTENCE);
  }
  if (sourceUrls.length > 0) {
    sourceInstructions.push(`Approved sources: ${sourceUrls.join(", ")}.`);
    sourceInstructions.push(DAILY_NEWS_SOURCE_NAME_RESOLUTION_SENTENCE);
    sourceInstructions.push(
      "If a story is not available from those approved sources, mention the gap instead of silently switching to unrelated sources.",
    );
  }
  return `${basePrompt} ${sourceInstructions.join(" ")}`.trim();
}

const DAILY_NEWS_SOURCE_ALIASES: Record<string, string> = {
  bloomberg: "https://www.bloomberg.com",
  reuters: "https://www.reuters.com",
  "financial times": "https://www.ft.com",
  ft: "https://www.ft.com",
  "wall street journal": "https://www.wsj.com",
  wsj: "https://www.wsj.com",
  nytimes: "https://www.nytimes.com",
  "new york times": "https://www.nytimes.com",
  techcrunch: "https://techcrunch.com",
};

function looksLikeUrl(value: string): boolean {
  return /^https?:\/\//i.test(value) || /^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(value);
}

function normalizeDailyNewsSourceEntry(value: string): string {
  const normalized = value.trim();
  if (!normalized) {
    return "";
  }
  const alias = DAILY_NEWS_SOURCE_ALIASES[normalized.toLowerCase()];
  if (alias) {
    return alias;
  }
  if (/^https?:\/\//i.test(normalized)) {
    return normalized;
  }
  if (looksLikeUrl(normalized)) {
    return `https://${normalized.replace(/^\/+/, "")}`;
  }
  return normalized;
}

function normalizeDailyNewsSourceEntries(values: string[]): string[] {
  return uniqueTrimmedValues(values.map((value) => normalizeDailyNewsSourceEntry(value)));
}

function stripAutomationManagedBlock(prompt: string, blockKey: string): string {
  const normalized = prompt.trim();
  if (!normalized) {
    return "";
  }
  const startMarker = `${AUTOMATION_BLOCK_START}${blockKey} -->`;
  const pattern = new RegExp(
    `${escapeRegExp(startMarker)}[\\s\\S]*?${escapeRegExp(AUTOMATION_BLOCK_END)}`,
    "g",
  );
  return normalized.replace(pattern, "").trim();
}

function appendAutomationManagedBlock(
  prompt: string,
  blockKey: string,
  body: string | null,
): string {
  const basePrompt = stripAutomationManagedBlock(prompt, blockKey);
  const normalizedBody = body?.trim() ?? "";
  if (!normalizedBody) {
    return basePrompt;
  }
  const block = `${AUTOMATION_BLOCK_START}${blockKey} -->\n${normalizedBody}\n${AUTOMATION_BLOCK_END}`;
  return basePrompt ? `${basePrompt}\n\n${block}` : block;
}

function readAutomationManagedBlock(prompt: string, blockKey: string): string | null {
  const startMarker = `${AUTOMATION_BLOCK_START}${blockKey} -->`;
  const pattern = new RegExp(
    `${escapeRegExp(startMarker)}\\n?([\\s\\S]*?)\\n?${escapeRegExp(AUTOMATION_BLOCK_END)}`,
    "i",
  );
  const match = prompt.match(pattern);
  return match?.[1]?.trim() ?? null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function applyMessageSummarySourcesToPrompt(
  prompt: string,
  config: MessageSummarySourcesConfig,
): string {
  const channelIds = uniqueTrimmedValues(config.channelIds);
  const lines: string[] = ['Source scope for this Message Summary run:'];
  if (config.includeGmail) {
    lines.push(
      `- Gmail inbox: enabled${config.gmailAccount?.trim() ? ` (${config.gmailAccount.trim()})` : ""}`,
    );
  }
  if (channelIds.length > 0) {
    lines.push(`- Connected chat channels: ${channelIds.join(", ")}`);
  }
  if (config.includeGmail || channelIds.length > 0) {
    lines.push(
      "- Only summarize the sources listed above. If one of them is not actually readable yet, say that clearly.",
    );
  }
  return appendAutomationManagedBlock(
    prompt,
    "message-summary-sources",
    config.includeGmail || channelIds.length > 0 ? lines.join("\n") : null,
  );
}

export function parseMessageSummarySourcesFromPrompt(
  prompt: string,
): MessageSummarySourcesConfig | null {
  const block = readAutomationManagedBlock(prompt, "message-summary-sources");
  if (!block) {
    return null;
  }
  const gmailMatch = block.match(/- Gmail inbox:\s*enabled(?:\s*\(([^)]+)\))?/i);
  const channelsMatch = block.match(/- Connected chat channels:\s*(.+)/i);
  return {
    includeGmail: Boolean(gmailMatch),
    gmailAccount: gmailMatch?.[1]?.trim() ?? "",
    channelIds:
      channelsMatch?.[1]
        ?.split(",")
        .map((value) => value.trim())
        .filter(Boolean) ?? [],
  };
}

export function applyCalendarAssistantSourcesToPrompt(
  prompt: string,
  config: CalendarAssistantSourcesConfig,
): string {
  const body = config.includeGoogleCalendar
    ? [
        "Calendar source scope for this Calendar Assistant run:",
        "- Google Calendar: enabled",
        "- Only use Google Calendar data when it is actually connected and authorized. If it is unavailable, say that clearly.",
      ].join("\n")
    : null;
  return appendAutomationManagedBlock(prompt, "calendar-assistant-sources", body);
}

export function parseCalendarAssistantSourcesFromPrompt(
  prompt: string,
): CalendarAssistantSourcesConfig | null {
  const block = readAutomationManagedBlock(prompt, "calendar-assistant-sources");
  if (!block) {
    return null;
  }
  return {
    includeGoogleCalendar: /- Google Calendar:\s*enabled/i.test(block),
  };
}

function uniqueTrimmedValues(values: string[]): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const value of values) {
    const normalized = value.trim();
    if (!normalized) {
      continue;
    }
    const key = normalized.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    output.push(normalized);
  }
  return output;
}

export function parseDailyNewsSourcesConfigFromPrompt(prompt: string): DailyNewsSourcesConfig | null {
  const normalizedPrompt = prompt.trim();
  if (!normalizedPrompt) {
    return null;
  }
  const approvedSourcesMatch = normalizedPrompt.match(
    /Approved (?:sources|websites):\s*(.+?)\.\s+If a story is not available (?:from those approved sources|on those approved websites)/i,
  );
  const siteUrls =
    approvedSourcesMatch?.[1]
      ?.split(",")
      .map((value) => value.trim())
      .filter(Boolean) ?? [];
  if (
    /Search broadly across the web only as a fallback or cross-check/i.test(normalizedPrompt) ||
    /Search broadly across the web when gathering the briefing/i.test(normalizedPrompt)
  ) {
    return { searchAcrossWeb: true, siteUrls };
  }
  if (
    /Do not search broadly across the web by default/i.test(normalizedPrompt) ||
    normalizedPrompt.includes(DAILY_NEWS_SOURCE_FALLBACK_SENTENCE)
  ) {
    return { searchAcrossWeb: false, siteUrls };
  }
  if (siteUrls.length > 0) {
    return { searchAcrossWeb: false, siteUrls };
  }
  return null;
}

export function stripDailyNewsSourcesFromPrompt(prompt: string): string {
  return prompt
    .replace(
      /\s*Search broadly across the web only as a fallback or cross-check, while prioritizing the approved sources listed below first\.\s*/gi,
      " ",
    )
    .replace(
      /\s*Search broadly across the web when gathering the briefing, while still preferring trustworthy sources\.\s*/gi,
      " ",
    )
    .replace(
      /\s*Do not search broadly across the web by default\. Prioritize the approved sources listed below\.\s*/gi,
      " ",
    )
    .replace(
      /\s*Do not search broadly across the web by default\. Prioritize the approved websites listed below\.\s*/gi,
      " ",
    )
    .replace(new RegExp(`\\s*${escapeRegExp(DAILY_NEWS_SOURCE_FALLBACK_SENTENCE)}\\s*`, "gi"), " ")
    .replace(
      new RegExp(`\\s*${escapeRegExp(DAILY_NEWS_SOURCE_NAME_RESOLUTION_SENTENCE)}\\s*`, "gi"),
      " ",
    )
    .replace(/\s*Approved sources:\s*.+?\.\s*/gi, " ")
    .replace(/\s*Approved websites:\s*.+?\.\s*/gi, " ")
    .replace(
      /\s*If a story is not available from those approved sources, mention the gap instead of silently switching to unrelated sources\.\s*/gi,
      " ",
    )
    .replace(
      /\s*If a story is not available on those approved websites, mention the gap instead of silently switching to unrelated sources\.\s*/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}
