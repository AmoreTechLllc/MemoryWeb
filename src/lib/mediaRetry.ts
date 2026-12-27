/**
 * Pictures and videos from other servers come through our media pipeline, which fetches one the first time somebody
 * looks at it. When that takes longer than a request may wait it answers "not yet", so the first failure of such a
 * file isn't the end of it: it is asked for again a few times. Anything else that fails has failed.
 */
export const RETRY_AFTER_MS: readonly number[] = [3_000, 8_000, 20_000];

export const comesThroughPipeline = (src: string) => /^https?:\/\/[^/]+\/media\/proxy\//.test(src);

/** How long to wait before asking for `src` again after it failed `failures` times; null when it is given up. */
export function retryDelay(src: string, failures: number): number | null {
  return comesThroughPipeline(src) ? RETRY_AFTER_MS[failures - 1] ?? null : null;
}
