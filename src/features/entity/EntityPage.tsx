import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import type { Router } from "framework7/types";
import { EntityFacts, EntityRows, StoryRows } from "../../components/Entities";
import { AuthorRow } from "../../components/LinkAuthors";
import LinkPreviewImage from "../../components/LinkPreviewImage";
import Screen from "../../components/Screen";
import TagPosts from "../../components/TagPosts";
import Icon from "../../components/ui/Icon";
import Note from "../../components/ui/Note";
import { entityLoads, isEntityId, shownNames, shownStories, withAllowedIntro } from "../../lib/api/entities";
import type { PageAuthor } from "../../lib/api/types";
import { useKeywordFiltersVersion } from "../../lib/api/keywordFilterSync";
import { useSignedInUserId } from "../../lib/api/session";
import { asTag } from "../../lib/hashtags";
import { goBackToOpener } from "../../lib/nav";
import { useKept } from "../../lib/useKept";

const HEADING = "pb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink2";
const LIST = "overflow-hidden rounded-[14px] border border-rule bg-surface";

const TheirAccount = ({ account }: { account: PageAuthor }) =>
  <div className="border-t border-rule bg-tint"><AuthorRow author={account} label={t`Their account`}/></div>;

/** Their account, when it is found after the page is already open. */
function LateAccount({ id }: { id: string }) {
  const { value } = useKept(entityLoads.theirAccount(id));
  return value && <TheirAccount account={value}/>;
}

function OpenEntity({ id }: { id: string }) {
  useKeywordFiltersVersion();
  const found = useKept(entityLoads.entity(id));
  if (!found.value) return <Note onRetry={found.error ? found.retry : undefined}>{found.error ?? t`Loading…`}</Note>;
  const { account } = found.value;
  const about = withAllowedIntro(found.value.about);
  const stories = shownStories(found.value.stories);
  const others = shownNames(found.value.others);
  const tag = asTag(about.name);
  return (
    <>
      <section className="px-4 pt-4">
        <div className="@container overflow-hidden rounded-[22px] border border-rule bg-surface">
          <div className="@2xl:flex">
            {about.photo && <LinkPreviewImage src={about.photo.url} className={`max-h-[300px] w-full bg-white @2xl:max-h-[440px] @2xl:w-[38%] @2xl:flex-none @2xl:self-start ${about.kind === "person" ? "aspect-[4/3] object-cover object-[50%_20%] @2xl:aspect-[4/5]" : "aspect-[16/10] object-cover @2xl:aspect-square"}`}/>}
            <div className="min-w-0 flex-1 px-4 pb-3 pt-4"><EntityFacts about={about} heading={1}/></div>
          </div>
          {account ? <TheirAccount account={account}/> : found.value.accountPending && <LateAccount id={id}/>}
        </div>
      </section>
      {stories.length > 0 && <section className="px-4 pt-6">
        <h2 className={`px-1 ${HEADING}`}><Trans>In the news</Trans></h2>
        <div className={LIST}><StoryRows stories={stories}/></div>
      </section>}
      {others.length > 0 && <section className="px-4 pt-6">
        <h2 className={`px-1 ${HEADING}`}><Trans>In the same stories</Trans></h2>
        <div className={LIST}><EntityRows names={others}/></div>
      </section>}
      {tag && <section className="pt-6">
        <h2 className={`px-5 ${HEADING}`}><Trans>Posts</Trans></h2>
        <TagPosts tag={tag} words={about.name}/>
      </section>}
    </>
  );
}

/** Someone or something trending pages name, or whose account here is confirmed: who it is, the stories, and what people say on both networks. */
export default function EntityPage({ f7route }: { f7route?: Router.Route }) {
  const id = f7route?.query?.id;
  const userId = useSignedInUserId();
  return (
    <Screen ownHeader contentClassName="app-own-insets pb-[calc(84px+env(safe-area-inset-bottom))]">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-rule bg-surface px-4 pb-2.5 pt-[calc(env(safe-area-inset-top)+12px)]">
        <button type="button" aria-label={t`Back`} onClick={() => goBackToOpener("/search/")} className="grid h-8.5 w-8.5 place-items-center rounded-full bg-chip"><Icon name="arrow-left" size={18}/></button>
        <span className="min-w-0 flex-1 truncate font-mono text-[11px] uppercase tracking-wider text-ink2"><Trans>About</Trans></span>
      </header>
      {!isEntityId(id) ? <Note><Trans>This page doesn’t exist.</Trans></Note>
        : userId === null ? <Note><Trans>Sign in to see what people say about this.</Trans></Note>
        : <OpenEntity key={`${userId} ${id}`} id={id}/>}
    </Screen>
  );
}
