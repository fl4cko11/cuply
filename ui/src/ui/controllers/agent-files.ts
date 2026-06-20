import type { GatewayBrowserClient } from "../gateway.ts";
import type {
  AgentFileEntry,
  AgentsFilesGetResult,
  AgentsFilesListResult,
  AgentsFilesSetResult,
} from "../types.ts";

export type AgentFilesState = {
  client: GatewayBrowserClient | null;
  connected: boolean;
  agentFilesLoading: boolean;
  agentFilesError: string | null;
  agentFilesList: AgentsFilesListResult | null;
  agentFileContents: Record<string, string>;
  agentFileDrafts: Record<string, string>;
  agentFileActive: string | null;
  agentFileSaving: boolean;
  agentFilesAgentId: string | null;
};

const MEMORY_FILE_NAME = "MEMORY.md";
const MEMORY_FACTS_HEADING = "## Memory Graph Facts";

function appendMemoryGraphFact(baseContent: string, fact: string): string {
  const normalizedFact = fact.trim().replace(/\s+/g, " ");
  if (!normalizedFact) {
    return baseContent;
  }

  const bullet = `- ${normalizedFact}`;
  if (baseContent.includes(`\n${bullet}\n`) || baseContent.endsWith(`\n${bullet}`)) {
    return baseContent;
  }

  const trimmed = baseContent.trimEnd();
  if (!trimmed) {
    return `# Memory\n\n${MEMORY_FACTS_HEADING}\n${bullet}\n`;
  }
  if (trimmed.includes(MEMORY_FACTS_HEADING)) {
    return `${trimmed}\n${bullet}\n`;
  }
  return `${trimmed}\n\n${MEMORY_FACTS_HEADING}\n${bullet}\n`;
}

function mergeFileEntry(
  list: AgentsFilesListResult | null,
  entry: AgentFileEntry,
): AgentsFilesListResult | null {
  if (!list) {
    return list;
  }
  const hasEntry = list.files.some((file) => file.name === entry.name);
  const nextFiles = hasEntry
    ? list.files.map((file) => (file.name === entry.name ? entry : file))
    : [...list.files, entry];
  return { ...list, files: nextFiles };
}

export async function loadAgentFiles(state: AgentFilesState, agentId: string) {
  if (!state.client || !state.connected || state.agentFilesLoading) {
    return;
  }
  state.agentFilesLoading = true;
  state.agentFilesError = null;
  state.agentFilesAgentId = agentId;
  try {
    const res = await state.client.request<AgentsFilesListResult | null>("agents.files.list", {
      agentId,
    });
    if (res) {
      state.agentFilesList = res;
      const contentEntries = await Promise.all(
        res.files.map(async (file) => {
          try {
            const detail = await state.client?.request<AgentsFilesGetResult | null>("agents.files.get", {
              agentId,
              name: file.name,
            });
            return [file.name, detail?.file?.content ?? ""] as const;
          } catch {
            return [file.name, state.agentFileContents[file.name] ?? ""] as const;
          }
        }),
      );
      state.agentFileContents = {
        ...state.agentFileContents,
        ...Object.fromEntries(contentEntries),
      };
      state.agentFileDrafts = {
        ...state.agentFileDrafts,
        ...Object.fromEntries(
          contentEntries.map(([name, content]) => [name, state.agentFileDrafts[name] ?? content]),
        ),
      };
      if (state.agentFileActive && !res.files.some((file) => file.name === state.agentFileActive)) {
        state.agentFileActive = null;
      }
    }
  } catch (err) {
    state.agentFilesError = String(err);
  } finally {
    state.agentFilesLoading = false;
  }
}

export async function loadAgentFileContent(
  state: AgentFilesState,
  agentId: string,
  name: string,
  opts?: { force?: boolean; preserveDraft?: boolean },
) {
  if (!state.client || !state.connected || state.agentFilesLoading) {
    return;
  }
  if (!opts?.force && Object.hasOwn(state.agentFileContents, name)) {
    return;
  }
  state.agentFilesLoading = true;
  state.agentFilesError = null;
  state.agentFilesAgentId = agentId;
  try {
    const res = await state.client.request<AgentsFilesGetResult | null>("agents.files.get", {
      agentId,
      name,
    });
    if (res?.file) {
      const content = res.file.content ?? "";
      const previousBase = state.agentFileContents[name] ?? "";
      const currentDraft = state.agentFileDrafts[name];
      const preserveDraft = opts?.preserveDraft ?? true;
      state.agentFilesList = mergeFileEntry(state.agentFilesList, res.file);
      state.agentFileContents = { ...state.agentFileContents, [name]: content };
      if (
        !preserveDraft ||
        !Object.hasOwn(state.agentFileDrafts, name) ||
        currentDraft === previousBase
      ) {
        state.agentFileDrafts = { ...state.agentFileDrafts, [name]: content };
      }
    }
  } catch (err) {
    state.agentFilesError = String(err);
  } finally {
    state.agentFilesLoading = false;
  }
}

export async function saveAgentFile(
  state: AgentFilesState,
  agentId: string,
  name: string,
  content: string,
) {
  if (!state.client || !state.connected || state.agentFileSaving) {
    return;
  }
  state.agentFileSaving = true;
  state.agentFilesError = null;
  state.agentFilesAgentId = agentId;
  try {
    const res = await state.client.request<AgentsFilesSetResult | null>("agents.files.set", {
      agentId,
      name,
      content,
    });
    if (res?.file) {
      state.agentFilesList = mergeFileEntry(state.agentFilesList, res.file);
      state.agentFileContents = { ...state.agentFileContents, [name]: content };
      state.agentFileDrafts = { ...state.agentFileDrafts, [name]: content };
    }
  } catch (err) {
    state.agentFilesError = String(err);
  } finally {
    state.agentFileSaving = false;
  }
}

export async function appendAgentMemoryFact(
  state: AgentFilesState,
  agentId: string,
  fact: string,
) {
  const normalizedFact = fact.trim();
  if (!normalizedFact) {
    return;
  }
  if (!Object.hasOwn(state.agentFileContents, MEMORY_FILE_NAME)) {
    await loadAgentFileContent(state, agentId, MEMORY_FILE_NAME, {
      force: true,
      preserveDraft: false,
    });
  }
  const baseContent =
    state.agentFileDrafts[MEMORY_FILE_NAME] ?? state.agentFileContents[MEMORY_FILE_NAME] ?? "";
  const nextContent = appendMemoryGraphFact(baseContent, normalizedFact);
  await saveAgentFile(state, agentId, MEMORY_FILE_NAME, nextContent);
}
