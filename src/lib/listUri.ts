const AT_LIST = /^at:\/\/did:[a-z]+:[A-Za-z0-9._:%-]+\/app\.bsky\.graph\.list\/[A-Za-z0-9._:~-]+$/;
const PAPER_LIST = /^https?:\/\/[^/?#]+\/[^/?#]+\/data\/people-lists\/[A-Za-z0-9._~-]+$/;

/** A list as ATProto knows it: only one of these can be followed, and be on Home. */
export const isAtList = (uri: string) => AT_LIST.test(uri);
/** Any list that has a page here: one on ATProto, or one made in Paper at its address on the Pod. */
export const isListUri = (uri: string) => isAtList(uri) || PAPER_LIST.test(uri);
export const listPath = (uri: string, tab?: "people") => `/lists/view/?${new URLSearchParams({ uri, ...(tab ? { tab } : {}) })}`;
