import type { MlsClient as WasmClient } from "./wasm/paper_mls";

/**
 * Loads Paper's MLS client (OpenMLS compiled to WebAssembly, crypto/paper-mls) the first time Chat needs it, so
 * the 0.5 MB download only happens for people who use encrypted Chat.
 */

type MlsModule = typeof import("./wasm/paper_mls");
let loading: Promise<MlsModule> | null = null;

export function loadMls(): Promise<MlsModule> {
  if (!loading) {
    loading = (async () => {
      const [mod, wasm] = await Promise.all([import("./wasm/paper_mls"), import("./wasm/paper_mls_bg.wasm?url")]);
      await mod.default({ module_or_path: wasm.default });
      return mod;
    })().catch(error => {
      loading = null;
      throw error;
    });
  }
  return loading;
}

export type MlsClient = WasmClient;

/** Suites in Paper's order of preference (RFC 9420's mandatory suite first). */
export const SUITES = ["MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519", "MLS_128_DHKEMP256_AES128GCM_SHA256_P256"] as const;
export type Suite = (typeof SUITES)[number];

export type Processed =
  | { kind: "application"; groupId: string; sender: string | null; senderLeaf: number | null; plaintext: string; epoch: number }
  | { kind: "proposal"; groupId: string; sender: string | null; senderLeaf: number | null }
  | {
      kind: "commit";
      groupId: string;
      sender: string | null;
      senderLeaf: number | null;
      added: Array<string | null>;
      removed: number[];
      selfRemoved: boolean;
      epoch: number;
    }
  | { kind: "joined"; groupId: string; sender: string | null; usedKeyPackage: string | null; ciphersuite: Suite; epoch: number };

export type Member = { leaf: number; identity: string | null; signatureKey: string; self: boolean };

export const parse = <T,>(json: string) => JSON.parse(json) as T;
