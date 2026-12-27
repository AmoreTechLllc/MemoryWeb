import { t } from "@lingui/core/macro";
import type { AuthorArticle } from "../lib/api/linkConversation";
import { linkPath } from "../lib/api/linkConversation";
import { go } from "../lib/nav";
import Icon from "./ui/Icon";
import { formatLocale } from "../lib/i18n/format";

const day = new Intl.DateTimeFormat(formatLocale(), { day: "numeric", month: "short", year: "numeric" });

/** An author's articles: a tap opens the page, the button beside it who is talking about it. */
export default function ArticleList({ articles }: { articles: AuthorArticle[] }) {
  return articles.map((article) => (
    <article key={article.url} className="flex items-start gap-2 border-b border-rule px-[18px] py-[15px] last:border-0">
      <a href={article.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 text-ink">
        <span className="block truncate font-mono text-[11px] tracking-[0.014em] text-ink2">
          {[new URL(article.url).hostname.replace(/^www\./, ""), article.publishedAt && day.format(new Date(article.publishedAt))].filter(Boolean).join(" · ")}
        </span>
        <span className="mt-1 line-clamp-3 font-serif text-[18px] font-semibold leading-[1.25] text-pretty">{article.title}</span>
        {article.description && <span className="mt-1 line-clamp-2 text-[13px] leading-[1.4] text-ink2">{article.description}</span>}
      </a>
      <button type="button" aria-label={t`Who is talking about ${article.title}`} onClick={() => go(linkPath(article.url))} className="grid h-10 w-10 flex-none place-items-center rounded-full bg-chip text-ink2"><Icon name="chat-teardrop-dots" size={17}/></button>
    </article>
  ));
}
