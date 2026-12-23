import { chatApi, type VaultItem } from "./api";
import { fromBase64, sha256, toHex, utf8 } from "./bytes";
import { openJson, sealJson, vaultKey } from "./keys";

/**
 * Conversations and their messages, as this account's devices read them: kept in the history vault on the Pod,
 * one item per conversation, sealed with the history key that comes from the recovery key, so every device and
 * approved app shows the same history, including messages from before it joined. The Pod only holds bytes.
 *
 * A conversation keeps every message. Its copy is split into items the vault can hold: a head with everything but
 * the messages, and parts of messages in order (`h:<id>` and `h:<id>:0`, `h:<id>:1`, …), each under the item limit.
 * A new message changes only the last part, so a long conversation isn't written whole for each one. The head is
 * written after its parts, so a device never reads a head whose parts aren't there yet. A copy from before parts
 * (the messages in the head) is read as it is and rewritten in parts on the next change.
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
/** At most this many parts per conversation (millions of short messages); the vault keeps 20,000 items per account. */
const MAX_PARTS = 500;

function trim(c: ChatConversation): ChatConversation {
  if (!c.messages.some(m => m.text.length > MAX_TEXT)) return c;
  return { ...c, messages: c.messages.map(m => (m.text.length > MAX_TEXT ? { ...m, text: m.text.slice(0, MAX_TEXT) } : m)) };
}

type Head = Omit<ChatConversation, "messages"> & { v: 2; parts: number };
type Part = { groupId: string; index: number; messages: ChatMessage[] };
/** A head from before parts, which held the messages itself. */
type OldHead = ChatConversation & { v?: undefined };

/** The messages in parts that each fit an item, oldest first. A part holds at least one message. */
export function splitMessages(groupId: string, messages: ChatMessage[]): ChatMessage[][] {
  const parts: ChatMessage[][] = [];
  let current: ChatMessage[] = [];
  // The part's own wrapping (group id, index), with room to spare.
  let size = bytesOf({ groupId, index: MAX_PARTS, messages: [] });
  const empty = size;
  for (const m of messages) {
    const add = bytesOf(m) + 1;
    if (current.length > 0 && size + add > MAX_JSON_BYTES) {
      parts.push(current);
      current = [];
      size = empty;
    }
    current.push(m);
    size += add;
  }
  if (current.length > 0 || parts.length === 0) parts.push(current);
  // Past the cap, the oldest parts are dropped: a conversation that size is far past what a device shows.
  return parts.length > MAX_PARTS ? parts.slice(parts.length - MAX_PARTS) : parts;
}

/** A message read from two parts (a part left from before the messages moved) is one message, in order. */
function dedupe(c: ChatConversation): ChatConversation {
  return mergeConversation({ ...c, messages: [] }, c);
}

const partKey = (base: string, index: number) => `${base}:${index}`;
const baseOf = (itemKey: string) => itemKey.replace(/:\d+$/, "");

export class HistoryVault {
  private key: CryptoKey | null = null;
  private keyId = "";
  private versions = new Map<string, number>();
  /** What each item held when this device last read or wrote it, so an unchanged part isn't written again. */
  private written = new Map<string, string>();

  async init(recoveryKey: Uint8Array, keyId: string) {
    this.key = await vaultKey(recoveryKey, "history");
    this.keyId = keyId;
  }

  get ready() {
    return !!this.key;
  }

  private async openItem<T>(item: VaultItem): Promise<T | null> {
    if (!this.key || item.keyId !== this.keyId) return null;
    try {
      const value = await openJson<T>(this.key, fromBase64(item.ciphertext), aad(item.itemKey, item.keyId));
      this.versions.set(item.itemKey, item.version);
      this.written.set(item.itemKey, JSON.stringify(value));
      return value;
    } catch {
      return null;
    }
  }

  /** One conversation from its head and parts; parts a head doesn't count yet are taken in too. */
  private assemble(head: Head | OldHead | null, parts: Part[]): ChatConversation | null {
    if (!head || typeof head.groupId !== "string") return null;
    const own = parts.filter(p => p.groupId === head.groupId);
    if (head.v !== 2) {
      // From before parts: the messages are in the head.
      const old = head as OldHead;
      return dedupe({ ...old, messages: [...(Array.isArray(old.messages) ? old.messages : []), ...own.flatMap(p => (Array.isArray(p.messages) ? p.messages : []))] });
    }
    const { v: _v, parts: _parts, ...rest } = head;
    void _v;
    void _parts;
    const messages = own.sort((a, b) => a.index - b.index).flatMap(p => (Array.isArray(p.messages) ? p.messages : []));
    return dedupe({ ...rest, messages });
  }

