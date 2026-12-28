import { API_BASE_URL } from "./api/client";
import { readApiSession } from "./api/session";

/**
 * Asks a service that refuses web pages, with a key that nobody else may have. This page speaks TLS with the service
 * itself (curl and Mbed TLS in WebAssembly, from libcurl.js) and checks its certificate; Memory only passes the sealed
 * bytes on (its services/keyTunnel.ts), so it can't read or change what is sent or answered.
 *
 * libcurl.js is LGPL-3.0-or-later, used unchanged and as files of its own, loaded on first use.
 */

/** Said first, once connected: the session goes as a message, as a URL or a header would end up in logs. */
const OPEN = "ok";

/** One TCP connection through Memory, with the face of a WebSocket that is open once the service is reached. */
export class TunnelSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;
  binaryType: BinaryType = "arraybuffer";
  readyState: number = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: ArrayBuffer }) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onclose: (() => void) | null = null;
  private readonly socket: WebSocket;

  constructor(url: string) {
    const token = readApiSession()?.token;
    if (!token) throw new Error("SIGNED_OUT");
    this.socket = new WebSocket(url);
    this.socket.binaryType = "arraybuffer";
    this.socket.onopen = () => this.socket.send(token);
    this.socket.onmessage = ({ data }: MessageEvent<ArrayBuffer | string>) => {
      if (this.readyState === 0) {
        if (data !== OPEN) return this.close();
        this.readyState = 1;
        this.onopen?.();
      } else if (typeof data !== "string") this.onmessage?.({ data });
    };
    this.socket.onerror = (event) => this.onerror?.(event);
    this.socket.onclose = () => {
      const early = this.readyState === 0;
      this.readyState = 3;
      // Turned away: curl waits for a connection until it is told.
      if (early) this.onerror?.(new Event("error"));
      this.onclose?.();
    };
  }

  send(data: Uint8Array<ArrayBuffer> | ArrayBuffer) {
    if (this.readyState === 1) this.socket.send(data);
  }

  close() {
    if (this.readyState < 2) this.readyState = 2;
    this.socket.close();
  }
}

let loading: Promise<typeof import("libcurl.js").libcurl> | null = null;

function load() {
  loading ??= (async () => {
    const [{ libcurl }, { default: wasm }] = await Promise.all([import("libcurl.js"), import("libcurl.js/libcurl.wasm?url")]);
    // libcurl.js never answers when its file doesn't arrive, so it is only started once the browser has the file.
    const file = await fetch(wasm);
    if (!file.ok) throw new Error("TUNNEL_FILE");
    await file.arrayBuffer();
    // It would tell the console what it does.
    libcurl.stdout = libcurl.stderr = libcurl.logger = () => undefined;
    libcurl.transport = TunnelSocket;
    libcurl.set_websocket(`${API_BASE_URL.replace(/^http/u, "ws")}/v1/tunnel/`);
    await libcurl.load_wasm(wasm);
    return libcurl;
  })().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

/** Gets the parts of the tunnel, so that the first question doesn't wait for them. */
export const warmTunnel = () => void load().catch(() => undefined);

/** Settles with the work, or fails when the signal does: whatever the work is waiting for. */
function until<T>(signal: AbortSignal, work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    if (signal.aborted) stop();
    signal.addEventListener("abort", stop, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}

/** Like fetch, for the services Memory's tunnel leads to, with the whole answer read. */
export async function tunnelFetch(url: string, init: RequestInit & { signal: AbortSignal }): Promise<Response> {
  const libcurl = await until(init.signal, load());
  // One connection for one question. An interrupted one would otherwise keep curl's clock running for good.
  const session = new libcurl.HTTPSession();
  try {
    return await until(init.signal, session.fetch(url, init).then(async (response) => new Response(await response.text(), { status: response.status })));
  } finally {
    // A moment later, as one interrupted while it starts only then has its clock.
    setTimeout(() => {
      if (session.event_loop !== null) clearInterval(session.event_loop);
      session.close();
    }, 50);
  }
}
