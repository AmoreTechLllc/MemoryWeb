import { API_BASE_URL } from "./client";
import { readApiSession, subscribeToSession } from "./session";

/** After an answer that isn't the usual end of a stream. */
const AGAIN_MS = 30_000;

/**
 * Follows one of Memory's Durable Streams (GET /v1/streams/...) from now on, with the protocol's own client: it goes on
 * from its last offset after a dropped connection or a while in the background, so nothing in between is missed.
 * onMissed is called when that wasn't possible and something may have been missed; with `atFirst` also when the stream
 * first opens, for callers whose own first read came before it and may be old by then. onLive says when the stream is and
 * isn't there: without one, callers go by their own timer. Returns its stop.
 */
export function followStream<T>(path: string, params: Record<string, string>, on: {
  items: (items: readonly T[]) => void;
  missed: () => void;
  live?: (live: boolean) => void;
}, { atFirst = false } = {}): () => void {
  let stopped = false;
  let reading: AbortController | null = null;
  let retry: number | undefined;
  // The last read ended without a place to go on from, or there was none yet.
  let missed = atFirst;

  const start = async () => {
    window.clearTimeout(retry);
    if (stopped || !readApiSession()) return;
    reading?.abort();
    const mine = new AbortController();
    reading = mine;
    const again = () => {
      missed = true;
      on.live?.(false);
      retry = window.setTimeout(() => void start(), AGAIN_MS);
    };
    try {
      const { stream } = await import("@durable-streams/client");
      if (mine.signal.aborted) return;
      const news = await stream<T>({
        url: new URL(`${API_BASE_URL}/v1/streams/${path}`, window.location.href),
        params,
        // Read at each request: the session's token is renewed while the app is open.
        headers: { Authorization: () => `Bearer ${readApiSession()?.token ?? ""}` },
        offset: "now",
        live: "sse",
        json: true,
        signal: mine.signal,
        backoffOptions: { initialDelay: 1_000, maxDelay: 120_000, multiplier: 2 },
        warnOnHttp: false,
      });
      on.live?.(true);
      if (missed) {
        missed = false;
        on.missed();
      }
      news.subscribeJson((batch) => {
        if (batch.items.length && !mine.signal.aborted) on.items(batch.items);
      });
      await news.closed;
      if (!mine.signal.aborted) again();
    } catch (error) {
      if (mine.signal.aborted) return;
      const status = (error as { status?: number }).status;
      if (status === 410) {
        // Away for longer than the stream keeps: go on from now.
        missed = true;
        void start();
      } else if (status === undefined || status >= 500 || status === 429) again();
      // Any other refusal (no such stream on this Memory, or signed out) stays one until the session changes.
      else on.live?.(false);
    }
  };

  const unsubscribe = subscribeToSession(() => {
    // Starts over from now, so what came in between would be missed.
    if (reading) missed = true;
    reading?.abort();
    on.live?.(false);
    void start();
  });
  void start();
  return () => {
    stopped = true;
    window.clearTimeout(retry);
    unsubscribe();
    reading?.abort();
    on.live?.(false);
  };
}
