import { useEffect, useState } from "react";
import { apiRequest } from "./client";
import { isLabelerDid } from "./contentLabels";

/** A labeler to explore: who it is, how many like it on Bluesky, and some of its labels (the searched ones first). */
export type FoundLabeler = { did: string; name: string | null; handle: string | null; avatar: string | null; description: string | null; likes: number; labelCount: number; labels: string[] };
export type LabelerPage = { items: FoundLabeler[]; total: number; cursor: string | null };

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const count = (value: unknown) => (typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : 0);

export function labelerPageOf(answer: unknown): LabelerPage {
  const page = (answer ?? {}) as { items?: unknown; total?: unknown; cursor?: unknown };
  if (!Array.isArray(page.items)) throw new Error("No labelers in the answer");
  const items = page.items.flatMap((entry): FoundLabeler[] => {
    const item = (entry ?? {}) as { did?: unknown; profile?: Record<string, unknown> | null; likeCount?: unknown; labelCount?: unknown; labels?: unknown };
    if (typeof item.did !== "string" || !isLabelerDid(item.did)) return [];
    const avatar = text(item.profile?.avatar);
    return [{
      did: item.did,
      name: text(item.profile?.name),
      handle: text(item.profile?.handle),
      avatar: avatar && /^https:\/\//i.test(avatar) ? avatar : null,
      description: text(item.profile?.description),
      likes: count(item.likeCount),
      labelCount: count(item.labelCount),
      labels: (Array.isArray(item.labels) ? item.labels : []).flatMap((name) => text(name) ?? []),
    }];
  });
  return { items, total: Math.max(count(page.total), items.length), cursor: text(page.cursor) };
}

const readPage = async (search: string, cursor: string | null) =>
  labelerPageOf(await apiRequest<unknown>(`at/moderation/labelers/directory?${new URLSearchParams({ ...(search ? { q: search } : {}), ...(cursor ? { cursor } : {}), limit: "20" })}`));

type State = { search: string; items: FoundLabeler[]; total: number; cursor: string | null; status: "loading" | "ready" | "error" };

/** The network's labelers, most liked first, or those a search finds. The last list stays while the next one is read. */
export function useLabelerDirectory(typed: string) {
  const search = typed.trim();
  const [state, setState] = useState<State>({ search: "", items: [], total: 0, cursor: null, status: "loading" });
  const [tries, setTries] = useState(0);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let current = true;
    const wait = setTimeout(() => {
      setState((before) => ({ ...before, status: "loading" }));
      readPage(search, null).then(
        (page) => { if (current) setState({ search, ...page, status: "ready" }); },
        () => { if (current) setState({ search, items: [], total: 0, cursor: null, status: "error" }); },
      );
    }, search ? 250 : 0);
    return () => { current = false; clearTimeout(wait); };
  }, [search, tries]);

  const more = async () => {
    const { cursor, search: asked } = state;
    if (!cursor || adding) return;
    setAdding(true);
    try {
      const page = await readPage(asked, cursor);
      // A search typed meanwhile has its own list.
      setState((before) => (before.search === asked && before.cursor === cursor
        ? { ...before, items: [...before.items, ...page.items.filter(({ did }) => !before.items.some((item) => item.did === did))], cursor: page.cursor }
        : before));
    } catch {
      // The button stays, to try again.
    } finally {
      setAdding(false);
    }
  };
  return { ...state, adding, more, retry: () => setTries((n) => n + 1) };
}
