import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import type { Router } from "framework7/types";
import ArticleList from "../../components/ArticleList";
import { CoverageRows } from "../../components/Coverage";
import LinkAuthors, { AuthorRow } from "../../components/LinkAuthors";
import LinkEmbed from "../../components/LinkEmbed";
import LinkPlayButton from "../../components/LinkPlayButton";
import LinkPreviewImage from "../../components/LinkPreviewImage";
import PostCard from "../../components/PostCard";
import PostList from "../../components/PostList";
import Screen from "../../components/Screen";
import Icon from "../../components/ui/Icon";
import { packPath, personPath } from "../../lib/api/accounts";
import { loadKept } from "../../lib/api/kept";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import { followedSharers, linkLoads, samePage, siteVoices, type LinkConversation, type LinkSite } from "../../lib/api/linkConversation";
import { useLinkPreview } from "../../lib/api/linkPreview";
import { useSignedInUserId } from "../../lib/api/session";
import type { LinkCard, PageAuthor, Post } from "../../lib/api/types";
import { shownCoverage } from "../../lib/coverage";
import { matchedKeywordFilter } from "../../lib/keywordFilters";
import { go, goBackToOpener, openPost } from "../../lib/nav";
import { isHttpUrl } from "../../lib/sanitizeHtml";
import { useKept } from "../../lib/useKept";

const FILTERED_AS = "Discover";
/** Posts on their way to Memory are looked for again this many times, waiting longer each time. */
const LOOKS_AGAIN = 3;
const LOOK_AGAIN_MS = 3000;
const MORE_ARTICLES = 3;
const HEADING = "font-mono text-[11px] font-semibold uppercase tracking-wider text-ink2";

