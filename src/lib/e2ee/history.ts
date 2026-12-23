import { chatApi, type VaultItem } from "./api";
import { fromBase64, sha256, toHex, utf8 } from "./bytes";
import { openJson, sealJson, vaultKey } from "./keys";

/**
 * Conversations and their messages, as this account's devices read them: kept in the history vault on the Pod,
 * one item per conversation, sealed with the history key that comes from the recovery key, so every device and
 * approved app shows the same history, including messages from before it joined. The Pod only holds bytes.
 *
 * A conversation keeps every message, and saved messages are never rewritten (append-only). Its copy is:
 *
 *  - pieces (`h:<id>:p<time>-<random>`): each new message, or the batch that came since the last save, sealed as a
 *    new item that is only ever created, never changed;
 *  - a head (`h:<id>`): what the conversation is apart from its messages (members, read up to, accepted, left),
 *    which is small and is changed in place when one of those changes.
 *
 * Now and then many small pieces are merged into bigger ones: the bigger pieces are made first and the small ones
 * deleted only after, and a message read from two pieces is one message, so a merge or a save that stops partway
 * never loses or repeats one. Two devices saving at once make different pieces, so they never collide. A copy from
 * before pieces (its messages in the head) is read as it is; its messages become pieces on its next change.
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
/** Pieces under half the limit are small; once a conversation has this many, they are merged into bigger ones. */
const MERGE_AT = 24;

function trim(c: ChatConversation): ChatConversation {
  if (!c.messages.some(m => m.text.length > MAX_TEXT)) return c;
  return { ...c, messages: c.messages.map(m => (m.text.length > MAX_TEXT ? { ...m, text: m.text.slice(0, MAX_TEXT) } : m)) };
}

type Head = Omit<ChatConversation, "messages"> & { v: 3 };
type Piece = { groupId: string; messages: ChatMessage[] };
/** A head from before pieces, which held the messages itself. */
type OldHead = ChatConversation & { v?: undefined };

