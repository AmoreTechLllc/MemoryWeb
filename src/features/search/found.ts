import { plural } from "@lingui/core/macro";
import type { ExplorePerson } from "../../lib/api/explore";
import { compact } from "../../lib/i18n/format";
import { matchedKeywordFilter } from "../../lib/keywordFilters";

/** The groups a search found. One has no post around it to put behind a warning, so any of the reader's filters leaves it out. */
export const shownGroups = (found: ExplorePerson[] | undefined): ExplorePerson[] =>
  (found ?? []).filter(({ group, name, note }) => group === true && !matchedKeywordFilter({ text: `${name ?? ""} ${note ?? ""}` }, "Discover"));

/** What to say about someone in a list: who follows them, else a line of their own. */
export const personLine = (person: ExplorePerson) => (person.followedByCount ? plural(person.followedByCount, { one: `Followed by ${compact.format(person.followedByCount)} person you follow`, other: `Followed by ${compact.format(person.followedByCount)} people you follow` }) : person.note);
