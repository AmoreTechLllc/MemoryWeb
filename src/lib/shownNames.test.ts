import { expect, test } from "vitest";
import { moderatedAccountOf } from "./api/moderation";
import { listMemberOf } from "./api/moderationLists";

// The codes of a server's own emoji are pictures only there; names in posts and profiles already lose them (accounts.ts, feed.ts).
test("moderation shows names without emoji codes", () => {
  const raw = { id: "1", subjectCanonicalId: "https://social.example/users/mira", handle: "mira@social.example", name: "Mira :progress: Sole" };
  expect(moderatedAccountOf(raw as never)?.name).toBe("Mira Sole");
  expect(listMemberOf(raw)?.name).toBe("Mira Sole");
});
