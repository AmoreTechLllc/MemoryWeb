import type { ReactNode } from "react";
import { PostListStyle, usePostStyle } from "../lib/postStyle";

type PostListProps = {
  children: ReactNode;
  /** Always edge to edge, whatever the setting says (design: profile posts). */
  flat?: boolean;
};

/** A list of PostCards, laid out as the reader's post style asks: separate rounded cards, or edge to edge with dividers. */
export default function PostList({ children, flat = false }: PostListProps) {
  const [chosen] = usePostStyle();
  const style = flat ? "flat" : chosen;
  return (
    <PostListStyle.Provider value={style}>
      <div className={style === "cards" ? "flex flex-col gap-3 pb-4 pt-1 [&>:empty]:hidden" : "flex flex-col gap-px border-y border-rule bg-rule [&>:empty]:hidden"}>
        {children}
      </div>
    </PostListStyle.Provider>
  );
}