  /** Every conversation in the vault. */
  async readAll(): Promise<ChatConversation[]> {
    const heads = new Map<string, Head | OldHead>();
    const parts = new Map<string, Part[]>();
    let cursor: string | null = null;
    for (let page = 0; page < 2000; page++) {
      const result = await chatApi.vaultList("history", cursor, true);
      for (const raw of result.items) {
        const item = raw as VaultItem;
        if (!item.ciphertext) continue;
        const base = baseOf(item.itemKey);
        if (base === item.itemKey) {
          const head = await this.openItem<Head | OldHead>(item);
          if (head) heads.set(base, head);
        } else {
          const part = await this.openItem<Part>(item);
          if (part) parts.set(base, [...(parts.get(base) ?? []), part]);
        }
      }
      cursor = result.next;
      if (!cursor) break;
    }
    const out: ChatConversation[] = [];
    for (const [base, head] of heads) {
      const c = this.assemble(head, parts.get(base) ?? []);
      if (c) out.push(c);
    }
    return out;
  }

  /** A conversation's head and parts as the vault holds them now (parts up to `atLeast`, even past the head's count). */
  private async readOne(base: string, atLeast: number): Promise<{ head: Head | OldHead | null; parts: Part[] }> {
    const get = async <T,>(itemKey: string): Promise<T | null> => {
      try {
        return await this.openItem<T>(await chatApi.vaultGet(itemKey));
      } catch (error) {
        if ((error as { code?: string }).code === "NOT_FOUND" || (error as { status?: number }).status === 404) {
          this.versions.delete(itemKey);
          this.written.delete(itemKey);
          return null;
        }
        throw error;
      }
    };
    const head = await get<Head | OldHead>(base);
    // Another device may have written parts before its head, so the parts this device writes are read either way.
    const count = Math.min(Math.max(head?.v === 2 ? head.parts : 0, atLeast), MAX_PARTS);
    const parts: Part[] = [];
    for (let i = 0; i < count; i++) {
      const part = await get<Part>(partKey(base, i));
      if (part) parts.push(part);
    }
    return { head, parts };
  }

  private async put(itemKey: string, value: unknown) {
    const json = JSON.stringify(value);
    if (this.written.get(itemKey) === json && this.versions.has(itemKey)) return;
    const ciphertext = await sealJson(this.key!, value, aad(itemKey, this.keyId));
    const saved = await chatApi.vaultPut({ itemKey, kind: "history", ciphertext, keyId: this.keyId, ifVersion: this.versions.get(itemKey) ?? 0 });
    this.versions.set(itemKey, saved.version);
    this.written.set(itemKey, json);
  }

  /** Stores one conversation, merging with what another device stored in the meantime. */
  async write(conversation: ChatConversation): Promise<ChatConversation> {
    if (!this.key) return conversation;
    const base = await historyItemKey(conversation.groupId);
    let next = trim(conversation);
    for (let attempt = 0; attempt < 3; attempt++) {
      const parts = splitMessages(next.groupId, next.messages);
      const { messages: _messages, ...rest } = next;
      void _messages;
      try {
        for (let i = 0; i < parts.length; i++) await this.put(partKey(base, i), { groupId: next.groupId, index: i, messages: parts[i] } satisfies Part);
        await this.put(base, { ...rest, v: 2, parts: parts.length } satisfies Head);
        // Parts past the new count (the messages moved up into fewer parts) are no longer read: they go.
        for (const key of [...this.versions.keys()]) {
          const match = key.startsWith(`${base}:`) ? Number(key.slice(base.length + 1)) : NaN;
          if (Number.isInteger(match) && match >= parts.length) {
            await chatApi.vaultDelete(key).catch(() => undefined);
            this.versions.delete(key);
            this.written.delete(key);
          }
        }
        return next;
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code !== "VAULT_VERSION_CONFLICT") throw error;
        const current = await this.readOne(base, parts.length).catch(() => null);
        if (current) {
          const theirs = this.assemble(current.head ?? { ...rest, v: 2, parts: 0 }, current.parts);
          if (theirs) next = mergeConversation(theirs, next);
        }
      }
    }
    throw new Error("VAULT_BUSY");
  }
}
