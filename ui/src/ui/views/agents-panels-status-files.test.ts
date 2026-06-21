import { describe, expect, it } from "vitest";
import { replaceMemoryFactContent } from "./agents-panels-status-files.ts";

describe("replaceMemoryFactContent", () => {
  it("removes the fact line when the edited text is cleared", () => {
    const content = `# Memory

## Memory Graph Facts
- @parent(root:assistant) Existing fact
- @parent(file:AGENTS.md) New branch
`;

    const nextContent = replaceMemoryFactContent(content, "fact:1", "");

    expect(nextContent).toBe(`# Memory

## Memory Graph Facts
- @parent(root:assistant) Existing fact
`);
    expect(nextContent).not.toContain("@parent(file:AGENTS.md)");
  });
});