function Note({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return <p role="status" className="px-5 py-8 text-center text-[13.5px] text-ink2">{children}{onRetry && <button type="button" onClick={onRetry} className="ml-2 min-h-[36px] font-semibold text-accent"><Trans>Try again</Trans></button>}</p>;
}

function MoreFrom({ author, url }: { author: PageAuthor; url: string }) {
  const found = useKept(linkLoads.articles(author.id));
  const others = (found.value ?? [])
    .filter((article) => !samePage(article.url, url))
    .filter((article) => !matchedKeywordFilter({ text: `${article.title} ${article.description ?? ""}` }, FILTERED_AS));
  if (others.length === 0) return null;
  return (
    <section className="px-4 pt-6">
      <div className="flex items-baseline justify-between gap-3 px-1 pb-2">
        <h2 className={`min-w-0 truncate ${HEADING}`}><Trans>More from {author.name}</Trans></h2>
        <button type="button" onClick={() => go(personPath(author.id))} className="flex-none text-[13px] font-semibold text-accent"><Trans>Profile</Trans></button>
      </div>
      <div className="overflow-hidden rounded-[14px] border border-rule bg-surface"><ArticleList articles={others.slice(0, MORE_ARTICLES)}/></div>
    </section>
  );
}

/** The site's own account, unless the page's byline has it already, and the starter packs it made. */
function FromSite({ site, authors }: { site: LinkSite; authors: PageAuthor[] }) {
  const named = authors.some((author) => author.ids.some((id) => site.account.ids.includes(id)));
  if (named && site.packs.length === 0) return null;
  return (
    <section className="px-4 pt-6">
      <h2 className={`truncate px-1 pb-2 ${HEADING}`}><Trans>From this site</Trans></h2>
      <div className="divide-y divide-hair overflow-hidden rounded-[14px] border border-rule bg-surface">
        {!named && <AuthorRow author={site.account} label={t`Site`}/>}
        {site.packs.map((pack) => (
          <button key={pack.uri} type="button" onClick={() => go(packPath(pack.uri))} className="flex min-h-[52px] w-full items-center gap-2.5 px-3 py-2.5 text-left">
            <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-chip text-ink2"><Icon name="users-three" size={16}/></span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-[13px] font-semibold">{pack.name}</span>
              <span className="truncate text-[12px] text-ink2">{pack.description || t`Starter pack by ${site.account.name}`}</span>
            </span>
            <Icon name="caret-right" size={12} className="flex-none text-ink2"/>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Reads the conversation again while some of its posts are on their way; what is on screen stays in place. */
function useConversation(url: string) {
  const loads = linkLoads.conversation(url);
  const first = useKept(loads);
  const [later, setLater] = useState<LinkConversation | null>(null);
  const [looks, setLooks] = useState(0);
  const now = later ?? first.value;
  const looking = now?.waiting === true && looks < LOOKS_AGAIN;
  useEffect(() => {
    if (!looking) return;
    let left = false;
    const timer = setTimeout(() => {
      loadKept(loads.key, loads.load).then((next) => {
        if (left) return;
        setLater((before) => {
          const shown = (before ?? first.value)?.posts ?? [];
          const known = new Set(shown.map(({ post }) => post.id));
          return { posts: [...shown, ...next.posts.filter(({ post }) => !known.has(post.id))], waiting: next.waiting, site: next.site ?? (before ?? first.value)?.site ?? null, coverage: next.coverage.length ? next.coverage : (before ?? first.value)?.coverage ?? [] };
        });
      }).catch(() => undefined).finally(() => { if (!left) setLooks((count) => count + 1); });
    }, LOOK_AGAIN_MS * (looks + 1));
    return () => { left = true; clearTimeout(timer); };
    // What is loaded is all in the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loads.key, looking, looks]);
  return { ...first, value: now, looking };
}

/** The page is at the top of the screen already, so posts here don't show its card again. */
function withoutCard(post: Post, url: string): Post {
  if (![post.linkCard?.url, post.previewUrl].some((shown) => shown && samePage(shown, url))) return post;
  return { ...post, linkCard: undefined, previewUrl: undefined };
}

function OpenLink({ url }: { url: string }) {
  const top = useRef<HTMLElement>(null);
  useKeywordFiltersVersion();
  const domain = new URL(url).hostname.replace(/^www\./, "");
  const card: LinkCard = useLinkPreview<{ previewUrl?: string; linkCard?: LinkCard }>({ previewUrl: url }, top, FILTERED_AS).linkCard ?? { url, domain, title: domain };
  const conversation = useConversation(url);
  const posts = (conversation.value?.posts ?? [])
    .map((entry) => ({ ...entry, post: withoutCard(entry.post, url), filter: matchedKeywordFilter(entry.post, FILTERED_AS) }))
    .filter(({ filter }) => filter?.action !== "drop");
  const sharers = followedSharers(posts);
  const site = conversation.value?.site ?? null;
  const voices = siteVoices(posts, site);
  const coverage = shownCoverage(conversation.value?.coverage ?? []);
  return (
    <>
      <section ref={top} className="px-4 pt-4">
        <div className="relative overflow-hidden rounded-[16px] border border-rule bg-surface">
          <LinkPlayButton link={card} by={card.domain} className="aspect-[1.91/1] max-h-[260px] w-full"/>
          <LinkEmbed link={card} className="aspect-[1.91/1] max-h-[260px] w-full"/>
          <a href={url} target="_blank" rel="noopener noreferrer" className="block text-ink peer-data-[open]:[&_[data-preview]]:hidden">
            {card.image && <LinkPreviewImage wide src={card.image} className="aspect-[1.91/1] max-h-[260px] w-full"/>}
            <span className="block px-4 pt-3.5">
              <span className="block truncate font-mono text-[11px] uppercase tracking-[0.036em] text-ink2">{card.domain}</span>
              <span role="heading" aria-level={1} className="mt-1 block break-words font-serif text-[23px] font-semibold leading-[1.2] text-pretty">{card.title}</span>
              {card.description && <span className="mt-2 line-clamp-3 text-[14px] leading-[1.45] text-ink2">{card.description}</span>}
            </span>
          </a>
          <LinkAuthors link={card} inset="px-4"/>
        </div>
      </section>
      <section className="pt-6">
        <div className="px-5 pb-2">
          <h2 className={HEADING}><Trans>Who’s talking about it</Trans></h2>
          {sharers && <p className="mt-1.5 text-[14px] font-semibold leading-[1.4]">{sharers}</p>}
          {voices && <p className="mt-1 text-[13px] leading-[1.4] text-ink2">{voices}</p>}
        </div>
        {posts.length > 0
          ? <PostList>{posts.map(({ post, filter }) => <PostCard key={post.id} post={post} keywordFilter={filter} filterContext={FILTERED_AS} onOpen={() => openPost(post)}/>)}</PostList>
          : conversation.error ? <Note onRetry={conversation.retry}>{conversation.error}</Note>
          : <Note>{!conversation.value || conversation.looking ? t`Finding posts on both networks…` : t`No public posts about this page were found.`}</Note>}
        {posts.length > 0 && conversation.looking && <p role="status" className="px-5 pb-2 text-center text-[13px] text-ink2"><Trans>Finding more posts…</Trans></p>}
      </section>
      {coverage.length > 0 && (
        <section className="px-4 pt-6">
          <h2 className={`px-1 pb-2 ${HEADING}`}><Trans>Same story elsewhere</Trans></h2>
          <div className="overflow-hidden rounded-[14px] border border-rule bg-surface"><CoverageRows pages={coverage}/></div>
        </section>
      )}
      {site && <FromSite site={site} authors={card.authors ?? []}/>}
      {card.authors?.slice(0, 1).map((author) => <MoreFrom key={author.id} author={author} url={url}/>)}
    </>
  );
}

/** A linked page: what it is, who made it, who is talking about it on both networks, and more from its author. */
export default function LinkPage({ f7route }: { f7route?: Router.Route }) {
  const url = f7route?.query?.url;
  const userId = useSignedInUserId();
  return (
    <Screen ownHeader contentClassName="pb-[calc(84px+env(safe-area-inset-bottom))]">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-rule bg-surface px-4 pb-2.5 pt-[calc(env(safe-area-inset-top)+12px)]">
        <button type="button" aria-label={t`Back`} onClick={() => goBackToOpener("/search/")} className="grid h-8.5 w-8.5 place-items-center rounded-full bg-chip"><Icon name="arrow-left" size={18}/></button>
        <span className="min-w-0 flex-1 truncate font-mono text-[11px] uppercase tracking-wider text-ink2"><Trans>Link</Trans></span>
      </header>
      {!isHttpUrl(url) ? <Note><Trans>This isn’t the address of a web page.</Trans></Note>
        : userId === null ? <Note><Trans>Sign in to see who’s talking about this page.</Trans></Note>
        : <OpenLink key={`${userId} ${url}`} url={url}/>}
    </Screen>
  );
}
