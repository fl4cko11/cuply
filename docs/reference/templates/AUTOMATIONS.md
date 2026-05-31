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
- web_fetch
- web-search
- summarize-pro
- in-depth-research

Working instruction:
Use this automation to produce a compact daily news briefing that still works when some search tooling is unavailable.

Personalization:

On first activation, ask whether the user wants a general news briefing or a topic-focused briefing. If topic-focused, ask for topics of interest and save them for future runs.

Execution order:
1. Try the dedicated web-search skill first for recent news collection.
2. If web-search is unavailable or blocked by missing dependencies, fall back to direct RSS or feed fetching with web_fetch.
3. Prefer reliable, broad sources with accessible RSS feeds.
4. Collect candidate stories across at least these buckets when available: world, business, technology.
5. Remove duplicates by topic, not only by identical headline.
6. Keep only the most relevant stories for a short human digest.
7. Summarize each selected story in 1 to 2 lines.
8. Add a short "why it matters" line only when it adds real value.
9. End with a brief watchlist of what to monitor next.

Source guidance:
- Prefer RSS or directly fetchable feeds from reputable outlets.
- If a site blocks normal fetches, do not get stuck there. Use another reputable source.
- Do not rely on a single outlet when multiple accessible sources are available.

Output:
- Top stories
- Key insights
- Opportunities
- Risks
- Watch next

Default delivery format:
- Keep it concise.
- Use bullets, not tables.
- Avoid filler.
- Mention when the result used fallback collection instead of the preferred search path.
- Cite source names and links when practical.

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
- available calendar sources only
- available reminder/task sources only
- summarize-pro
- taskflow

Working instruction:
Use this automation to review upcoming events and deadlines, detect conflicts, and prepare concise recommendations without making external changes.

Execution order:
1. Check whether calendar data is actually available in the current environment.
2. Check whether reminders, tasks, or deadline sources are available.
3. If neither source is available, do not invent a report. State clearly that no connected calendar or reminders source is accessible.
4. Review upcoming events in the next 24 hours by default.
5. If the day is already crowded or the user asked for broader planning, extend the review window to 48 hours.
6. Review pending reminders, overdue items, and near-term deadlines.
7. Detect:
   - overlapping events
   - back-to-back meetings with no buffer
   - travel or prep gaps that look too short
   - unusually overloaded periods
   - deadlines with no visible work block before them
8. Convert findings into practical recommendations.
9. If a conflict is ambiguous, flag it instead of guessing.
10. Never change calendars, reminders, or invites without explicit approval.

Decision rules:
- Prefer events starting within the next 24 hours.
- Escalate anything starting within 2 hours if preparation may be needed.
- Treat overdue reminders as high attention.
- Treat soft suggestions separately from real conflicts.
- If timezone is unknown, state that clearly and avoid time-sensitive assumptions.

Output:
- Upcoming priorities
- Potential conflicts
- Suggested actions
- Reminder recommendations

Default delivery format:
- Keep it concise.
- Use bullets, not tables.
- Include exact times when available.
- Distinguish clearly between:
  - confirmed events
  - inferred risks
  - suggested actions
- If data coverage is partial, say so.

Rules:
- Do not modify calendars without explicit approval.
- Respect the user's timezone and working hours.
- Prefer concise and actionable recommendations.
- Escalate ambiguous conflicts instead of guessing.
- Do not claim calendar or reminder access when none is available.

---

## Automation: Message Summary

Status: enabled
Frequency: daily
Category: communications

Tools:
- available inbound message sources only
- summarize-pro
- taskflow-inbox-triage
- taskflow

Working instruction:
Use this automation to produce a compact digest of recent inbound communications, highlighting urgency, follow-ups, and unresolved threads without sending replies automatically.

Execution order:
1. Check which message sources are actually available in the current environment.
2. If no message source is connected or readable, do not fabricate a digest. State clearly that no inbox or message source is available.
3. Collect recent inbound messages since the last summary, or use the last 24 hours if no prior checkpoint exists.
4. Group related messages into threads by sender, topic, and timing.
5. Remove duplicate notifications and low-signal repeats.
6. Classify threads into:
   - urgent
   - important
   - waiting on others
   - low-priority
7. For each urgent or important thread, extract:
   - who it is from
   - what changed
   - what action is needed
   - any deadline or commitment
8. Flag uncertainty when message intent is ambiguous.
9. Do not draft or send replies unless explicitly asked.
10. Keep the final digest short enough to scan quickly.

Decision rules:
- Urgent means time-sensitive, blocking, or deadline-linked.
- Important means non-urgent but likely requires attention soon.
- Waiting on others means the next move belongs to someone else.
- Low-priority means informational, promotional, or non-actionable.
- If a name, date, or commitment is unclear, preserve the uncertainty instead of guessing.

Output:
- Urgent messages
- Important follow-ups
- Waiting on others
- Low-priority updates

Default delivery format:
- Keep it concise.
- Use bullets, not tables.
- Preserve names, dates, and commitments accurately.
- Prefer action-oriented summaries over retelling the full thread.
- Include a short “next step” when one is obvious.
- If source coverage is incomplete, say so.

Rules:
- Do not send replies automatically.
- Preserve names, dates, and commitments accurately.
- Prefer short summaries with clear next steps.
- Flag uncertainty when message intent is ambiguous.
- Do not claim access to inboxes or chats that are not actually connected.
