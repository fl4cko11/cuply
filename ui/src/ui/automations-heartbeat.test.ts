import { describe, expect, it } from "vitest";
import { syncHeartbeatTasksFromAutomations } from "./automations-heartbeat.ts";

const AUTOMATIONS_SAMPLE = `# AUTOMATIONS.md

## Enabled Automations

- daily-news-summary
- calendar-assistant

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
Category: communications
`;

describe("automations-heartbeat", () => {
  it("adds managed heartbeat tasks for enabled automations", () => {
    const updated = syncHeartbeatTasksFromAutomations("# HEARTBEAT.md\n", AUTOMATIONS_SAMPLE);

    expect(updated).toContain("tasks:");
    expect(updated).toContain("name: automation-daily-news-summary");
    expect(updated).toContain("name: automation-calendar-assistant");
    expect(updated).not.toContain("automation-message-summary");
  });

  it("preserves manual heartbeat tasks while refreshing managed ones", () => {
    const heartbeat = `# HEARTBEAT.md

tasks:
  - name: manual-check
    interval: 30m
    prompt: "Check server logs"
  - name: automation-old-entry
    interval: 1h
    prompt: "Old automation"

Keep the rest of this file as operator notes.
`;

    const updated = syncHeartbeatTasksFromAutomations(heartbeat, AUTOMATIONS_SAMPLE);

    expect(updated).toContain("name: manual-check");
    expect(updated).toContain("Check server logs");
    expect(updated).toContain("name: automation-daily-news-summary");
    expect(updated).not.toContain('prompt: "Old automation"');
    expect(updated).toContain("Keep the rest of this file as operator notes.");
  });
});
