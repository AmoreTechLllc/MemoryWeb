import type { ExplorePerson } from "../../lib/api/explore";
import { matchedKeywordFilter } from "../../lib/keywordFilters";

/** The groups a search found. One has no post around it to put behind a warning, so any of the reader's filters leaves it out. */
export const shownGroups = (found: ExplorePerson[] | undefined): ExplorePerson[] =>
  (found ?? []).filter(({ group, name, note }) => group === true && !matchedKeywordFilter({ text: `${name ?? ""} ${note ?? ""}` }, "Discover"));

const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });
export const count = (many: number, one: string, more: string) => `${compact.format(many)} ${many === 1 ? one : more}`;

/** What to say about someone in a list: who follows them, else a line of their own. */
export const personLine = (person: ExplorePerson) => (person.followedByCount ? `Followed by ${count(person.followedByCount, "person", "people")} you follow` : person.note);
