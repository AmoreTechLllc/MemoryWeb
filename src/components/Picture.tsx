import { t } from "@lingui/core/macro";
import { useEffect, useState } from "react";
import type { ImgHTMLAttributes } from "react";
import { retryDelay } from "../lib/mediaRetry";
import Icon from "./ui/Icon";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "onError"> & {
  src: string;
  alt: string;
  /** For a place that shows something else instead: called when the picture isn't coming, after any waiting. */
  onGiveUp?: () => void;
};

/**
 * A post's picture. One our media pipeline is still fetching from its server is asked for again after a moment, and
 * one that doesn't come says so in its place instead of leaving the browser's broken picture.
 */
export default function Picture(props: Props) {
  // Another picture in the same place starts afresh.
  return <Loading key={props.src} {...props}/>;
}

function Loading({ src, alt, className = "", onGiveUp, ...rest }: Props) {
  const [failures, setFailures] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const delay = failures > 0 ? retryDelay(src, failures) : null;

  useEffect(() => {
    if (!waiting || delay === null) return;
    const timer = setTimeout(() => setWaiting(false), delay);
    return () => clearTimeout(timer);
  }, [waiting, delay]);

  if (waiting) {
    return delay !== null
      ? <span role="img" aria-label={alt || t`Picture`} aria-busy="true" className={`block min-h-[120px] animate-pulse bg-chip ${className}`}/>
      : <span role="img" aria-label={alt ? t`${alt} (this picture couldn’t be loaded)` : t`This picture couldn’t be loaded`} className={`grid min-h-[120px] place-items-center bg-chip text-ink2 ${className}`}><Icon name="image" size={28}/></span>;
  }
  return <img key={failures} {...rest} src={src} alt={alt} className={className} onError={() => {
    setFailures(failures + 1);
    setWaiting(true);
    if (retryDelay(src, failures + 1) === null) onGiveUp?.();
  }}/>;
}
