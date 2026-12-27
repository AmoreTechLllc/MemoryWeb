import { t } from "@lingui/core/macro";
import { entropyToMnemonic, mnemonicToEntropy, validateMnemonic } from "@scure/bip39";
import { wordlist as english } from "@scure/bip39/wordlists/english.js";
import { chatApi } from "./api";
import { fromBase64, randomBytes, sha256, toHex, utf8, wipe } from "./bytes";
import { open, recoveryKeyId, seal, wrappingKey } from "./keys";

/**
 * The ways back to the recovery key when a device doesn't have it, each a vault item of kind "recovery" on the Pod
 * that the Pod and its host can't open:
 *
 *  - one item per passkey, sealed with a key that only that passkey produces (the WebAuthn PRF extension). The
 *    passkey syncs through the platform's password manager, so signing in to Paper on a new device unlocks Chat;
 *  - one item for the 24-word recovery phrase (BIP-39 English, 256 random bits from the browser's secure random
 *    generator), which the person downloads and keeps. A new phrase replaces the old item.
 *
 * There is no PIN: a short secret could be guessed by whoever holds the sealed copy.
 */

const PRF_SALT_LABEL = "paper chat recovery prf salt v1";
const PHRASE_ITEM = "recovery:phrase";
const PASSKEY_ITEM_PREFIX = "recovery:passkey:";
const aadFor = (itemKey: string, keyId: string) => `recovery\n${itemKey}\n${keyId}`;

async function prfSalt(): Promise<Uint8Array> {
  return sha256(utf8(PRF_SALT_LABEL));
}

async function passkeyItemKey(credentialId: ArrayBuffer): Promise<string> {
  return `${PASSKEY_ITEM_PREFIX}${toHex((await sha256(new Uint8Array(credentialId))).subarray(0, 16))}`;
}

async function sealRecoveryKey(recoveryKey: Uint8Array, secret: Uint8Array, source: "passkey" | "phrase", itemKey: string) {
  const keyId = await recoveryKeyId(recoveryKey);
  const ciphertext = await seal(await wrappingKey(secret, source), recoveryKey, aadFor(itemKey, keyId));
  return { itemKey, kind: "recovery" as const, ciphertext, keyId };
}

async function openRecoveryKey(itemKey: string, secret: Uint8Array, source: "passkey" | "phrase"): Promise<Uint8Array> {
  const item = await chatApi.vaultGet(itemKey);
  return open(await wrappingKey(secret, source), fromBase64(item.ciphertext), aadFor(itemKey, item.keyId));
}

/** Whether this browser can be asked for a passkey at all (PRF support is only known once one is used). */
export function passkeysAvailable(): boolean {
  return typeof window !== "undefined" && !!window.PublicKeyCredential && !!navigator.credentials;
}

type PrfResults = { prf?: { enabled?: boolean; results?: { first?: ArrayBuffer } } };

function prfOutput(credential: PublicKeyCredential): Uint8Array | null {
  const ext = credential.getClientExtensionResults() as PrfResults;
  const first = ext.prf?.results?.first;
  return first ? new Uint8Array(first) : null;
}

