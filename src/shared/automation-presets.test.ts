import { describe, expect, it } from "vitest";
import {
  buildAutomationPresetPrompt,
  getAutomationPreset,
  parseDailyNewsSourcesConfigFromPrompt,
} from "./automation-presets.js";

describe("automation presets", () => {
  it("uses a Daily News Summary prompt that starts immediately", () => {
    const prompt = getAutomationPreset("daily-news-summary").prompt;

    expect(prompt).toContain("Begin the briefing immediately without asking follow-up questions first.");
    expect(prompt).not.toContain("On first activation, ask whether the user wants");
  });

  it("round-trips daily news source instructions in the generated prompt", () => {
    const prompt = buildAutomationPresetPrompt(getAutomationPreset("daily-news-summary"), {
      dailyNewsSources: {
        searchAcrossWeb: false,
        siteUrls: ["https://www.ft.com", "https://techcrunch.com"],
      },
    });

    expect(parseDailyNewsSourcesConfigFromPrompt(prompt)).toEqual({
      searchAcrossWeb: false,
      siteUrls: ["https://www.ft.com", "https://techcrunch.com"],
    });
  });
});
