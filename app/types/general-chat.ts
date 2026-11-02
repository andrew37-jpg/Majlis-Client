import type { ChatPresentation } from "./chat";

// Frontend adapter contract, NOT an undocumented backend DTO or endpoint.
// The future API adapter validates server responses and maps them to these views.
export interface GeneralChatMessage {
  id: string;
  text: string;
  createdAt: string;
  authorRole: "client" | "manager";
  authorName: string;
  status?: string;
  isRead?: boolean;
  readLabel?: string;
}
export interface GeneralChatPage {
  messages: GeneralChatMessage[];
  nextCursor: string | null;
  hasMore: boolean;
  canSend: boolean;
  presentation?: ChatPresentation;
}
export interface GeneralChatAdapter {
  load(options: {
    after: string | null;
    signal: AbortSignal;
  }): Promise<GeneralChatPage>;
  send(
    text: string,
    options: { idempotencyKey: string; signal: AbortSignal },
  ): Promise<GeneralChatMessage>;
  markRead?(messageIds: readonly string[], signal: AbortSignal): Promise<void>;
}