async function prfFromExisting(salt: Uint8Array, credentialId?: ArrayBuffer): Promise<{ id: ArrayBuffer; output: Uint8Array } | null> {
  const credential = (await navigator.credentials.get({
    publicKey: {
      challenge: randomBytes(32) as BufferSource,
      rpId: location.hostname,
      userVerification: "required",
      allowCredentials: credentialId ? [{ type: "public-key", id: credentialId }] : [],
      extensions: { prf: { eval: { first: salt as BufferSource } } } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null;
  if (!credential) return null;
  const output = prfOutput(credential);
  return output ? { id: credential.rawId, output } : null;
}

export type PasskeyResult = { ok: true } | { ok: false; reason: "cancelled" | "no_prf" | "unavailable" };

/**
 * Makes a passkey for Chat recovery on this site and seals the recovery key with it. When the password manager
 * doesn't support PRF, says so (the phrase and device approval remain).
 */
export async function addRecoveryPasskey(recoveryKey: Uint8Array, account: { actor: string; handle: string }): Promise<PasskeyResult> {
  if (!passkeysAvailable()) return { ok: false, reason: "unavailable" };
  const salt = await prfSalt();
  let created: PublicKeyCredential | null;
  try {
    created = (await navigator.credentials.create({
      publicKey: {
        challenge: randomBytes(32) as BufferSource,
        rp: { id: location.hostname, name: "Paper" },
        user: { id: (await sha256(utf8(account.actor))) as BufferSource, name: account.handle, displayName: t`${account.handle} (Chat)` },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 },
        ],
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        extensions: { prf: { eval: { first: salt as BufferSource } } } as AuthenticationExtensionsClientInputs,
      },
    })) as PublicKeyCredential | null;
  } catch {
    return { ok: false, reason: "cancelled" };
  }
  if (!created) return { ok: false, reason: "cancelled" };
  const ext = created.getClientExtensionResults() as PrfResults;
  if (ext.prf?.enabled === false) return { ok: false, reason: "no_prf" };
  // Some managers return the PRF output at creation, others only when the passkey is used.
  let output = prfOutput(created);
  if (!output) {
    try {
      output = (await prfFromExisting(salt, created.rawId))?.output ?? null;
    } catch {
      return { ok: false, reason: "cancelled" };
    }
  }
  if (!output) return { ok: false, reason: "no_prf" };
  try {
    await chatApi.vaultPut({ ...(await sealRecoveryKey(recoveryKey, output, "passkey", await passkeyItemKey(created.rawId))) });
  } finally {
    wipe(output);
  }
  return { ok: true };
}

/** Asks for any of the account's Chat passkeys and opens the recovery key with it. */
export async function recoverWithPasskey(): Promise<Uint8Array | null> {
  if (!passkeysAvailable()) return null;
  const got = await prfFromExisting(await prfSalt()).catch(() => null);
  if (!got) return null;
  try {
    return await openRecoveryKey(await passkeyItemKey(got.id), got.output, "passkey");
  } finally {
    wipe(got.output);
  }
}

/** A new 24-word phrase, sealing the recovery key on the Pod; it replaces any earlier phrase. */
export async function makeRecoveryPhrase(recoveryKey: Uint8Array): Promise<string> {
  const entropy = randomBytes(32);
  try {
    const phrase = entropyToMnemonic(entropy, english);
    await chatApi.vaultPut(await sealRecoveryKey(recoveryKey, entropy, "phrase", PHRASE_ITEM));
    return phrase;
  } finally {
    wipe(entropy);
  }
}

export function normalizePhrase(input: string): string {
  return input.toLowerCase().normalize("NFKD").replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean).join(" ");
}

export function isValidPhrase(input: string): boolean {
  const phrase = normalizePhrase(input);
  return phrase.split(" ").length === 24 && validateMnemonic(phrase, english);
}

export async function recoverWithPhrase(input: string): Promise<Uint8Array> {
  const phrase = normalizePhrase(input);
  if (!isValidPhrase(phrase)) throw new Error("INVALID_PHRASE");
  const entropy = mnemonicToEntropy(phrase, english);
  try {
    return await openRecoveryKey(PHRASE_ITEM, entropy, "phrase");
  } finally {
    wipe(entropy);
  }
}

/** The phrase as a small text file for the person to keep. */
export function phraseFile(phrase: string, handle: string): Blob {
  const words = phrase.split(" ");
  const lines = words.map((w, i) => `${String(i + 1).padStart(2, " ")}. ${w}`);
  const text = [
    t`Paper Chat recovery phrase`,
    t`Account: ${handle}`,
    t`Made: ${new Date().toISOString().slice(0, 10)}`,
    "",
    t`Use these 24 words only if your passkeys and your other devices can't unlock your chats.`,
    t`Anyone with them can read your chat history. Keep them somewhere safe and private.`,
    "",
    ...lines,
    "",
  ].join("\n");
  return new Blob([text], { type: "text/plain;charset=utf-8" });
}

/** What ways back exist for this account, from the vault's list (no secrets read). */
export async function recoveryMethods(): Promise<{ passkeys: number; phrase: boolean; keyIds: string[] }> {
  const page = await chatApi.vaultList("recovery");
  const items = page.items;
  return {
    passkeys: items.filter(i => i.itemKey.startsWith(PASSKEY_ITEM_PREFIX)).length,
    phrase: items.some(i => i.itemKey === PHRASE_ITEM),
    keyIds: [...new Set(items.map(i => i.keyId))],
  };
}
