import { html, nothing } from "lit";
import type { SkillStatusEntry } from "../types.ts";

export function isPresetSkill(skill: SkillStatusEntry): boolean {
  const normalized = skill.source.trim().toLowerCase();
  return skill.bundled === true || normalized === "openclaw-bundled";
}

export function isUserVisibleSkill(skill: SkillStatusEntry): boolean {
  return !isPresetSkill(skill);
}

function formatSkillSourceLabel(source: string): string {
  const normalized = source.trim().toLowerCase();
  if (normalized === "openclaw-bundled") {
    return "Included";
  }
  if (normalized === "openclaw-workspace") {
    return "Workspace";
  }
  return source.replace(/[-_]+/g, " ");
}

function formatMissingOsLabel(os: string): string {
  const normalized = os.trim().toLowerCase();
  if (normalized === "darwin") {
    return "macOS only";
  }
  if (normalized === "win32") {
    return "Windows only";
  }
  if (normalized === "linux") {
    return "Linux only";
  }
  return `available on ${os}`;
}

export function computeSkillMissing(skill: SkillStatusEntry): string[] {
  return [
    ...skill.missing.bins.map((b) => `Needs app: ${b}`),
    ...skill.missing.env.map((e) => `Needs key: ${e}`),
    ...skill.missing.config.map((c) => `Needs setup: ${c}`),
    ...skill.missing.os.map((o) => formatMissingOsLabel(o)),
  ];
}

export function computeSkillReasons(skill: SkillStatusEntry): string[] {
  const reasons: string[] = [];
  if (skill.disabled) {
    reasons.push("turned off");
  }
  if (skill.blockedByAllowlist) {
    reasons.push("not allowed for this assistant");
  }
  return reasons;
}

export function renderSkillStatusChips(params: {
  skill: SkillStatusEntry;
  showBundledBadge?: boolean;
}) {
  const skill = params.skill;
  const showBundledBadge = Boolean(params.showBundledBadge);
  return html`
    <div class="chip-row" style="margin-top: 6px;">
      <span class="chip">${formatSkillSourceLabel(skill.source)}</span>
      ${showBundledBadge ? html` <span class="chip">Included</span> ` : nothing}
      <span class="chip ${skill.eligible ? "chip-ok" : "chip-warn"}">
        ${skill.eligible ? "ready" : "needs setup"}
      </span>
      ${skill.disabled ? html` <span class="chip chip-warn">off</span> ` : nothing}
    </div>
  `;
}
