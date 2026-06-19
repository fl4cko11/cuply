import type { GatewayBrowserClient } from "../gateway.ts";
import type { SkillStatusReport } from "../types.ts";

let latestSkillsRequestId = 0;

export type AgentSkillsState = {
  client: GatewayBrowserClient | null;
  connected: boolean;
  agentSkillsLoading: boolean;
  agentSkillsError: string | null;
  agentSkillsReport: SkillStatusReport | null;
  agentSkillsAgentId: string | null;
};

export async function loadAgentSkills(state: AgentSkillsState, agentId: string) {
  if (!state.client || !state.connected) {
    return;
  }
  const requestId = ++latestSkillsRequestId;
  state.agentSkillsLoading = true;
  state.agentSkillsError = null;
  state.agentSkillsAgentId = agentId;
  try {
    const res = await state.client.request("skills.status", { agentId });
    if (requestId === latestSkillsRequestId && res) {
      state.agentSkillsReport = res as SkillStatusReport;
    }
  } catch (err) {
    if (requestId === latestSkillsRequestId) {
      state.agentSkillsError = String(err);
    }
  } finally {
    if (requestId === latestSkillsRequestId) {
      state.agentSkillsLoading = false;
    }
  }
}
