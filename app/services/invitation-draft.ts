import type { InvitationDelivery } from "../types/invitation-delivery";

export interface InvitationDraft extends InvitationDelivery {
  inRegion: boolean;
  regionalCdek: boolean;
}

// Keep the invitation token out of browser storage keys.
export async function invitationDraftKey(startapp: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(startapp),
  );
  const suffix = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return "majlis:delivery-draft:v1:" + suffix;
}

export function readInvitationDraft(
  storage: Storage,
  key: string,
): InvitationDraft | null {
  const raw = storage.getItem(key);
  if (!raw) return null;
  const draft = JSON.parse(raw);
  if (
    !draft ||
    typeof draft.recipientName !== "string" ||
    typeof draft.phone !== "string" ||
    !/^\+7\d{10}$/.test(draft.phone) ||
    typeof draft.city !== "string" ||
    !["cdek", "pickup", "moscowCourier"].includes(draft.method) ||
    typeof draft.inRegion !== "boolean" ||
    typeof draft.regionalCdek !== "boolean"
  ) {
    throw new Error("Invalid draft");
  }
  return draft;
}
