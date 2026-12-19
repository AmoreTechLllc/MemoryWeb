# Paper Groups: working brief

Sources: the user's pasted recap of Paper Groups work (Sep 2024 → 8 Nov 2026) and the ask_user answers of 4 Dec 2026. The user says the recap "isn't 100%" and reference images are still to come. Treat this as direction, not spec.

## Decided
- Group types in the tab: Paper groups (ActivityPods), Lemmy/PieFed/Mbin communities, Mastodon/Friendica Group actors, Bonfire groups, and ATProto groups later.
- Style: **blended** (the recap's "Contextual hybrid", variation C). Each group can lean social or discussion, but both content types live together.
- Visibility: Public · Public with approval · Private (members-only posts) · Hidden/invite-only.
- Moderation: roles (owner/co-owner/admin/mod/member), post approval, reports to group mods, removal reasons shown to members, bans and timeouts, shared blocklists.
- Platforms first: Paper v3 (web/PWA) and Paper iOS v3.
- Process: wireframes first, then hi-fi. Reference images and research come before the wireframes.
- Voting: per CLAUDE.md, group posts always keep voting (not gated).

## Screens in this pass
1. Groups tab landing (a central destination across all groups)
2. Group home
3. Discover / join
4. Member list
5. Rules and onboarding into a group

## Core model from the recap
- **Two content types in one group.** A social post has an optional title, sits in the feed and is for sharing. A discussion has a required title, is presented as a card, can be found by tag and category, and is persistent. They coexist, so a group is never forced to choose between them.
- **Relationships are separate and don't imply each other:** member, follower, participant, discussion subscriber, moderator, admin, owner. You can follow without joining, join without everything landing in Home, or subscribe to a single discussion.
- **Catching up:** a dismissible "Since your last visit" block in a group (new discussions, replies to followed conversations, announcements), plus a cross-group catch-up on the landing. It ranks meaningful change, not engagement.
- **Reading a conversation:** three modes. Nested (Phanpy colour-coded branches, collapsible), Chronological (time order, with a reference to the parent) and Focused (one branch isolated, context kept). From Wavelength: follow a conversation, unread counts, resume where you left off, mute a conversation.
- **Discussions view:** category filters (All, Question, Discussion, Guide, Announcement), tags, list or card (gallery) layout, unread counts per topic, and search that surfaces existing topics before a duplicate gets posted.
- **Federation honesty:** native features where we can, and a plain statement of what a remote community (Lemmy, Mastodon, Bonfire) can't do. Capability-aware, so features a community doesn't support aren't faked.

## Groups tab landing, as sketched in the recap
Catch up (N conversations with new replies, N announcements) → Your communities (each with what's new) → Following conversations (title, group, reply count, new count).

## Open questions for the wireframes
- Tab landing: the recap's catch-up-first layout, or a group list first? (The user left this open; wireframe 2–3 options.)
- How a group shows its type and server (Paper, Lemmy, Bonfire…) and what that type can't do.
- Where "Since your last visit" sits relative to the group header, and how it's dismissed.
- How the composer chooses post vs discussion inside a group.
- Membership states on the group header: not joined, following, pending approval, member, moderator. They should reuse Paper's follow-button state colours where they map.

## Reference products named
Facebook Groups, Facebook Forums, Discord Home and Forums, Wavelength, Phanpy, Lemmy/PieFed/Mbin, Bonfire, Facebook Paper, Apple HIG. Earlier internal work: Palmi/Commons (Oct 2026 threading prototypes).

## References (6 Dec 2026)
- IMG_7770 / IMG_0235 (close to Paper's style): "Your groups / N" heading with count, big full-bleed image cards at carousel radius, name plus small stats over a bottom scrim, a horizontal carousel that peeks the next card, and + in the top right.
- IMG_7821 (Facebook "forum"): a combined feed across groups. Each row shows the group avatar, group name, author, time and a privacy icon. A "Spark a conversation" composer sits on top.
- **New users have no groups**, so their landing is Discover. Each recommendation shows why: popular, N friends are members. "Based on your interests" is a separate section.

## Research (6 Dec 2026)
- Bonfire 1.1 (18 Nov 2026): public groups and announcement channels federate over plain ActivityPub using FEP-1b12, including topics and subgroups. Private groups don't federate.
- Lemmy, PieFed and Mbin all join and host groups via FEP-1b12 (Group actor + Announce). Mastodon users can follow and post to them by mentioning the community, which is a rough experience. PieFed can follow a.gup.pe Mastodon groups.
- So private and hidden groups are realistic only for Paper (ActivityPods) and Bonfire-local groups. Remote groups show as public, and the UI should say so.

## Not in hand
Paper_Groups_Living_Product_and_Implementation_Spec_v0.1 (docx/pdf, 8 Nov 2026) and Paper_Dual_Protocol_Groups_Living_Spec v0.1/v0.2.0. If the user can attach them, they override this brief.
