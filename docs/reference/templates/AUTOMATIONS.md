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

---

## Automation: Calendar Assistant

Status: enabled
Frequency: hourly
Category: planning

Tools:
- calendar-api
- timezone-converter
- schedule-parser
- reminder-dispatch

Workflow:
1. Read upcoming events and pending invites.
2. Detect conflicts, gaps, and deadlines.
3. Prepare proposed schedule adjustments.
4. Draft concise reminders or follow-ups.
5. Wait for approval before sending or changing anything externally.

Output:
- Upcoming priorities
- Conflicts to resolve
- Suggested actions
- Draft reminders

Rules:
- Do not edit calendars without explicit approval.
- Respect the user's timezone and working hours.
- Prefer practical summaries over verbose planning notes.
- Escalate ambiguous conflicts instead of guessing.

---

## Automation: Message Summary

Status: enabled
Frequency: daily
Category: communications

Tools:
- inbox-reader
- thread-clustering
- summarize-pro
- priority-ranker

Workflow:
1. Collect recent inbound messages from configured sources.
2. Group related threads and remove duplicates.
3. Identify urgent, important, and low-signal items.
4. Summarize what changed and what needs attention.
5. Produce a compact digest for the user.

Output:
- Urgent threads
- Important follow-ups
- Waiting on others
- Low-priority noise

Rules:
- Do not send replies automatically.
- Preserve names, dates, and key commitments accurately.
- Prefer short summaries with clear next steps.
- Flag uncertainty when message intent is ambiguous.
