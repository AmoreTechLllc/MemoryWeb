/**
 * Posts in communities on ATProto (Coves, https://coves.social) and the comments on them. They are liked and answered
 * like any other, and the account's server writes that as Coves reads it. Nothing there can be reposted or quoted.
 */
const IN_COMMUNITY = /^at:\/\/[^/]+\/social\.coves\.community\.(postv2|comment)\/[^/]+$/;

export const isInCommunity = (uri: string | undefined): boolean => IN_COMMUNITY.test(uri ?? "");

/** What a comment there holds. */
export const COMMENT_LIMIT = 10_000;
export const COMMENT_PICTURES = 8;
