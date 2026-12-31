import { plural } from "@lingui/core/macro";
import { number } from "./format";

// "1 person", "3 people": each takes the number as it should be written, such as 1.2K, when that differs.

export const peopleCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} person`, other: `${shown} people` });
export const postCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} post`, other: `${shown} posts` });
export const replyCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} reply`, other: `${shown} replies` });
export const commentCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} comment`, other: `${shown} comments` });
export const repostCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} repost`, other: `${shown} reposts` });
export const likeCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} like`, other: `${shown} likes` });
export const memberCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} member`, other: `${shown} members` });
export const accountCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} account`, other: `${shown} accounts` });
export const feedCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} feed`, other: `${shown} feeds` });
export const labelCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} label`, other: `${shown} labels` });
export const filterCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} filter`, other: `${shown} filters` });
export const linkCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} link`, other: `${shown} links` });
export const photoCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} photo`, other: `${shown} photos` });
export const videoCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} video`, other: `${shown} videos` });
export const groupCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} group`, other: `${shown} groups` });
export const friendCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} friend`, other: `${shown} friends` });
export const leftOutCount = (n: number, shown = number(n)) => plural(n, { one: `${shown} left out`, other: `${shown} left out` });
