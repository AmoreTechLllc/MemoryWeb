/** The parts of libcurl.js that lib/tunnel.ts uses; the package has no types of its own. */
declare module "libcurl.js" {
  export const libcurl: {
    transport: unknown;
    stdout: (text: string) => void;
    stderr: (text: string) => void;
    logger: (type: string, text: string) => void;
    set_websocket: (url: string) => void;
    load_wasm: (url: string) => Promise<void> | undefined;
    HTTPSession: new () => {
      event_loop: ReturnType<typeof setInterval> | null;
      fetch: (url: string, init?: RequestInit) => Promise<Response>;
      close: () => void;
    };
  };
}
