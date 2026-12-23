import { apiRequest } from "../api/client";

/**
 * Memory's relay for encrypted Chat (/v1/chat/e2ee/*). Memory passes encrypted bytes to and from the account's Pod
 * and never holds a key. Needs the Pod's "Chat" app permission (CHAT_ACCESS_REQUIRED otherwise).
 */

export type MlsObject = {
  id?: string;
  type: string | string[];
  mediaType: "message/mls";
  encoding: "base64";
  content: string;
  conversation?: string;
  ciphersuite?: string;
  attributedTo?: string;
};

export type MlsActivity = {
  id: string;
  type: string | string[];
  actor: string;
  to?: string | string[];
  cc?: string | string[];
  published?: string;
  object: MlsObject;
};

export type Page<T> = { items: T[]; next: string | null };

export type VaultKind = "history" | "recovery" | "filters" | "settings";
export type VaultItemMeta = { itemKey: string; kind: VaultKind; keyId: string; version: number; modified: string };
export type VaultItem = VaultItemMeta & { ciphertext: string };

const q = (params: Record<string, string | number | undefined | null>) => {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") search.set(k, String(v));
  const s = search.toString();
  return s ? `?${s}` : "";
};

export const chatApi = {
  /** The account's MLS activities, sent and received, newest first. */
  messages: (cursor?: string | null, limit = 50) =>
    apiRequest<Page<MlsActivity>>(`chat/e2ee/messages${q({ cursor, limit })}`),
  /** The account's own published KeyPackages (every device's). */
  ownKeyPackages: (cursor?: string | null, limit = 50) =>
    apiRequest<Page<MlsObject>>(`chat/e2ee/key-packages${q({ cursor, limit })}`),
  /** Someone else's KeyPackages, read from their own server and checked as theirs. */
  keyPackagesOf: (actor: string) =>
    apiRequest<{ items: Array<{ id: string; content: string; ciphersuite: string; generator?: unknown }> }>(
      `chat/e2ee/key-packages/of${q({ actor })}`,
    ),
  send: (activity: Record<string, unknown>) =>
    apiRequest<{ id: string | null }>("chat/e2ee/outbox", { method: "POST", body: JSON.stringify({ activity }) }),
  startConversation: (members: string[]) =>
    apiRequest<{ conversation: string; members: string[] }>("chat/e2ee/conversations", {
      method: "POST",
      body: JSON.stringify({ members }),
    }),
  conversationItems: (conversation: string, after = 0, limit = 50) =>
    apiRequest<{ items: Array<{ id: string; sequence: number }>; next: number | null }>(
      `chat/e2ee/conversations/items${q({ conversation, after, limit })}`,
    ),
  vaultList: (kind?: VaultKind, cursor?: string | null, withCiphertext = false) =>
    apiRequest<Page<VaultItem | VaultItemMeta>>(
      `chat/e2ee/vault${q({ kind, cursor, withCiphertext: withCiphertext ? "true" : undefined, limit: withCiphertext ? 20 : 100 })}`,
    ),
  vaultGet: (itemKey: string) => apiRequest<VaultItem>(`chat/e2ee/vault/item${q({ itemKey })}`),
  vaultPut: (item: { itemKey: string; kind: VaultKind; ciphertext: string; keyId: string; ifVersion?: number }) =>
    apiRequest<VaultItemMeta>("chat/e2ee/vault", { method: "PUT", body: JSON.stringify({ item }) }),
  vaultDelete: (itemKey: string, ifVersion?: number) =>
    apiRequest<{ deleted: boolean }>(`chat/e2ee/vault${q({ itemKey, ifVersion })}`, { method: "DELETE" }),
};
