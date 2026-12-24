import { chatApi, type MlsActivity } from "./api";
import { fromBase64, fromUtf8, sha256, toHex, utf8, wipe } from "./bytes";
import { makeDeviceKey, makeRecoveryKey, open, recoveryKeyId, seal, vaultKey } from "./keys";
import { loadMls, parse, SUITES, type Member, type MlsClient, type Processed, type Suite } from "./mls";
import { recoveryMethods } from "./recovery";
import { readDevice, remember, writeDevice, type DeviceRecord } from "./store";

/**
 * Encrypted Chat on this device, for one account: "MLS in ActivityPub" with the account's Pod as the delivery
 * service, through Memory's relay. One instance per signed-in account (see `chatFor`).
 *
 * The client keeps a pool of KeyPackages in the account's `keyPackages` collection, reads the account's
 * `messages` collection oldest-first from where it last stopped, takes in Welcomes, commits and messages, and
 * starts and sends to conversations. Its MLS state is sealed by the device key after every change.
 */

/** How often a ready device checks its published KeyPackages. */
const POOL_CHECK_EVERY_MS = 10 * 60_000;
const AS_PUBLIC = "https://www.w3.org/ns/activitystreams#Public";
const MLS_MEDIA = { mediaType: "message/mls", encoding: "base64" } as const;
const GENERATOR = { type: "Application", name: "Paper" };
/** How many unused KeyPackages this client keeps per suite, plus one last-resort package each. */
const POOL: Record<Suite, number> = {
  MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519: 5,
  MLS_128_DHKEMP256_AES128GCM_SHA256_P256: 2,
};
const MAX_SYNC_PAGES = 10;
const MAX_RETRIES = 5;
/** The vault item that names the account's recovery key (its id, sealed by it), made by the first device. */
export const RECOVERY_MARKER = "recovery:key";

export type ChatState =
  | { state: "signed-out" }
  | { state: "new" }
  | { state: "locked"; methods: { passkeys: number; phrase: boolean } }
  | { state: "ready"; keyId: string }
  | { state: "error"; code: string };

export type ChatEvent =
  | { type: "message"; groupId: string; conversation?: string; sender: string | null; activity: unknown; at?: string; id: string }
  | { type: "joined"; groupId: string; conversation?: string; inviter: string | null }
  | { type: "members"; groupId: string; added: Array<string | null>; removed: number[] }
  | { type: "removed"; groupId: string };

type GroupInfo = { conversation?: string; startedBy?: string };

const STATE_AAD = (actor: string) => `mls-state\n${actor}`;
const RK_AAD = (actor: string) => `recovery-key\n${actor}`;

export class ChatClient {
  readonly actor: string;
  private record: DeviceRecord | null = null;
  private mls: MlsClient | null = null;
  private keyId: string | null = null;
  private groups = new Map<string, GroupInfo>();
  /** When this device last made sure its KeyPackages are published (0: not yet in this session). */
  private poolCheckedAt = 0;
  private retries = new Map<string, number>();
  /** Groups with a member's leave proposal waiting: group id -> the leaving leaves. */
  private proposals = new Map<string, Set<number>>();
  private listeners = new Set<(event: ChatEvent) => void>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(actor: string) {
    this.actor = actor;
  }

