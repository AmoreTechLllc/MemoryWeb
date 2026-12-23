/* tslint:disable */
/* eslint-disable */

/**
 * The JavaScript face of `Engine`. Structured results come back as JSON strings.
 */
export class MlsClient {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    addMembers(group_id: string, key_packages: string[]): string;
    clearPending(group_id: string): void;
    commitPending(group_id: string): string;
    createGroup(suite: string): string;
    static create(identity: string): MlsClient;
    encrypt(group_id: string, plaintext: Uint8Array | number[]): string;
    forgetGroup(group_id: string): void;
    forgetKeyPackage(reference: string): void;
    identity(): string;
    inspectKeyPackage(content: string): string;
    keyPackage(suite: string, last_resort: boolean): string;
    leave(group_id: string): string;
    members(group_id: string): string;
    mergePending(group_id: string): string;
    process(content: string, from: string): string;
    removeMembers(group_id: string, leaves: Uint32Array | number[]): string;
    static restore(snapshot: string): MlsClient;
    snapshot(): string;
}

export function supportedSuites(): string[];

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_mlsclient_free: (a: number, b: number) => void;
    readonly mlsclient_addMembers: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly mlsclient_clearPending: (a: number, b: number, c: number) => [number, number];
    readonly mlsclient_commitPending: (a: number, b: number, c: number) => [number, number, number, number];
    readonly mlsclient_create: (a: number, b: number) => [number, number, number];
    readonly mlsclient_createGroup: (a: number, b: number, c: number) => [number, number, number, number];
    readonly mlsclient_encrypt: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly mlsclient_forgetGroup: (a: number, b: number, c: number) => [number, number];
    readonly mlsclient_forgetKeyPackage: (a: number, b: number, c: number) => [number, number];
    readonly mlsclient_identity: (a: number) => [number, number];
    readonly mlsclient_inspectKeyPackage: (a: number, b: number, c: number) => [number, number, number, number];
    readonly mlsclient_keyPackage: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly mlsclient_leave: (a: number, b: number, c: number) => [number, number, number, number];
    readonly mlsclient_members: (a: number, b: number, c: number) => [number, number, number, number];
    readonly mlsclient_mergePending: (a: number, b: number, c: number) => [number, number, number, number];
    readonly mlsclient_process: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly mlsclient_removeMembers: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly mlsclient_restore: (a: number, b: number) => [number, number, number];
    readonly mlsclient_snapshot: (a: number) => [number, number, number, number];
    readonly supportedSuites: () => [number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_drop_slice: (a: number, b: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
