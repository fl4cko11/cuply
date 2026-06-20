export type BootstrapMode = "full" | "limited" | "none";

export function resolveBootstrapMode(params: {
  bootstrapPending: boolean;
  runKind?: "default" | "heartbeat" | "cron";
  isInteractiveUserFacing: boolean;
  isPrimaryRun: boolean;
  isCanonicalWorkspace: boolean;
  hasBootstrapFileAccess: boolean;
}): BootstrapMode {
  void params;
  return "none";
}