/** Messages in batches that each fit one item, oldest first. */
export function splitMessages(groupId: string, messages: ChatMessage[]): ChatMessage[][] {
  const batches: ChatMessage[][] = [];
  let current: ChatMessage[] = [];
  const empty = bytesOf({ groupId, messages: [] });
  let size = empty;
  for (const m of messages) {
    const add = bytesOf(m) + 1;
    if (current.length > 0 && size + add > MAX_JSON_BYTES) {
      batches.push(current);
      current = [];
      size = empty;
    }
    current.push(m);
    size += add;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

/** A message read from two pieces (one left by a merge that stopped partway) is one message, in order. */
function dedupe(c: ChatConversation): ChatConversation {
  return mergeConversation({ ...c, messages: [] }, c);
}

const baseOf = (itemKey: string) => itemKey.split(":").slice(0, 2).join(":");
const isPiece = (itemKey: string) => itemKey.split(":").length === 3 && itemKey.split(":")[2].startsWith("p");

/** A new piece's key: when, and a random part, so two devices' pieces never share one. */
function pieceKey(base: string): string {
  const random = toHex(crypto.getRandomValues(new Uint8Array(6)));
  return `${base}:p${Date.now().toString(36)}-${random}`;
}

/** What this device knows a conversation's pieces hold. */
type Known = { pieces: Map<string, { ids: string[]; bytes: number }>; stored: Set<string> };

export class HistoryVault {
  private key: CryptoKey | null = null;
  private keyId = "";
  /** The head's version, by item key. */
  private versions = new Map<string, number>();
  private known = new Map<string, Known>();

  async init(recoveryKey: Uint8Array, keyId: string) {
    this.key = await vaultKey(recoveryKey, "history");
    this.keyId = keyId;
  }

  get ready() {
    return !!this.key;
  }

  private knownOf(base: string): Known {
    let k = this.known.get(base);
    if (!k) this.known.set(base, (k = { pieces: new Map(), stored: new Set() }));
    return k;
  }

  private notePiece(base: string, itemKey: string, piece: Piece) {
    const k = this.knownOf(base);
    k.pieces.set(itemKey, { ids: piece.messages.map(m => m.id), bytes: bytesOf(piece) });
    for (const m of piece.messages) k.stored.add(m.id);
  }

  private async openItem<T>(item: VaultItem): Promise<T | null> {
    if (!this.key || item.keyId !== this.keyId) return null;
    try {
      return await openJson<T>(this.key, fromBase64(item.ciphertext), aad(item.itemKey, item.keyId));
    } catch {
      return null;
    }
  }

  /** One conversation from its head and pieces. */
  private assemble(head: Head | OldHead, pieces: Piece[]): ChatConversation | null {
    if (typeof head.groupId !== "string") return null;
    const fromPieces = pieces.filter(p => p.groupId === head.groupId).flatMap(p => (Array.isArray(p.messages) ? p.messages : []));
    if (head.v !== 3) {
      // From before pieces: the messages are in the head (and are written as pieces on the next change).
      const old = head as OldHead;
      return dedupe({ ...old, messages: [...(Array.isArray(old.messages) ? old.messages : []), ...fromPieces] });
    }
    const { v: _v, ...rest } = head;
    void _v;
    return dedupe({ ...rest, messages: fromPieces });
  }

  /** Every conversation in the vault. */
  async readAll(): Promise<ChatConversation[]> {
    const heads = new Map<string, Head | OldHead>();
    const pieces = new Map<string, Piece[]>();
    let cursor: string | null = null;
    for (let page = 0; page < 2000; page++) {
      const result = await chatApi.vaultList("history", cursor, true);
      for (const raw of result.items) {
        const item = raw as VaultItem;
        if (!item.ciphertext) continue;
        const base = baseOf(item.itemKey);
        if (base === item.itemKey) {
          const head = await this.openItem<Head | OldHead>(item);
          if (head) {
            heads.set(base, head);
            this.versions.set(base, item.version);
          }
        } else if (isPiece(item.itemKey)) {
          const piece = await this.openItem<Piece>(item);
          if (piece) {
            pieces.set(base, [...(pieces.get(base) ?? []), piece]);
            this.notePiece(base, item.itemKey, piece);
          }
        }
      }
      cursor = result.next;
      if (!cursor) break;
    }
    const out: ChatConversation[] = [];
    for (const [base, head] of heads) {
      const c = this.assemble(head, pieces.get(base) ?? []);
      if (c) out.push(c);
    }
    return out;
  }

  /** Creates a new piece (never an existing one); returns its key. */
  private async addPiece(base: string, groupId: string, messages: ChatMessage[]): Promise<string> {
    const itemKey = pieceKey(base);
    const piece: Piece = { groupId, messages };
    const ciphertext = await sealJson(this.key!, piece, aad(itemKey, this.keyId));
    await chatApi.vaultPut({ itemKey, kind: "history", ciphertext, keyId: this.keyId, ifVersion: 0 });
    this.notePiece(base, itemKey, piece);
    return itemKey;
  }

  /** The head as the vault holds it now, or null when there is none. */
  private async readHead(base: string): Promise<Head | OldHead | null> {
    try {
      const item = await chatApi.vaultGet(base);
      const head = await this.openItem<Head | OldHead>(item);
      this.versions.set(base, item.version);
      return head;
    } catch (error) {
      if ((error as { code?: string }).code === "NOT_FOUND" || (error as { status?: number }).status === 404) {
        this.versions.delete(base);
        return null;
      }
      throw error;
    }
  }

  /** Merges many small pieces into bigger ones: the new ones are made before the old ones are deleted. */
  private async mergeSmallPieces(base: string, c: ChatConversation) {
    const k = this.knownOf(base);
    const small = [...k.pieces].filter(([, p]) => p.bytes < MAX_JSON_BYTES / 2);
    if (small.length < MERGE_AT) return;
    const ids = new Set(small.flatMap(([, p]) => p.ids));
    const byId = new Map(c.messages.map(m => [m.id, m]));
    // Every message of the small pieces must be at hand, or the merge waits for a full read.
    if ([...ids].some(id => !byId.has(id))) return;
    const messages = c.messages.filter(m => ids.has(m.id));
    for (const batch of splitMessages(c.groupId, messages)) await this.addPiece(base, c.groupId, batch);
    for (const [itemKey] of small) {
      // A piece whose delete doesn't go through stays: its messages are read once either way.
      try {
        await chatApi.vaultDelete(itemKey);
        k.pieces.delete(itemKey);
      } catch {
        /* tried again at the next merge */
      }
    }
  }

  /** Stores one conversation: its new messages as a new piece, then its head, merged with any other device's. */
  async write(conversation: ChatConversation): Promise<ChatConversation> {
    if (!this.key) return conversation;
    const base = await historyItemKey(conversation.groupId);
    let next = trim(conversation);
    const k = this.knownOf(base);
    // Messages no piece holds yet: new ones, and those of a copy from before pieces.
    const fresh = next.messages.filter(m => !k.stored.has(m.id));
    for (const batch of splitMessages(next.groupId, fresh)) await this.addPiece(base, next.groupId, batch);
    // Then the head, which only now drops the messages of a copy from before pieces.
    for (let attempt = 0; attempt < 3; attempt++) {
      const { messages: _messages, ...rest } = next;
      void _messages;
      const head: Head = { ...rest, v: 3 };
      try {
        const ciphertext = await sealJson(this.key, head, aad(base, this.keyId));
        const saved = await chatApi.vaultPut({ itemKey: base, kind: "history", ciphertext, keyId: this.keyId, ifVersion: this.versions.get(base) ?? 0 });
        this.versions.set(base, saved.version);
        await this.mergeSmallPieces(base, next).catch(() => undefined);
        return next;
      } catch (error) {
        if ((error as { code?: string }).code !== "VAULT_VERSION_CONFLICT") throw error;
        // Another device changed the head: its read state, members and so on are merged in. Messages are untouched.
        const theirs = await this.readHead(base).catch(() => null);
        if (theirs) {
          const merged = this.assemble(theirs, []);
          if (merged) next = mergeConversation(merged, next);
        }
      }
    }
    throw new Error("VAULT_BUSY");
  }
}
