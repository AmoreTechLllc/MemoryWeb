import { concatBytes, fromUtf8, randomBytes, sha256, toBase64, toHex, utf8 } from "./bytes";

/**
 * The keys behind encrypted Chat (see the "Encrypted Chat in Paper" design).
 *
 *  - The recovery key: 32 random bytes per account, made by the first device. It never leaves a device unlocked:
 *    on each device it is sealed by that device's key, and on the Pod it is sealed once per passkey (WebAuthn PRF)
 *    and once by the downloadable phrase.
 *  - Keys for the history vault, keyword filters and settings come from the recovery key with HKDF, one per use.
 *  - The device key: an AES-GCM key made in this browser as non-extractable, so its bytes can't be read by script;
 *    it seals the recovery key and the MLS client's state in IndexedDB.
 *
 * Every seal is AES-256-GCM with a fresh 96-bit nonce and an associated-data string that names what is sealed and
 * where, so a sealed value can't be moved to another item or kind.
 */

export const RECOVERY_KEY_BYTES = 32;
const SEAL_VERSION = 1;

export type VaultPurpose = "history" | "filters" | "settings";

export async function makeDeviceKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export function makeRecoveryKey(): Uint8Array {
  return randomBytes(RECOVERY_KEY_BYTES);
}

/** A short, public name for a recovery key: which key sealed an item, without revealing it. */
export async function recoveryKeyId(recoveryKey: Uint8Array): Promise<string> {
  const digest = await sha256(concatBytes(utf8("paper chat key id v1\n"), recoveryKey));
  return `rk1-${toHex(digest.subarray(0, 8))}`;
}

async function hkdfKey(secret: Uint8Array, info: string, usages: KeyUsage[]): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", secret as BufferSource, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: utf8(info) as BufferSource },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    usages,
  );
}

/** The key that seals one kind of vault item, from the recovery key. */
export function vaultKey(recoveryKey: Uint8Array, purpose: VaultPurpose): Promise<CryptoKey> {
  return hkdfKey(recoveryKey, `paper chat vault ${purpose} v1`, ["encrypt", "decrypt"]);
}

/** The key a passkey's PRF output or the recovery phrase gives, which seals the recovery key on the Pod. */
export function wrappingKey(secret: Uint8Array, source: "passkey" | "phrase"): Promise<CryptoKey> {
  return hkdfKey(secret, `paper chat recovery ${source} v1`, ["encrypt", "decrypt"]);
}

/** version(1) || nonce(12) || AES-GCM(ciphertext and tag), as base64. */
export async function seal(key: CryptoKey, plaintext: Uint8Array, aad: string): Promise<string> {
  const nonce = randomBytes(12);
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce as BufferSource, additionalData: utf8(aad) as BufferSource },
      key,
      plaintext as BufferSource,
    ),
  );
  return toBase64(concatBytes(new Uint8Array([SEAL_VERSION]), nonce, sealed));
}

export class OpenError extends Error {
  constructor() {
    super("This could not be opened with this key.");
    this.name = "OpenError";
  }
}

export async function open(key: CryptoKey, sealed: Uint8Array, aad: string): Promise<Uint8Array> {
  if (sealed.length < 1 + 12 + 16 || sealed[0] !== SEAL_VERSION) throw new OpenError();
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: sealed.subarray(1, 13) as BufferSource, additionalData: utf8(aad) as BufferSource },
        key,
        sealed.subarray(13) as BufferSource,
      ),
    );
  } catch {
    throw new OpenError();
  }
}

export async function sealJson(key: CryptoKey, value: unknown, aad: string): Promise<string> {
  return seal(key, utf8(JSON.stringify(value)), aad);
}

export async function openJson<T>(key: CryptoKey, sealed: Uint8Array, aad: string): Promise<T> {
  return JSON.parse(fromUtf8(await open(key, sealed, aad))) as T;
}
