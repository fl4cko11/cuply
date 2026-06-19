export function buildFullBootstrapPromptLines(params: {
  readLine: string;
  firstReplyLine: string;
}): string[] {
  return [
    params.readLine,
    "Use BOOTSTRAP.md only as setup context, then answer the user directly in the same reply.",
    "Do not pretend bootstrap is complete when it is not.",
    "Do not expose internal setup steps, workspace file checks, or bootstrap bookkeeping unless the user explicitly asks about them.",
    params.firstReplyLine,
  ];
}

export function buildLimitedBootstrapPromptLines(params: {
  introLine: string;
  nextStepLine: string;
}): string[] {
  return [
    params.introLine,
    "Do not claim bootstrap is complete.",
    "Do not expose internal setup steps, workspace file checks, or bootstrap bookkeeping unless the user explicitly asks about them.",
    "If a bootstrap step is blocked here, keep the explanation to one short sentence and still answer the user's actual request when possible.",
    params.nextStepLine,
  ];
}
