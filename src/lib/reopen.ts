export const ONBOARDED_KEY = "paper-onboarding-complete";

/** Opens Paper afresh as the account now signed in, so nothing read for the one before it is left on screen. */
export function reopen() {
  localStorage.setItem(ONBOARDED_KEY, "yes");
  window.location.replace("/");
}
