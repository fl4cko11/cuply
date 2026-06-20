export const CHAT_ATTACHMENT_ACCEPT =
  "image/*,.pdf,.txt,.md,.csv,.json,.xml,.yml,.yaml,.log,.zip,.doc,.docx,.xls,.xlsx,.ppt,.pptx";

export function isSupportedChatAttachmentMimeType(mimeType: string | null | undefined): boolean {
  return typeof mimeType === "string";
}

export function isImageAttachmentMimeType(mimeType: string | null | undefined): boolean {
  return typeof mimeType === "string" && mimeType.startsWith("image/");
}

export function resolveChatAttachmentMimeType(file: File): string {
  const explicit = file.type?.trim();
  if (explicit) {
    return explicit;
  }
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".md")) {
    return "text/markdown";
  }
  if (lowerName.endsWith(".txt") || lowerName.endsWith(".log")) {
    return "text/plain";
  }
  if (lowerName.endsWith(".json")) {
    return "application/json";
  }
  if (lowerName.endsWith(".csv")) {
    return "text/csv";
  }
  if (lowerName.endsWith(".pdf")) {
    return "application/pdf";
  }
  return "application/octet-stream";
}
