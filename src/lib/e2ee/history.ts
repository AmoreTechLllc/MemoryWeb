import { chatApi, type VaultItem } from "./api";
import { fromBase64, sha256, toHex, utf8 } from "./bytes";
import { openJson, sealJson, vaultKey } from "./keys";

/**
 * Conversations and their messages, as this account's devices read them: kept in the history vault on the Pod,
 * one item per conversation, sealed with the history key that comes from the recovery key, so every device and
 * approved app shows the same history, including messages from before it joined. The Pod only holds bytes.
 *
 * An item keeps a conversation's most recent MAX_KEPT messages; each device also keeps its own copy in memory.
 */

export type ChatMessage = {
  /** The activity's id on the sender's server, which makes the same message one entry on every device. */
  id: string;
  sender: string;
  text: string;
  at: string;
};

export type ChatConversation = {
  groupId: string;
  /** The conversation's order on the starter's Pod. */
  conversation?: string;
  startedBy?: string;
  /** Everyone in it (actor URIs), this account included. */
  members: string[];
  messages: ChatMessage[];
  /** Read up to this message's time, on any device. */
  readAt?: string;
  /** Accepted as a conversation, not a request (started here, replied to, or accepted). */
  accepted: boolean;
  /** This account left or was removed. */
  closed?: boolean;
  updatedAt: string;
};

const MAX_KEPT = 400;
const MAX_TEXT = 4000;
const aad = (itemKey: string, keyId: string) => `history\n${itemKey}\n${keyId}`;

export async function historyItemKey(groupId: string): Promise<string> {
  return `h:${toHex((await sha256(utf8(`paper chat history\n${groupId}`))).subarray(0, 20))}`;
}

/** Merges two copies of one conversation: messages by id, newest state for the rest. */
export function mergeConversation(a: ChatConversation | undefined, b: ChatConversation): ChatConversation {
  if (!a) return trim(b);
  const byId = new Map<string, ChatMessage>();
  for (const m of [...a.messages, ...b.messages]) if (!byId.has(m.id)) byId.set(m.id, m);
  const newer = a.updatedAt > b.updatedAt ? a : b;
  const older = newer === a ? b : a;
  const readAt = [a.readAt, b.readAt].filter(Boolean).sort().pop();
  return trim({
    ...older,
    ...newer,
    members: newer.members.length ? newer.members : older.members,
    messages: [...byId.values()].sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : x.id < y.id ? -1 : 1)),
    accepted: a.accepted || b.accepted,
    readAt,
  });
}

/** The vault takes items up to 256 KiB of base64; base64 grows bytes by a third, so the UTF-8 JSON stays under this. */
const MAX_JSON_BYTES = 180_000;
const bytesOf = (value: unknown) => utf8(JSON.stringify(value)).length;

function trim(c: ChatConversation): ChatConversation {
  let messages = c.messages.slice(-MAX_KEPT).map(m => (m.text.length > MAX_TEXT ? { ...m, text: m.text.slice(0, MAX_TEXT) } : m));
  // Oldest messages go first until the item fits (long messages can fill it before MAX_KEPT does).
  let size = bytesOf({ ...c, messages });
  while (size > MAX_JSON_BYTES && messages.length > 1) {
    const drop = Math.max(1, Math.ceil(messages.length * ((size - MAX_JSON_BYTES) / size)));
    messages = messages.slice(drop);
    size = bytesOf({ ...c, messages });
  }
  return { ...c, messages };
}

export class HistoryVault {
  private key: CryptoKey | null = null;
  private keyId = "";
  private versions = new Map<string, number>();

  async init(recoveryKey: Uint8Array, keyId: string) {
    this.key = await vaultKey(recoveryKey, "history");
    this.keyId = keyId;
  }

  get ready() {
    return !!this.key;
  }

  private async open(item: VaultItem): Promise<ChatConversation | null> {
    if (!this.key || item.keyId !== this.keyId) return null;
    try {
      return await openJson<ChatConversation>(this.key, fromBase64(item.ciphertext), aad(item.itemKey, item.keyId));
    } catch {
      return null;
    }
  }

  /** Every conversation in the vault. */
  async readAll(): Promise<ChatConversation[]> {
    const out: ChatConversation[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 50; page++) {
      const result = await chatApi.vaultList("history", cursor, true);
      for (const raw of result.items) {
        const item = raw as VaultItem;
        if (!item.ciphertext) continue;
        this.versions.set(item.itemKey, item.version);
        const c = await this.open(item);
        if (c) out.push(c);
      }
      cursor = result.next;
      if (!cursor) break;
    }
    return out;
  }

  /** Stores one conversation, merging with what another device stored in the meantime. */
  async write(conversation: ChatConversation): Promise<ChatConversation> {
    if (!this.key) return conversation;
    const itemKey = await historyItemKey(conversation.groupId);
    let next = trim(conversation);
    for (let attempt = 0; attempt < 3; attempt++) {
      const ifVersion = this.versions.get(itemKey) ?? 0;
      try {
        const ciphertext = await sealJson(this.key, next, aad(itemKey, this.keyId));
        const saved = await chatApi.vaultPut({ itemKey, kind: "history", ciphertext, keyId: this.keyId, ifVersion });
        this.versions.set(itemKey, saved.version);
        return next;
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code !== "VAULT_VERSION_CONFLICT") throw error;
        const current = await chatApi.vaultGet(itemKey).catch(() => null);
        if (!current) {
          this.versions.set(itemKey, 0);
          continue;
        }
        this.versions.set(itemKey, current.version);
        const theirs = await this.open(current);
        if (theirs) next = mergeConversation(theirs, next);
      }
    }
    throw new Error("VAULT_BUSY");
  }
}
