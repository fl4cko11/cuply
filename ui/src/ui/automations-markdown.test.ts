import { describe, expect, it } from "vitest";
import {
  parseAutomationsMarkdown,
  setAutomationEnabledState,
} from "./automations-markdown.ts";

const SAMPLE = `# AUTOMATIONS.md

## Enabled Automations

- daily-news-summary
- calendar-assistant

---

## Automation: Daily News Summary

Status: enabled
Frequency: daily
Category: research

## Automation: Calendar Assistant

Status: enabled
Frequency: hourly
Category: planning

## Automation: Message Summary

Status: disabled
Frequency: daily
Category: comms
`;

describe("automations-markdown", () => {
  it("parses enabled automations and definitions", () => {
    const parsed = parseAutomationsMarkdown(SAMPLE);
    expect(parsed.enabledKeys).toEqual(["daily-news-summary", "calendar-assistant"]);
    expect(parsed.definitions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: "daily-news-summary",
          title: "Daily News Summary",
          status: "enabled",
          frequency: "daily",
          category: "research",
          source: "section",
        }),
        expect.objectContaining({
          key: "message-summary",
          status: "disabled",
          source: "section",
        }),
      ]),
    );
  });

  it("marks enabled-list placeholders when a section is missing", () => {
    const parsed = parseAutomationsMarkdown(`# AUTOMATIONS.md

## Enabled Automations

- daily-news-summary
- calendar-assistant

## Automation: Daily News Summary

Status: enabled
`);
    expect(parsed.definitions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: "daily-news-summary",
          source: "section",
        }),
        expect.objectContaining({
          key: "calendar-assistant",
          source: "enabled-list",
        }),
      ]),
    );
  });

  it("updates enabled section and status lines together", () => {
    const updated = setAutomationEnabledState(SAMPLE, "message-summary", true);
    expect(updated).toContain("- message-summary");
    expect(updated).toContain("## Automation: Message Summary");
    expect(updated).toContain("Status: enabled");
  });

  it("removes disabled items from the enabled section", () => {
    const updated = setAutomationEnabledState(SAMPLE, "calendar-assistant", false);
    const parsed = parseAutomationsMarkdown(updated);
    expect(parsed.enabledKeys).toEqual(["daily-news-summary"]);
    expect(updated).toContain("## Automation: Calendar Assistant");
    expect(updated).toContain("Status: disabled");
  });
});
