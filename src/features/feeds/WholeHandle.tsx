import { Fragment } from "react";

/** A handle in full, however long: it goes on to the next line, after a dot where it can. */
export default function WholeHandle({ handle, className = "" }: { handle: string; className?: string }) {
  return <span className={`min-w-0 max-w-full [overflow-wrap:anywhere] ${className}`}>{handle.split(/(?<=\.)/).map((part, index) => <Fragment key={index}>{index > 0 && <wbr/>}{part}</Fragment>)}</span>;
}