  /** Runs one change at a time, so two syncs or a sync and a send never race over the MLS state. */
  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.catch(() => undefined).then(task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  on(listener: (event: ChatEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: ChatEvent) {
    for (const l of this.listeners) l(event);
  }

  /** Where this device stands: ready, the account's first device ("new"), or locked until recovery. */
  status(): Promise<ChatState> {
    return this.exclusive(async () => {
      const record = await this.loadRecord();
      if (record.recoverySealed) {
        await this.openClient(record);
        // A device whose first publish failed (or whose packages were used up) publishes again, at most every
        // ten minutes, so others can always start an encrypted chat with this account.
        if (Date.now() - this.poolCheckedAt > POOL_CHECK_EVERY_MS) await this.tryFillKeyPackagePool();
        return { state: "ready", keyId: this.keyId! };
      }
      const methods = await recoveryMethods();
      if (methods.keyIds.length === 0) return { state: "new" };
      return { state: "locked", methods: { passkeys: methods.passkeys, phrase: methods.phrase } };
    });
  }

  /** The account's first device: makes the recovery key and this client. Returns the key for setting up recovery. */
  setUp(): Promise<Uint8Array> {
    return this.exclusive(async () => {
      // This device already holds the account's key (an earlier set-up got that far, then stopped): carry on from
      // there rather than say another device turned Chat on.
      const record = await this.loadRecord();
      if (record.recoverySealed) {
        await this.openClient(record);
        await this.tryFillKeyPackagePool();
        return open(record.deviceKey, fromBase64(record.recoverySealed), RK_AAD(this.actor));
      }
      const methods = await recoveryMethods();
      if (methods.keyIds.length > 0) throw new Error("ALREADY_SET_UP");
      const recoveryKey = makeRecoveryKey();
      // Claims the account's first key on the Pod (ifVersion 0: only if no device did already), so two devices
      // setting up at once can't each make their own.
      const keyId = await recoveryKeyId(recoveryKey);
      const marker = await seal(await vaultKey(recoveryKey, "settings"), utf8(keyId), `recovery\n${RECOVERY_MARKER}\n${keyId}`);
      try {
        await chatApi.vaultPut({ itemKey: RECOVERY_MARKER, kind: "recovery", ciphertext: marker, keyId, ifVersion: 0 });
      } catch (error) {
        wipe(recoveryKey);
        if ((error as { code?: string }).code === "VAULT_VERSION_CONFLICT") throw new Error("ALREADY_SET_UP", { cause: error });
        throw error;
      }
      await this.adoptRecoveryKey(recoveryKey);
      return recoveryKey;
    });
  }

  /** A device that recovered the key (passkey, phrase or another device) joins as a new client. */
  unlock(recoveryKey: Uint8Array): Promise<void> {
    return this.exclusive(async () => {
      const methods = await recoveryMethods();
      const keyId = await recoveryKeyId(recoveryKey);
      if (methods.keyIds.length > 0 && !methods.keyIds.includes(keyId)) throw new Error("WRONG_RECOVERY_KEY");
      await this.adoptRecoveryKey(recoveryKey);
    });
  }

  /** The recovery key, for adding a passkey or a new phrase on a ready device. Wipe it after use. */
  recoveryKey(): Promise<Uint8Array> {
    return this.exclusive(async () => {
      const record = await this.loadRecord();
      if (!record.recoverySealed) throw new Error("LOCKED");
      return open(record.deviceKey, fromBase64(record.recoverySealed), RK_AAD(this.actor));
    });
  }

  private async adoptRecoveryKey(recoveryKey: Uint8Array) {
    const record = await this.loadRecord();
    record.recoverySealed = await seal(record.deviceKey, recoveryKey, RK_AAD(this.actor));
    this.keyId = await recoveryKeyId(recoveryKey);
    await writeDevice(record);
    await this.openClient(record);
    // The device is ready once it holds the key. Publishing its KeyPackages can fail (the Pod busy, offline), and
    // is tried again from status(), so it doesn't undo the set-up.
    await this.tryFillKeyPackagePool();
  }

  private async tryFillKeyPackagePool() {
    this.poolCheckedAt = Date.now();
    try {
      await this.fillKeyPackagePool();
    } catch (error) {
      // Tried again a minute from now, not on every status() in between.
      this.poolCheckedAt = Date.now() - POOL_CHECK_EVERY_MS + 60_000;
      console.warn("[chat] Publishing this device's KeyPackages failed; it is tried again later", error);
    }
  }

  private async loadRecord(): Promise<DeviceRecord> {
    if (this.record) return this.record;
    const existing = await readDevice(this.actor);
    if (existing) return (this.record = existing);
    const fresh: DeviceRecord = {
      actor: this.actor,
      deviceKey: await makeDeviceKey(),
      keyPackages: {},
      sent: [],
      processed: [],
      updatedAt: Date.now(),
    };
    await writeDevice(fresh);
    return (this.record = fresh);
  }

  private async openClient(record: DeviceRecord) {
    if (this.mls) return;
    const mod = await loadMls();
    if (!this.keyId && record.recoverySealed) {
      const rk = await open(record.deviceKey, fromBase64(record.recoverySealed), RK_AAD(this.actor));
      this.keyId = await recoveryKeyId(rk);
      wipe(rk);
    }
    if (record.mlsSealed) {
      const state = await open(record.deviceKey, fromBase64(record.mlsSealed), STATE_AAD(this.actor));
      this.mls = mod.MlsClient.restore(fromUtf8(state));
      wipe(state);
      this.groups = new Map(Object.entries(record.groups ?? {}));
    } else {
      this.mls = mod.MlsClient.create(this.actor);
      await this.persist();
    }
  }

  private async persist() {
    const record = await this.loadRecord();
    if (!this.mls) return;
    record.mlsSealed = await seal(record.deviceKey, utf8(this.mls.snapshot()), STATE_AAD(this.actor));
    record.groups = Object.fromEntries(this.groups);
    await writeDevice(record);
  }

  private client(): MlsClient {
    if (!this.mls) throw new Error("LOCKED");
    return this.mls;
  }

  /** Tops the pool up to its size, counting this client's packages still listed in the account's collection. */
  private async fillKeyPackagePool() {
    const record = await this.loadRecord();
    const client = this.client();
    const listed = await this.listedKeyPackages();
    // Forget packages that are no longer listed (used by someone, or removed), once they are a day old.
    for (const [hash, kp] of Object.entries(record.keyPackages)) {
      if (!listed.has(hash) && Date.now() - kp.at > 86_400_000) delete record.keyPackages[hash];
    }
    for (const suite of SUITES) {
      const live = Object.entries(record.keyPackages).filter(([hash, kp]) => kp.suite === suite && listed.has(hash));
      const normal = live.filter(([, kp]) => !kp.lastResort).length;
      const hasLastResort = live.some(([, kp]) => kp.lastResort);
      const wanted: boolean[] = [...Array<boolean>(Math.max(0, POOL[suite] - normal)).fill(false), ...(hasLastResort ? [] : [true])];
      for (const isLastResort of wanted) {
        const made = parse<{ content: string; ciphersuite: string; ref: string; lastResort: boolean }>(
          client.keyPackage(suite, isLastResort),
        );
        await this.persist();
        await chatApi.send({
          type: "Create",
          to: [AS_PUBLIC],
          object: {
            type: ["Object", "KeyPackage"],
            ...MLS_MEDIA,
            content: made.content,
            ciphersuite: made.ciphersuite,
            attributedTo: this.actor,
            generator: GENERATOR,
          },
        });
        record.keyPackages[toHex(await sha256(utf8(made.content)))] = {
          suite,
          lastResort: isLastResort,
          ref: made.ref,
          at: Date.now(),
        };
        await writeDevice(record);
      }
    }
    // The KeyPackage objects' own URIs (what a Delete names), now that the Pod has stored them.
    for (const [hash, uri] of await this.listedKeyPackages()) {
      if (record.keyPackages[hash]) record.keyPackages[hash].uri = uri;
    }
    await writeDevice(record);
  }

  /** The account's listed KeyPackages: hash of content -> the object's URI. */
  private async listedKeyPackages(): Promise<Map<string, string>> {
    const listed = new Map<string, string>();
    let cursor: string | null = null;
    for (let page = 0; page < 5; page++) {
      const result = await chatApi.ownKeyPackages(cursor, 50);
      for (const kp of result.items) if (kp.id) listed.set(toHex(await sha256(utf8(kp.content))), kp.id);
      cursor = result.next;
      if (!cursor) break;
    }
    return listed;
  }

  /** Takes in everything new in the account's messages collection, oldest first. */
  sync(): Promise<number> {
    return this.exclusive(async () => {
      const record = await this.loadRecord();
      if (!record.recoverySealed) return 0;
      await this.openClient(record);
      const seen = new Set(record.processed);
      const sent = new Set(record.sent);
      const fresh: MlsActivity[] = [];
      let cursor: string | null = null;
      // Newest first: read back until a whole page holds nothing new. (Not just to the first id already taken in,
      // since an older message can still be waiting to be retried behind a newer one.)
      for (let page = 0; page < MAX_SYNC_PAGES; page++) {
        const result = await chatApi.messages(cursor, 50);
        let unseen = 0;
        for (const activity of result.items) {
          if (!activity?.id || seen.has(activity.id)) continue;
          unseen++;
          fresh.push(activity);
        }
        cursor = result.next;
        if (!cursor || unseen === 0) break;
      }
      fresh.reverse();
      // Welcomes first, so messages for a group just joined can be read in the same pass.
      fresh.sort((a, b) => Number(isType(b.object, "Welcome")) - Number(isType(a.object, "Welcome")));
      const done: string[] = [];
      let joinedAny = false;
      for (const activity of fresh) {
        if (sent.has(activity.id)) {
          done.push(activity.id);
          continue;
        }
        const outcome = await this.take(activity);
        if (outcome === "retry") {
          const n = (this.retries.get(activity.id) ?? 0) + 1;
          this.retries.set(activity.id, n);
          if (n < MAX_RETRIES) continue;
        }
        if (outcome === "joined") joinedAny = true;
        done.push(activity.id);
      }
      record.processed = remember(record.processed, done);
      await this.persist();
      await this.commitProposals();
      if (joinedAny) await this.fillKeyPackagePool();
      return done.length;
    });
  }

  private async take(activity: MlsActivity): Promise<"ok" | "joined" | "retry" | "skip"> {
    const object = activity.object;
    if (!object?.content || object.mediaType !== "message/mls") return "skip";
    let result: Processed;
    try {
      // The activity's actor is who delivered it (the Pod checked its signature); the MLS sender must match.
      result = parse<Processed>(this.client().process(object.content, activity.actor));
    } catch (error) {
      const message = String((error as Error)?.message ?? error);
      // A message for a group whose Welcome hasn't come, or from a later epoch: try again on the next sync.
      if (/unknown_group|epoch|WrongEpoch|future/i.test(message)) return "retry";
      return "skip";
    }
    switch (result.kind) {
      case "joined": {
        this.groups.set(result.groupId, { conversation: object.conversation, startedBy: activity.actor });
        await this.forgetUsedKeyPackage(result.usedKeyPackage);
        this.emit({ type: "joined", groupId: result.groupId, conversation: object.conversation, inviter: result.sender });
        return "joined";
      }
      case "application": {
        let content: unknown;
        try {
          content = JSON.parse(fromUtf8(fromBase64(result.plaintext)));
        } catch {
          return "skip";
        }
        this.emit({
          type: "message",
          groupId: result.groupId,
          conversation: this.groups.get(result.groupId)?.conversation ?? object.conversation,
          sender: result.sender,
          activity: content,
          at: activity.published,
          id: activity.id,
        });
        return "ok";
      }
      case "commit":
        if (result.selfRemoved) {
          this.emit({ type: "removed", groupId: result.groupId });
          try {
            this.client().forgetGroup(result.groupId);
          } catch {
            /* already gone */
          }
          this.groups.delete(result.groupId);
        } else {
          this.emit({ type: "members", groupId: result.groupId, added: result.added, removed: result.removed });
        }
        return "ok";
      case "proposal": {
        const leaving = this.proposals.get(result.groupId) ?? new Set<number>();
        if (result.senderLeaf !== null) leaving.add(result.senderLeaf);
        this.proposals.set(result.groupId, leaving);
        return "ok";
      }
      default:
        return "ok";
    }
  }

  /** Commits members' leave proposals; the staying client with the lowest leaf does it, so only one commits. */
  private async commitProposals() {
    const client = this.client();
    for (const [groupId, leaving] of this.proposals) {
      this.proposals.delete(groupId);
      let members: Member[];
      try {
        members = this.members(groupId);
      } catch {
        continue;
      }
      const staying = members.filter(m => !leaving.has(m.leaf));
      const me = staying.find(m => m.self);
      if (!me || Math.min(...staying.map(m => m.leaf)) !== me.leaf) continue;
      const result = parse<{ commit: string } | null>(client.commitPending(groupId));
      if (!result) continue;
      const to = [...new Set(members.map(m => m.identity).filter((id): id is string => !!id && id !== this.actor))];
      try {
        if (to.length) {
          const posted = await chatApi.send({
            type: "Create",
            to,
            object: { type: ["Object", "PrivateMessage"], ...MLS_MEDIA, content: result.commit, conversation: this.groups.get(groupId)?.conversation },
          });
          await this.markSent(posted.id);
        }
        client.mergePending(groupId);
        this.emit({ type: "members", groupId, added: [], removed: [...leaving] });
      } catch {
        client.clearPending(groupId);
      }
      await this.persist();
    }
  }

  private async forgetUsedKeyPackage(ref: string | null) {
    if (!ref) return;
    const record = await this.loadRecord();
    const entry = Object.entries(record.keyPackages).find(([, kp]) => kp.ref === ref);
    if (!entry) return;
    const [hash, kp] = entry;
    // A last-resort package stays published; a normal one is used up, so it leaves the account's collection.
    if (kp.lastResort) return;
    if (kp.uri) await chatApi.send({ type: "Delete", object: kp.uri }).catch(() => undefined);
    delete record.keyPackages[hash];
  }

  /**
   * Starts an encrypted conversation with `actors` (not including this account): reads each one's KeyPackages,
   * picks one suite they all have, adds every client of theirs and the account's own other clients, and sends the
   * Welcome. Actors without any usable KeyPackage are returned in `unreachable` and the group isn't made.
   */
  startConversation(actors: string[]): Promise<{ groupId: string; conversation: string } | { unreachable: string[] }> {
    return this.exclusive(async () => {
      const client = this.client();
      const others = [...new Set(actors.filter(a => a !== this.actor))];
      if (others.length === 0) throw new Error("NO_MEMBERS");
      const offers = new Map<string, Array<{ content: string; suite: string; signatureKey: string; lastResort: boolean }>>();
      for (const actor of [...others, this.actor]) {
        const raw = actor === this.actor ? (await chatApi.ownKeyPackages(null, 50)).items : (await chatApi.keyPackagesOf(actor)).items;
        const checked = [];
        for (const kp of raw) {
          try {
            const info = parse<{ identity: string; ciphersuite: string; signatureKey: string; lastResort: boolean }>(
              client.inspectKeyPackage(kp.content),
            );
            if (info.identity !== actor) continue;
            checked.push({ content: kp.content, suite: info.ciphersuite, signatureKey: info.signatureKey, lastResort: info.lastResort });
          } catch {
            /* not a valid package */
          }
        }
        offers.set(actor, checked);
      }
      const unreachable = others.filter(a => !(offers.get(a) ?? []).length);
      if (unreachable.length) return { unreachable };
      const suite = SUITES.find(s => others.every(a => offers.get(a)!.some(o => o.suite === s)));
      if (!suite) return { unreachable: others.filter(a => !offers.get(a)!.some(o => o.suite === SUITES[0])) };
      const group = parse<{ groupId: string }>(client.createGroup(suite));
      const own = parse<{ members: Member[] }>(client.members(group.groupId)).members.find(m => m.self)!;
      const picks: string[] = [];
      for (const [actor, list] of offers) {
        // One package per client (signing key), preferring one that isn't last-resort; never this client itself.
        const byClient = new Map<string, (typeof list)[number]>();
        for (const o of list.filter(o => o.suite === suite)) {
          if (actor === this.actor && o.signatureKey === own.signatureKey) continue;
          const current = byClient.get(o.signatureKey);
          if (!current || (current.lastResort && !o.lastResort)) byClient.set(o.signatureKey, o);
        }
        for (const o of byClient.values()) picks.push(o.content);
      }
      const { conversation } = await chatApi.startConversation(others);
      try {
        const added = parse<{ welcome: string }>(client.addMembers(group.groupId, picks));
        const posted = await chatApi.send({
          type: "Create",
          to: others,
          object: { type: "Welcome", ...MLS_MEDIA, content: added.welcome, conversation },
        });
        client.mergePending(group.groupId);
        await this.markSent(posted.id);
      } catch (error) {
        try {
          client.forgetGroup(group.groupId);
        } catch {
          /* nothing to forget */
        }
        throw error;
      }
      this.groups.set(group.groupId, { conversation, startedBy: this.actor });
      await this.persist();
      return { groupId: group.groupId, conversation };
    });
  }

  /** Encrypts one Activity Streams activity (the spec's application data) and sends it to the group. */
  send(groupId: string, activity: Record<string, unknown>): Promise<string | null> {
    return this.exclusive(async () => {
      const client = this.client();
      const members = parse<{ members: Member[] }>(client.members(groupId)).members;
      const to = [...new Set(members.map(m => m.identity).filter((id): id is string => !!id && id !== this.actor))];
      if (!to.length) throw new Error("NO_MEMBERS");
      const content = client.encrypt(groupId, utf8(JSON.stringify(activity)));
      await this.persist();
      const posted = await chatApi.send({
        type: "Create",
        to,
        object: { type: ["Object", "PrivateMessage"], ...MLS_MEDIA, content, conversation: this.groups.get(groupId)?.conversation },
      });
      await this.markSent(posted.id);
      return posted.id;
    });
  }

  /** The groups this client is in, with the conversation each belongs to. */
  groupList(): Array<{ groupId: string } & GroupInfo> {
    return [...this.groups.entries()].map(([groupId, info]) => ({ groupId, ...info }));
  }

  /**
   * Adds the account's other clients that aren't in a group yet (a new device or a newly approved app), so new
   * messages reach them too; their history comes from the vault. Only the account's client with the lowest leaf
   * in each group does it, so two of its devices never commit the same change at once.
   */
  addOwnClients(): Promise<number> {
    return this.exclusive(async () => {
      const client = this.client();
      const own = (await chatApi.ownKeyPackages(null, 50)).items;
      const offers: Array<{ content: string; suite: string; signatureKey: string; lastResort: boolean }> = [];
      for (const kp of own) {
        try {
          const info = parse<{ identity: string; ciphersuite: string; signatureKey: string; lastResort: boolean }>(client.inspectKeyPackage(kp.content));
          if (info.identity === this.actor) offers.push({ content: kp.content, suite: info.ciphersuite, signatureKey: info.signatureKey, lastResort: info.lastResort });
        } catch {
          /* not a valid package */
        }
      }
      let added = 0;
      for (const [groupId, info] of this.groups) {
        let members: Member[];
        try {
          members = this.members(groupId);
        } catch {
          continue;
        }
        const mine = members.filter(m => m.identity === this.actor);
        const me = mine.find(m => m.self);
        if (!me || Math.min(...mine.map(m => m.leaf)) !== me.leaf) continue;
        const present = new Set(members.map(m => m.signatureKey));
        const suite = parse<{ ciphersuite: string }>(client.members(groupId)).ciphersuite;
        const byClient = new Map<string, (typeof offers)[number]>();
        for (const o of offers) {
          if (o.suite !== suite || present.has(o.signatureKey)) continue;
          const current = byClient.get(o.signatureKey);
          if (!current || (current.lastResort && !o.lastResort)) byClient.set(o.signatureKey, o);
        }
        if (!byClient.size) continue;
        const others = [...new Set(members.map(m => m.identity).filter((id): id is string => !!id && id !== this.actor))];
        const result = parse<{ commit: string; welcome: string }>(client.addMembers(groupId, [...byClient.values()].map(o => o.content)));
        try {
          if (others.length) {
            const commit = await chatApi.send({
              type: "Create",
              to: others,
              object: { type: ["Object", "PrivateMessage"], ...MLS_MEDIA, content: result.commit, conversation: info.conversation },
            });
            await this.markSent(commit.id);
          }
          // The Welcome is for this account's own new client, which reads it from the account's messages collection.
          const welcome = await chatApi.send({
            type: "Create",
            to: [this.actor],
            object: { type: "Welcome", ...MLS_MEDIA, content: result.welcome, conversation: info.conversation },
          });
          await this.markSent(welcome.id);
          client.mergePending(groupId);
          added += byClient.size;
        } catch (error) {
          client.clearPending(groupId);
          throw error;
        }
        await this.persist();
      }
      return added;
    });
  }

  /** Forgets a group on this client only (another of the account's devices already left it). */
  forget(groupId: string): Promise<void> {
    return this.exclusive(async () => {
      if (!this.groups.has(groupId)) return;
      try {
        this.client().forgetGroup(groupId);
      } catch {
        /* already gone */
      }
      this.groups.delete(groupId);
      await this.persist();
    });
  }

  /** Leaves a group: a proposal the others commit, and this client forgets it. */
  leave(groupId: string): Promise<void> {
    return this.exclusive(async () => {
      const client = this.client();
      const others = [...new Set(this.members(groupId).map(m => m.identity).filter((id): id is string => !!id && id !== this.actor))];
      const proposal = parse<{ proposal: string }>(client.leave(groupId));
      if (others.length) {
        const posted = await chatApi.send({
          type: "Create",
          to: others,
          object: { type: ["Object", "PrivateMessage"], ...MLS_MEDIA, content: proposal.proposal, conversation: this.groups.get(groupId)?.conversation },
        });
        await this.markSent(posted.id);
      }
      try {
        client.forgetGroup(groupId);
      } catch {
        /* already gone */
      }
      this.groups.delete(groupId);
      await this.persist();
    });
  }

  members(groupId: string): Member[] {
    return parse<{ members: Member[] }>(this.client().members(groupId)).members;
  }

  /** A number both people can compare to know no one swapped keys: from every client's signing key in the group. */
  async safetyNumber(groupId: string): Promise<string> {
    const keys = this.members(groupId)
      .map(m => `${m.identity}\n${m.signatureKey}`)
      .sort()
      .join("\n");
    const digest = await sha256(utf8(`paper chat safety v1\n${keys}`));
    const digits = Array.from(digest.subarray(0, 15), b => String(b % 100).padStart(2, "0")).join("");
    return digits.match(/.{1,5}/g)!.join(" ");
  }

  private async markSent(id: string | null) {
    if (!id) return;
    const record = await this.loadRecord();
    record.sent = remember(record.sent, [id], 2000);
    await writeDevice(record);
  }
}

function isType(object: { type?: string | string[] } | undefined, type: string) {
  const types = Array.isArray(object?.type) ? object!.type : [object?.type];
  return types.includes(type) || types.includes(`mls:${type}`);
}

const clients = new Map<string, ChatClient>();

/** The one ChatClient for an account on this device. */
export function chatFor(actor: string): ChatClient {
  let client = clients.get(actor);
  if (!client) clients.set(actor, (client = new ChatClient(actor)));
  return client;
}


/**
 * The account's recovery key as this device holds it, or null before the device has it. This reads the device's
 * record only, without starting the MLS client, for things that need the key but not Chat (keyword filters).
 * Wipe it after use.
 */
export async function deviceRecoveryKey(actor: string): Promise<Uint8Array | null> {
  const record = await readDevice(actor);
  if (!record?.recoverySealed) return null;
  return open(record.deviceKey, fromBase64(record.recoverySealed), RK_AAD(actor));
}
