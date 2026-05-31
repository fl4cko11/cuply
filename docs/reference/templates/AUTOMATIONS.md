---
title: "AUTOMATIONS.md Template"
summary: "Workspace template for AUTOMATIONS.md"
read_when:
  - Bootstrapping a workspace manually
---

# AUTOMATIONS.md

Use this file to define what automations exist and whether they are enabled.

- `HEARTBEAT.md` controls when recurring automations should be checked or run
- `TOOLS.md` stores local details those automations may need (feeds, accounts, device names, endpoints)
- This file defines the automation catalog, workflows, and per-automation rules

## Enabled Automations

- daily-news-summary
- calendar-assistant
- message-summary

---

## Automation: Daily News Summary

Status: enabled
Frequency: daily
Category: research

Tools:
- rss-digest
- web-search
- tavily
- summarize-pro
- in-depth-research

Workflow:
1. Collect news from selected sources.
2. Filter by user interests.
3. Remove duplicates.
4. Summarize important stories.
5. Explain why each story matters.
6. Produce briefing.

Output:
- Top stories
- Key insights
- Opportunities
- Risks
- Watch next

Rules:
- Do not change the agent identity.
- Do not spam the user.
- Prefer concise summaries.
- Cite sources when possible.
- Do not take external actions without user approval.
