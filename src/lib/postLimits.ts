/** Who may reply to a new post and who may quote it: the words stored on this device, and what the server calls them. */
export const REPLY_LIMITS = {
  Anyone: "anyone",
  "Your followers": "followers",
  "People you follow": "following",
  "Mentioned only": "mentioned",
  Nobody: "nobody",
} as const;

export const QUOTE_LIMITS = {
  Anyone: "anyone",
  "Your followers": "followers",
  Nobody: "nobody",
} as const;

export type ReplyLimit = (typeof REPLY_LIMITS)[keyof typeof REPLY_LIMITS];
export type QuoteLimit = (typeof QUOTE_LIMITS)[keyof typeof QUOTE_LIMITS];

/** A stored choice, or Anyone when it is none of these, such as one an older version kept. */
export const knownLimit = (limits: object, stored: string): string => (Object.hasOwn(limits, stored) ? stored : "Anyone");

/** The choice after this one, for a row that goes through them tap by tap. */
export const nextLimit = (limits: object, current: string): string => {
  const names = Object.keys(limits);
  return names[(names.indexOf(current) + 1) % names.length];
};

/** What goes out with a post. Anyone is left out; on a reply, whoever started the conversation decides who may answer. */
export function outgoingLimits(canReply: string, canQuote: string, isReply: boolean): { canReply?: ReplyLimit; canQuote?: QuoteLimit } {
  const reply = REPLY_LIMITS[knownLimit(REPLY_LIMITS, canReply) as keyof typeof REPLY_LIMITS];
  const quote = QUOTE_LIMITS[knownLimit(QUOTE_LIMITS, canQuote) as keyof typeof QUOTE_LIMITS];
  return {
    ...(reply === "anyone" || isReply ? {} : { canReply: reply }),
    ...(quote === "anyone" ? {} : { canQuote: quote }),
  };
}
